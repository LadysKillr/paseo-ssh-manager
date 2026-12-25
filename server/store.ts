import { createHash, randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { Server, ServerInput } from "../shared/rpc";
import { st } from "./i18n";

export interface StoredServer {
  id: string;
  name: string;
  host: string;
  port?: number;
  user?: string;
  group?: string;
  identityFile?: string;
  jumpHost?: string;
  startDir?: string;
  startCommand?: string;
  extraArgs?: string;
  logSession?: boolean;
  autoReconnect?: boolean;
  color?: string;
  lastUsed?: number;
}

/**
 * Windows daemon host: OpenSSH for Windows has no shared connections (ControlMaster), no `sh`
 * for askpass scripts and no `env` command, so those paths use Windows equivalents.
 */
export const IS_WINDOWS = process.platform === "win32";

/** mkdir + chmod once per directory (these helpers are called for every ssh command). */
const ensured = new Set<string>();
function ensureDir(dir: string): string {
  if (ensured.has(dir)) return dir;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
  ensured.add(dir);
  return dir;
}

export function dataDir(): string {
  const home = process.env.PASEO_HOME || join(homedir(), ".paseo");
  const dir = join(home, "plugin-data", "ssh-manager");
  return ensureDir(dir);
}

function secretsDir(): string {
  const dir = join(dataDir(), "secrets");
  return ensureDir(dir);
}

/** Private keys imported or generated through the plugin (0700 dir, 0600 files). */
export function keysDir(): string {
  const dir = join(dataDir(), "keys");
  return ensureDir(dir);
}

/** File holding the remembered passphrase of a key, for any key path (plugin keys or ~/.ssh). */
export function keyPassphraseFile(keyPath: string | undefined): string | null {
  if (!keyPath) return null;
  const abs = keyPath.startsWith("~/") ? join(homedir(), keyPath.slice(2)) : keyPath;
  const tag = createHash("sha256").update(abs).digest("hex").slice(0, 24);
  return join(secretsDir(), `key-${tag}`);
}

/** Unix socket paths are limited to ~104 bytes; fall back to /tmp when the data dir is too deep. */
/**
 * Directory of the shared-connection sockets. A Unix socket path is limited to 104 bytes on macOS
 * (108 on Linux), and ssh adds "/<40-char hash>" plus a 17-char temporary suffix while creating
 * it: the directory itself must stay under ~40 characters. The plugin data dir is used when short
 * enough, else /tmp (short on every system, unlike macOS's per-user os.tmpdir()).
 */
export function controlDir(): string {
  let dir = join(dataDir(), "cm");
  if (dir.length > 40) {
    const uid = typeof process.getuid === "function" ? process.getuid() : 0;
    const base = process.platform === "win32" ? tmpdir() : "/tmp";
    dir = join(base, `paseo-ssh-${uid}`);
  }
  return ensureDir(dir);
}

function serversFile(): string {
  return join(dataDir(), "servers.json");
}

function writeJsonAtomic(file: string, value: unknown, mode = 0o600): void {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2), { mode });
  renameSync(tmp, file);
}

export function readServers(): StoredServer[] {
  const file = serversFile();
  if (!existsSync(file)) return [];
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as { servers?: StoredServer[] };
    return Array.isArray(parsed.servers) ? parsed.servers : [];
  } catch {
    return [];
  }
}

function writeServers(servers: StoredServer[]): void {
  writeJsonAtomic(serversFile(), { version: 1, servers });
}

export function getServer(id: string): StoredServer {
  const server = readServers().find((s) => s.id === id);
  if (!server) throw new Error(st("serverNotFound", { id }));
  return server;
}

function secretFile(id: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error(st("invalidId"));
  return join(secretsDir(), id);
}

export function hasPassword(id: string): boolean {
  try {
    return existsSync(secretFile(id));
  } catch {
    return false;
  }
}

/**
 * Script used as SSH_ASKPASS: answers password / passphrase prompts with the stored secret,
 * so the secret never appears in a process argument list.
 */
const askpassWritten = new Map<string, string>();

function askpassFile(id: string): string {
  return join(secretsDir(), `${id}.askpass.${IS_WINDOWS ? "cmd" : "sh"}`);
}

