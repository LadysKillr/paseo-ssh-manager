import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pickLocale, type SupportedLocale } from "../shared/i18n";

/*
 * Text built on the daemon: thrown errors shown in the app, alert and notification text,
 * terminal log banners, and messages echoed by remote shell scripts.
 *
 * The daemon cannot see the app language, so the client reports it (i18nSetLocaleRpc) and the
 * last reported language is kept here and saved, so it survives a plugin reload.
 *
 * Usage: `throw new Error(st("fileNotFound"))`, `st("serverNotFound", { id })`.
 * Placeholders are written {{name}} and must be identical in en, fr and ko.
 */

const en = {
  /* Sessions (store.ts, shared) */
  serverNotFound: "Server not found ({{id}})",
  invalidId: "Invalid identifier",
  sessionNotFound: "Session not found",
  fileNotFoundOnHost: "File not found on the Paseo host: {{path}}",

  /* ssh.ts */
  quickFormat: "Expected format: user@host[:port]",
  outputTooLarge: "Output too large",
  authRefused:
    "Authentication refused. Open an SSH terminal on this server first (the connection is then shared), or save a key or a password.",
  authRefusedWindows:
    "Authentication refused. Save a key or a password for this session: on Windows, the files and monitoring views cannot reuse a terminal's connection.",
  serverUnreachable: "Server unreachable: {{detail}}",
  timedOut: "timed out",

  /* files.ts (dirInaccessible, fileNotFound, fileExists and destinationExists are echoed by remote scripts) */
  dirInaccessible: "Folder not accessible: {{path}}",
  listDirFailed: "Cannot list the folder",
  fileNotFound: "File not found",
  readFailed: "Cannot read the file",
  fileTooLargeForEditor: "File too large for the editor (5 MB max). Download it instead.",
  writeFailed: "Cannot save the file",
  pathRefused: 'Path refused: "{{path}}"',
  fileExists: "The file already exists",
  destinationExists: "The destination already exists",
  invalidMode: "Invalid mode (for example 755 or u+x)",
  unknownAction: "Unknown action",
  operationFailed: "Operation failed",
  downloadFailed: "Download failed",
  uploadFailed: "Upload failed",
  notFoundOnHost: "Not found on the Paseo host: {{path}}",
  transferFailed: "Transfer failed",
  nothingToArchive: "Nothing to archive",
  archiveFailed: "Cannot create the archive",
  archiveExpired: "Archive expired",
  copyFailed: "Copy failed",

  /* keys.ts (revokeBlobInvalid is echoed by a remote script) */
  keyInvalid: "Invalid key",
  keyNotFound: "Key not found",
  passphraseWrong: "Wrong passphrase.",
  passphraseRequired: "This key is protected: enter its passphrase.",
  privateKeyInvalid: "Invalid private key: {{detail}}",
  formatUnknown: "unrecognized format",
  noKeyProvided: "No key provided",
  keyFileTooLarge: "File too large for a private key.",
  publicKeyGiven: "This is a PUBLIC key. Import the private key file (without .pub).",
  puttygenMissing: "PuTTY key (.ppk): install puttygen on the Paseo host (sudo apt install putty-tools), then try again.",
  puttyConversionFailed: "PuTTY conversion failed: {{detail}}",
  puttyPassphraseHint: "passphrase?",
  keyFormatUnknown:
    "Unrecognized format: expected an OpenSSH / PEM key (-----BEGIN ... PRIVATE KEY-----) or a PuTTY key (.ppk).",
  keyGenerateFailed: "Cannot generate the key: {{detail}}",
  keyInUse: "Key used by: {{names}}.",
  publicKeyUnreadable: "Unreadable public key",
  revokeBlobInvalid: "invalid key",
  publishFailed: "Cannot publish the key",
  keyAlreadyPresent: "Already present",
  keyAdded: "Added to ~/.ssh/authorized_keys",
  keyLoginVerified: "{{status}}. Key login verified.",
  keyLoginVerifiedLinked: "{{status}}. Key login verified, key linked to the session.",
  keyLoginUnverified:
    "{{status}}. Key login not verified (protected key without a remembered passphrase, or a server that refuses keys).",
  revokeWouldLockOut: "This session logs in with this key: change its key first, or you would lose access.",
  revokeFailed: "Cannot revoke the key",
  keyRemoved: "Removed from authorized_keys",
  keyWasAbsent: "Was not present",
  keyRefused: "Refused (or passphrase not remembered)",
  keyAccepted: "Accepted",

  /* mobaxterm.ts */
  mobaPpkSkipped:
    "PuTTY key not imported ({{path}}): import the .ppk file in the Keys tab; it is converted and can then be linked to the session.",
  mobaWindowsKeySkipped: "Windows key not imported ({{path}}): import it in the Keys tab, then link it to the session.",
  mobaUnknownType: "type {{type}}",
  noFileProvided: "No file provided",

  /* monitor.ts */
  monitorUnavailable: "Monitoring unavailable",

  /* term-features.ts: log banners and alerts */
  logStarted: "{{label}}: recording started {{date}}",
  logStopped: "end of recording",
  logSessionEnded: "session ended",
  logNameInvalid: "Invalid log name",
  logInProgress: "This log is being recorded",
  alertActivity: "{{label}}: new activity after {{seconds}} s of silence",
  alertKeyword: '{{label}}: "{{keyword}}" - {{line}}',
  alertIdle: "{{label}}: no output for {{idle}} s (command finished?) - active for {{active}} s",
  alertSessionEnded: "{{label}}: session ended",

  /* term-mirror.ts */
  emulatorModulesMissing: "Cannot load the Paseo modules for terminal emulation ({{error}})",
  daemonAddressNotFound: "Cannot find the Paseo daemon address",
  terminalNotFound: "Terminal not found",

  /* tunnels.ts */
  sshExited: "ssh exited (code {{code}})",
  tunnelNotFound: "Tunnel not found",
} as const;

type Key = keyof typeof en;
type Dictionary = { readonly [K in Key]: string };

const fr: Dictionary = {
  serverNotFound: "Serveur introuvable ({{id}})",
  invalidId: "Identifiant invalide",
  sessionNotFound: "Session introuvable",
  fileNotFoundOnHost: "Fichier introuvable sur l'hôte Paseo : {{path}}",

  quickFormat: "Format attendu : user@hote[:port]",
  outputTooLarge: "Sortie trop volumineuse",
  authRefused:
    "Authentification refusée. Ouvrez d'abord un terminal SSH sur ce serveur (la connexion est ensuite partagée), ou enregistrez une clé / un mot de passe.",
  authRefusedWindows:
    "Authentification refusée. Enregistrez une clé ou un mot de passe pour cette session : sous Windows, les fichiers et la surveillance ne peuvent pas réutiliser la connexion d'un terminal.",
  serverUnreachable: "Serveur injoignable : {{detail}}",
  timedOut: "délai dépassé",

  dirInaccessible: "Dossier inaccessible : {{path}}",
  listDirFailed: "Impossible de lister le dossier",
  fileNotFound: "Fichier introuvable",
  readFailed: "Lecture impossible",
  fileTooLargeForEditor: "Fichier trop volumineux pour l'éditeur (5 Mo max). Téléchargez-le.",
  writeFailed: "Écriture impossible",
  pathRefused: 'Chemin refusé : "{{path}}"',
  fileExists: "Le fichier existe déjà",
  destinationExists: "La destination existe déjà",
  invalidMode: "Mode invalide",
  unknownAction: "Action inconnue",
  operationFailed: "Opération impossible",
  downloadFailed: "Téléchargement impossible",
  uploadFailed: "Envoi impossible",
  notFoundOnHost: "Introuvable sur l'hôte Paseo : {{path}}",
  transferFailed: "Transfert échoué",
  nothingToArchive: "Rien à archiver",
  archiveFailed: "Archive impossible",
  archiveExpired: "Archive expirée",
  copyFailed: "Copie échouée",

  keyInvalid: "Clé invalide",
  keyNotFound: "Clé introuvable",
  passphraseWrong: "Phrase de passe incorrecte.",
  passphraseRequired: "Cette clé est protégée : saisissez sa phrase de passe.",
  privateKeyInvalid: "Clé privée invalide : {{detail}}",
  formatUnknown: "format non reconnu",
  noKeyProvided: "Aucune clé fournie",
  keyFileTooLarge: "Fichier trop volumineux pour une clé privée.",
  publicKeyGiven: "Ceci est une clé PUBLIQUE. Importez le fichier de la clé privée (sans .pub).",
  puttygenMissing: "Clé PuTTY (.ppk) : installez puttygen sur l'hôte Paseo (sudo apt install putty-tools) puis réessayez.",
  puttyConversionFailed: "Conversion PuTTY impossible : {{detail}}",
  puttyPassphraseHint: "phrase de passe ?",
  keyFormatUnknown:
    "Format non reconnu : attendu une clé OpenSSH / PEM (-----BEGIN ... PRIVATE KEY-----) ou PuTTY (.ppk).",
  keyGenerateFailed: "Génération impossible : {{detail}}",
  keyInUse: "Clé utilisée par : {{names}}.",
  publicKeyUnreadable: "Clé publique illisible",
  revokeBlobInvalid: "cle invalide",
  publishFailed: "Publication impossible",
  keyAlreadyPresent: "Déjà présente",
  keyAdded: "Ajoutée à ~/.ssh/authorized_keys",
  keyLoginVerified: "{{status}}. Connexion par clé vérifiée.",
  keyLoginVerifiedLinked: "{{status}}. Connexion par clé vérifiée, clé associée à la session.",
  keyLoginUnverified:
    "{{status}}. Connexion par clé non vérifiée (clé protégée sans phrase mémorisée, ou serveur qui refuse les clés).",
  revokeWouldLockOut: "Cette session se connecte avec cette clé : changez d'abord sa clé, sinon vous perdriez l'accès.",
  revokeFailed: "Révocation impossible",
  keyRemoved: "Retirée de authorized_keys",
  keyWasAbsent: "N'était pas présente",
  keyRefused: "Refusée (ou phrase de passe non mémorisée)",
  keyAccepted: "Acceptée",

  mobaPpkSkipped:
    "Clé PuTTY non reprise ({{path}}) : importez le fichier .ppk dans l'onglet Clés, il sera converti puis associable à la session.",
  mobaWindowsKeySkipped: "Clé Windows non reprise ({{path}}) : importez-la dans l'onglet Clés puis associez-la à la session.",
  mobaUnknownType: "type {{type}}",
  noFileProvided: "Aucun fichier fourni",

  monitorUnavailable: "Monitoring indisponible",

  logStarted: "{{label}} : début de l'enregistrement {{date}}",
  logStopped: "fin de l'enregistrement",
  logSessionEnded: "session terminée",
  logNameInvalid: "Nom de journal invalide",
  logInProgress: "Ce journal est en cours d'enregistrement",
  alertActivity: "{{label}} : nouvelle activité après {{seconds}} s de silence",
  alertKeyword: "{{label}} : « {{keyword}} » - {{line}}",
  alertIdle: "{{label}} : plus de sortie depuis {{idle}} s (commande terminée ?) - active pendant {{active}} s",
  alertSessionEnded: "{{label}} : session terminée",

  emulatorModulesMissing: "Modules Paseo introuvables pour l'émulation du terminal ({{error}})",
  daemonAddressNotFound: "Adresse du daemon Paseo introuvable",
  terminalNotFound: "Terminal introuvable",

  sshExited: "ssh terminé (code {{code}})",
  tunnelNotFound: "Tunnel introuvable",
};