export function askpassScript(server: StoredServer): string | null {
  const id = server.id;
  const pw = hasPassword(id) ? secretFile(id) : null;
  const kpFile = keyPassphraseFile(server.identityFile);
  const kp = kpFile && existsSync(kpFile) ? kpFile : null;
  if (!pw && !kp) return null;
  const script = askpassFile(id);
  let body: string;
  if (IS_WINDOWS) {
    body = windowsAskpass(kp, pw);
  } else {
    const quote = (p: string) => `'${p.replace(/'/g, "'\\''")}'`;
    const lines = ["#!/bin/sh", 'case "$1" in'];
    if (kp) lines.push(`  *assphrase*) cat ${quote(kp)} ;;`);
    if (pw) lines.push(`  *assword*|*assphrase*|*PIN*) cat ${quote(pw)} ;;`);
    lines.push("  *) exit 1 ;;", "esac", "");
    body = lines.join("\n");
  }
  // Called for every ssh command: write only when the content changed.
  if (askpassWritten.get(script) !== body || !existsSync(script)) {
    writeFileSync(script, body, { mode: 0o700 });
    chmodSync(script, 0o700);
    askpassWritten.set(script, body);
  }
  return script;
}

/** A path inside double quotes in a .cmd file: only % is still expanded there. */
function cmdQuote(path: string): string {
  return `"${path.replace(/%/g, "%%")}"`;
}

/**
 * Windows askpass (.cmd), same rules as the sh version: the key passphrase for passphrase
 * prompts, the password for password / passphrase / PIN prompts, exit 1 for anything else
 * (host key confirmation). The prompt is only read through delayed expansion, so quotes,
 * parentheses and & in it are harmless; the secret files are printed with `type`.
 */
export function windowsAskpass(kp: string | null, pw: string | null): string {
  const lines = ["@echo off", 'set "P=%~1"', "if not defined P exit /b 1", "setlocal EnableDelayedExpansion"];
  const when = (word: string, label: string) => lines.push(`if not "!P:${word}=!"=="!P!" (endlocal & goto ${label})`);
  if (kp) when("assphrase", "kp");
  if (pw) {
    when("assword", "pw");
    when("assphrase", "pw");
    when("PIN", "pw");
  }
  lines.push("endlocal", "exit /b 1");
  if (kp) lines.push(":kp", `type ${cmdQuote(kp)}`, "exit /b 0");
  if (pw) lines.push(":pw", `type ${cmdQuote(pw)}`, "exit /b 0");
  return lines.join("\r\n") + "\r\n";
}

/** Windows askpass printing one secret file for every prompt (ssh-keygen, key checks). */
export function windowsAskpassAlways(secretFile: string): string {
  return ["@echo off", `type ${cmdQuote(secretFile)}`, ""].join("\r\n");
}

/**
 * Windows terminal launcher. Paseo terminals take a command and arguments but no environment,
 * and Windows has no `env` command: this Node script receives the real command, its arguments
 * and the extra variables (SSH_ASKPASS...) as base64url JSON, then runs it in the same console.
 */
const LAUNCHER = `"use strict";
const { spawn } = require("node:child_process");
let payload;
try {
  payload = JSON.parse(Buffer.from(process.argv[2] || "", "base64url").toString("utf8"));
} catch {
  process.stderr.write("ssh-manager launcher: invalid arguments\\n");
  process.exit(255);
}
const child = spawn(payload.command, payload.args, { stdio: "inherit", env: { ...process.env, ...payload.env } });
child.on("error", (err) => {
  process.stderr.write("ssh-manager launcher: " + err.message + "\\n");
  process.exit(255);
});
child.on("exit", (code) => process.exit(code ?? 255));
`;

let launcherWritten: string | null = null;

/**
 * Command running `command args` with extra environment variables on a Windows daemon host, or
 * null when the daemon does not run on plain Node (Electron would open its app window).
 */