const ko: Dictionary = {
  serverNotFound: "서버를 찾을 수 없습니다({{id}}).",
  invalidId: "식별자가 올바르지 않습니다.",
  sessionNotFound: "세션을 찾을 수 없습니다.",
  fileNotFoundOnHost: "Paseo 호스트에서 파일을 찾을 수 없습니다: {{path}}",

  quickFormat: "user@호스트[:포트] 형식으로 입력해 주세요.",
  outputTooLarge: "출력이 너무 큽니다.",
  authRefused:
    "인증이 거부되었습니다. 먼저 이 서버에 SSH 터미널을 열거나(이후 연결이 공유됩니다) 키나 비밀번호를 저장해 주세요.",
  authRefusedWindows:
    "인증이 거부되었습니다. 이 세션에 키나 비밀번호를 저장해 주세요. Windows에서는 파일 화면과 모니터링이 터미널 연결을 함께 쓸 수 없습니다.",
  serverUnreachable: "서버에 연결할 수 없습니다: {{detail}}",
  timedOut: "응답 시간 초과",

  dirInaccessible: "폴더에 접근할 수 없습니다: {{path}}",
  listDirFailed: "폴더 목록을 불러올 수 없습니다.",
  fileNotFound: "파일을 찾을 수 없습니다.",
  readFailed: "파일을 읽을 수 없습니다.",
  fileTooLargeForEditor: "파일이 커서 편집기로 열 수 없습니다(최대 5MB). 파일을 다운로드해 주세요.",
  writeFailed: "파일을 저장할 수 없습니다.",
  pathRefused: '이 경로는 삭제하거나 이름을 바꿀 수 없습니다: "{{path}}"',
  fileExists: "같은 이름의 파일이 이미 있습니다.",
  destinationExists: "대상 위치에 같은 이름이 이미 있습니다.",
  invalidMode: "권한 값이 올바르지 않습니다. 755나 u+x 형식으로 입력해 주세요.",
  unknownAction: "알 수 없는 작업입니다.",
  operationFailed: "작업을 완료할 수 없습니다.",
  downloadFailed: "다운로드할 수 없습니다.",
  uploadFailed: "업로드할 수 없습니다.",
  notFoundOnHost: "Paseo 호스트에서 찾을 수 없습니다: {{path}}",
  transferFailed: "전송하지 못했습니다.",
  nothingToArchive: "압축할 항목이 없습니다. 파일이나 폴더를 선택해 주세요.",
  archiveFailed: "압축 파일을 만들 수 없습니다.",
  archiveExpired: "압축 파일이 만료되었습니다. 다시 다운로드해 주세요.",
  copyFailed: "복사하지 못했습니다.",

  keyInvalid: "키가 올바르지 않습니다.",
  keyNotFound: "키를 찾을 수 없습니다.",
  passphraseWrong: "암호 문구가 올바르지 않습니다.",
  passphraseRequired: "이 키는 암호 문구로 보호되어 있습니다. 암호 문구를 입력해 주세요.",
  privateKeyInvalid: "개인 키가 올바르지 않습니다: {{detail}}",
  formatUnknown: "알 수 없는 형식",
  noKeyProvided: "키가 없습니다. 개인 키를 붙여 넣거나 파일을 선택해 주세요.",
  keyFileTooLarge: "개인 키 파일로 보기에는 너무 큽니다. 파일을 확인해 주세요.",
  publicKeyGiven: "공개 키입니다. .pub 파일이 아닌 개인 키 파일을 가져와 주세요.",
  puttygenMissing:
    "PuTTY 키(.ppk)를 변환하려면 Paseo 호스트에 puttygen을 설치한 뒤(sudo apt install putty-tools) 다시 시도해 주세요.",
  puttyConversionFailed: "PuTTY 키를 변환할 수 없습니다: {{detail}}",
  puttyPassphraseHint: "암호 문구를 확인해 주세요.",
  keyFormatUnknown:
    "인식할 수 없는 형식입니다. OpenSSH/PEM 키(-----BEGIN ... PRIVATE KEY-----)나 PuTTY 키(.ppk)를 가져와 주세요.",
  keyGenerateFailed: "키를 생성할 수 없습니다: {{detail}}",
  keyInUse: "다음 세션에서 이 키를 사용하고 있습니다: {{names}}.",
  publicKeyUnreadable: "공개 키를 읽을 수 없습니다.",
  revokeBlobInvalid: "키가 올바르지 않습니다.",
  publishFailed: "키를 등록할 수 없습니다.",
  keyAlreadyPresent: "이미 등록되어 있습니다",
  keyAdded: "~/.ssh/authorized_keys에 추가했습니다",
  keyLoginVerified: "{{status}}. 키 로그인을 확인했습니다.",
  keyLoginVerifiedLinked: "{{status}}. 키 로그인을 확인했고 이 키를 세션에 연결했습니다.",
  keyLoginUnverified:
    "{{status}}. 키 로그인은 확인하지 못했습니다. 보호된 키의 암호 문구를 저장하지 않았거나 서버가 키 인증을 거부했을 수 있습니다.",
  revokeWouldLockOut: "이 세션은 이 키로 접속합니다. 접속 권한을 잃지 않도록 먼저 세션의 키를 바꿔 주세요.",
  revokeFailed: "키 등록을 해제할 수 없습니다.",
  keyRemoved: "authorized_keys에서 삭제했습니다.",
  keyWasAbsent: "등록되어 있지 않았습니다.",
  keyRefused: "키 인증이 거부되었습니다. 암호 문구가 저장되지 않았을 수도 있습니다.",
  keyAccepted: "키 인증에 성공했습니다.",

  mobaPpkSkipped:
    "PuTTY 키는 가져오지 않았습니다({{path}}). 키 탭에서 .ppk 파일을 가져오면 변환되어 세션에 연결할 수 있습니다.",
  mobaWindowsKeySkipped: "Windows 경로의 키는 가져오지 않았습니다({{path}}). 키 탭에서 가져온 뒤 세션에 연결해 주세요.",
  mobaUnknownType: "유형 {{type}}",
  noFileProvided: "파일이 없습니다. 파일을 선택해 주세요.",

  monitorUnavailable: "모니터링 정보를 가져올 수 없습니다.",

  logStarted: "{{label}}: 로그 기록 시작 {{date}}",
  logStopped: "로그 기록 종료",
  logSessionEnded: "세션 종료",
  logNameInvalid: "로그 이름이 올바르지 않습니다.",
  logInProgress: "기록 중인 로그입니다. 기록을 멈춘 뒤 삭제해 주세요.",
  alertActivity: "{{label}}: {{seconds}}초 동안 조용하다가 새 출력이 있습니다.",
  alertKeyword: '{{label}}: "{{keyword}}" - {{line}}',
  alertIdle: "{{label}}: {{idle}}초 동안 출력이 없습니다. 명령이 끝났을 수 있습니다(실행 시간 {{active}}초).",
  alertSessionEnded: "{{label}}: 세션이 종료되었습니다.",

  emulatorModulesMissing: "터미널 에뮬레이션에 필요한 Paseo 모듈을 불러올 수 없습니다({{error}}).",
  daemonAddressNotFound: "Paseo 데몬 주소를 찾을 수 없습니다.",
  terminalNotFound: "터미널을 찾을 수 없습니다.",

  sshExited: "ssh가 종료되었습니다(코드 {{code}}).",
  tunnelNotFound: "터널을 찾을 수 없습니다.",
};

const dictionaries: Record<SupportedLocale, Dictionary> = { en, fr, ko };

let current: SupportedLocale | null = null;

/** Same folder as server/store.ts dataDir(); not imported from there to keep store.ts free to use st(). */
function localeFile(): string {
  const dir = join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "ssh-manager");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return join(dir, "locale.json");
}

/** The language server text uses: the last one the app reported, else English. */
export function serverLocale(): SupportedLocale {
  if (current) return current;
  try {
    const file = localeFile();
    current = existsSync(file) ? pickLocale(JSON.parse(readFileSync(file, "utf8"))?.locale) : "en";
  } catch {
    current = "en";
  }
  return current;
}

/** Record the app language reported by a client. */
export function setServerLocale(locale: string): SupportedLocale {
  const next = pickLocale(locale);
  if (next !== current) {
    current = next;
    try {
      writeFileSync(localeFile(), JSON.stringify({ locale: next }));
    } catch {
      // Not fatal: the language is still applied until the plugin reloads.
    }
  }
  return next;
}

function fill(template: string, params?: Record<string, string | number>): string {
  return template.replace(/{{\s*(\w+)\s*}}/g, (_m, name: string) => {
    const value = params?.[name];
    return value === undefined ? "" : String(value);
  });
}

/** Server text in the current language, with {{placeholders}} filled in. */
export function st(key: Key, params?: Record<string, string | number>): string {
  return fill(dictionaries[serverLocale()][key] ?? en[key], params);
}

/**
 * Server text for a remote script that prints it inside double quotes (`echo "..." >&2`): the
 * characters the shell interprets there (" $ ` \) are escaped in the translated text. Params are
 * inserted after escaping, so a param can be a shell variable such as "$p".
 */
export function shellText(key: Key, params?: Record<string, string>): string {
  return fill((dictionaries[serverLocale()][key] ?? en[key]).replace(/["$`\\]/g, "\\$&"), params);
}