export function windowsEnvLaunch(
  command: string,
  args: string[],
  env: Record<string, string>,
): { command: string; args: string[] } | null {
  if (process.versions.electron) return null;
  const file = join(ensureDir(join(dataDir(), "bin")), "launch.cjs");
  // Checked once per plugin start (and again if the file disappears).
  if (launcherWritten !== file || !existsSync(file)) {
    if (!existsSync(file) || readFileSync(file, "utf8") !== LAUNCHER) writeFileSync(file, LAUNCHER);
    launcherWritten = file;
  }
  const payload = Buffer.from(JSON.stringify({ command, args, env })).toString("base64url");
  return { command: process.execPath, args: [file, payload] };
}

function clean(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v ? v : undefined;
}

export function toPublic(server: StoredServer): Server {
  return { ...server, hasPassword: hasPassword(server.id) };
}

export function saveServer(input: ServerInput): StoredServer {
  const servers = readServers();
  const id = input.id ?? randomUUID().replace(/-/g, "").slice(0, 16);
  const next: StoredServer = {
    id,
    name: input.name.trim(),
    host: input.host.trim(),
    port: input.port && input.port !== 22 ? input.port : undefined,
    user: clean(input.user),
    group: clean(input.group),
    identityFile: clean(input.identityFile),
    jumpHost: clean(input.jumpHost),
    startDir: clean(input.startDir),
    startCommand: clean(input.startCommand),
    logSession: input.logSession || undefined,
    autoReconnect: input.autoReconnect || undefined,
    extraArgs: clean(input.extraArgs),
    color: clean(input.color),
  };
  const index = servers.findIndex((s) => s.id === id);
  if (index >= 0) next.lastUsed = servers[index]!.lastUsed;
  if (index >= 0) servers[index] = next;
  else servers.push(next);
  writeServers(servers);

  if (input.password !== undefined) {
    const file = secretFile(id);
    if (input.password === "") {
      rmSync(file, { force: true });
      rmSync(askpassFile(id), { force: true });
    } else {
      writeFileSync(file, input.password, { mode: 0o600 });
      chmodSync(file, 0o600);
    }
  }
  return next;
}

export function addServers(list: Omit<StoredServer, "id">[]): number {
  const servers = readServers();
  for (const s of list) servers.push({ ...s, id: randomUUID().replace(/-/g, "").slice(0, 16) });
  writeServers(servers);
  return list.length;
}

export function saveServerPatch(id: string, patch: Partial<Omit<StoredServer, "id">>): void {
  const servers = readServers();
  const server = servers.find((s) => s.id === id);
  if (!server) return;
  Object.assign(server, patch);
  writeServers(servers);
}

/* Terminals opened by the plugin: terminal id -> session and shell tag (for "follow terminal folder"). */
interface TerminalEntry {
  serverId: string;
  tag: string;
  createdAt: number;
  /** Tab label chosen by the user (rename). */
  label?: string;
}

function terminalsFile(): string {
  return join(dataDir(), "terminals.json");
}

export function readTerminals(): Record<string, TerminalEntry> {
  try {
    return JSON.parse(readFileSync(terminalsFile(), "utf8")) as Record<string, TerminalEntry>;
  } catch {
    return {};
  }
}

export function registerTerminal(terminalId: string, serverId: string, tag: string): void {
  const all = readTerminals();
  all[terminalId] = { serverId, tag, createdAt: Date.now() };
  const entries = Object.entries(all).sort((a, b) => b[1].createdAt - a[1].createdAt).slice(0, 300);
  writeJsonAtomic(terminalsFile(), Object.fromEntries(entries));
}

export function setTerminalLabel(terminalId: string, label: string): void {
  const all = readTerminals();
  const entry = all[terminalId];
  if (!entry) return;
  entry.label = label;
  writeJsonAtomic(terminalsFile(), all);
}

export function touchServer(id: string): void {
  const servers = readServers();
  const server = servers.find((s) => s.id === id);
  if (!server) return;
  server.lastUsed = Date.now();
  writeServers(servers);
}

export function deleteServer(id: string): void {
  writeServers(readServers().filter((s) => s.id !== id));
  try {
    rmSync(secretFile(id), { force: true });
    rmSync(askpassFile(id), { force: true });
  } catch {
    /* ignore */
  }
}
