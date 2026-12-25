import { useRpc } from "@getpaseo/plugin/client";
import { copyText, Icon, Modal, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import {
  keysDeleteRpc,
  keysDeployRpc,
  keysGenerateRpc,
  keysImportRpc,
  keysListRpc,
  keysPassphraseRpc,
  type KeyInfo,
  type KeyOpResult,
  type Server,
} from "../shared/rpc";
import { useRefreshServers } from "./data";
import { useT } from "./i18n";
import { errorMessage, isHovered, MONO, useLinger, type Styles } from "./util";
import { confirmAction, isWeb, pickFiles } from "./web";
import { Btn, Check, Dot, Empty, ErrorBox, IconBtn, Tabs } from "./widgets";

export const KEYS_KEY = ["ssh-manager", "keys"];

export function useKeys() {
  const list = useRpc(keysListRpc);
  return useQuery({ queryKey: KEYS_KEY, queryFn: () => list({}), staleTime: 15_000 });
}

function Label({ s, children }: { s: Styles; children: string }) {
  return <Text style={s.muted}>{children}</Text>;
}

function Input(props: {
  s: Styles;
  value: string;
  onChange(v: string): void;
  placeholder?: string;
  secure?: boolean;
  mono?: boolean;
  multiline?: boolean;
}) {
  const { s } = props;
  return (
    <TextInput
      value={props.value}
      onChangeText={props.onChange}
      placeholder={props.placeholder}
      placeholderTextColor={s.c.foregroundMuted}
      secureTextEntry={props.secure}
      multiline={props.multiline}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      textAlignVertical={props.multiline ? "top" : undefined}
      style={[s.input, props.mono ? { fontFamily: MONO, fontSize: 11 } : null, props.multiline ? { minHeight: 140 } : null]}
    />
  );
}

function SecurityNote({ s, children }: { s: Styles; children: string }) {
  return (
    <View style={[s.row, { gap: 8, alignItems: "flex-start", padding: 8, borderRadius: 4, borderWidth: 1, borderColor: s.c.border, backgroundColor: s.c.surface1 }]}>
      <Icon name="ShieldCheck" size={16} color={s.x.green} />
      <Text style={[s.small, { flex: 1 }]}>{children}</Text>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* Generate (MobaKeyGen)                                               */
/* ------------------------------------------------------------------ */

function GenerateModal({ s, open, onClose }: { s: Styles; open: boolean; onClose(): void }) {
  s = s.modal; // dialogs keep the Paseo theme
  const t = useT();
  const generate = useRpc(keysGenerateRpc);
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState("");
  const [type, setType] = useState<"ed25519" | "rsa" | "ecdsa">("ed25519");
  const [comment, setComment] = useState("");
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [remember, setRemember] = useState(true);
  const mismatch = pass !== pass2;
  const mutation = useMutation({
    mutationFn: () => generate({ name: name.trim(), type, comment: comment.trim() || undefined, passphrase: pass || undefined, rememberPassphrase: remember }),
    onSuccess: (res) => {
      toast.show(t("keys.keyGenerated", { name: res.key.name }), { variant: "success" });
      void qc.invalidateQueries({ queryKey: KEYS_KEY });
      onClose();
    },
  });
  return (
    <Modal title={t("keys.generateTitle")} open={open} onOpenChange={(o) => !o && onClose()}>
      <Modal.Content>
        <Label s={s}>{t("common.name")}</Label>
        <Input s={s} value={name} onChange={setName} placeholder={t("keys.namePlaceholder")} />
        <Label s={s}>{t("keys.type")}</Label>
        <Tabs<"ed25519" | "rsa" | "ecdsa">
          s={s}
          value={type}
          onChange={setType}
          options={[
            { value: "ed25519", label: t("keys.ed25519Recommended"), icon: "Sparkles" },
            { value: "rsa", label: "RSA 4096", icon: "KeyRound" },
            { value: "ecdsa", label: "ECDSA 521", icon: "KeyRound" },
          ]}
        />
        <Label s={s}>{t("keys.commentLabel")}</Label>
        <Input s={s} value={comment} onChange={setComment} placeholder={`${name || t("keys.defaultKeyName")}@paseo`} />
        <Label s={s}>{t("keys.passphraseRecommended")}</Label>
        <Input s={s} value={pass} onChange={setPass} secure />
        <Label s={s}>{t("keys.confirmPassphrase")}</Label>
        <Input s={s} value={pass2} onChange={setPass2} secure />
        {mismatch && pass2 ? <Text style={[s.small, { color: s.x.red }]}>{t("keys.passphraseMismatch")}</Text> : null}
        {pass ? (
          <Check s={s} checked={remember} onToggle={() => setRemember(!remember)} label={t("keys.rememberPassphraseFull")} />
        ) : null}
        <SecurityNote s={s}>{t("keys.generateNote")}</SecurityNote>
        {mutation.error ? <ErrorBox s={s} message={errorMessage(mutation.error)} /> : null}
        <View style={[s.row, { gap: 8, justifyContent: "flex-end" }]}>
          <Btn s={s} label={t("common.cancel")} onPress={onClose} />
          <Btn s={s} primary icon="KeyRound" label={t("keys.generate")} disabled={!name.trim() || mismatch} busy={mutation.isPending} onPress={() => mutation.mutate()} />
        </View>
      </Modal.Content>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Import                                                              */
/* ------------------------------------------------------------------ */

type ImportSource = "path" | "file" | "paste";

function ImportKeyModal({ s, open, puttygen, onClose }: { s: Styles; open: boolean; puttygen: boolean; onClose(): void }) {
  s = s.modal; // dialogs keep the Paseo theme
  const t = useT();
  const doImport = useRpc(keysImportRpc);
  const qc = useQueryClient();
  const toast = useToast();
  const [source, setSource] = useState<ImportSource>("path");
  const [name, setName] = useState("");
  const [path, setPath] = useState("");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [pass, setPass] = useState("");
  const [remember, setRemember] = useState(true);
  const mutation = useMutation({
    mutationFn: () =>
      doImport({
        name: name.trim() || (fileName ?? path.split("/").pop() ?? t("keys.defaultKeyName")).replace(/\.(ppk|pem|key)$/i, ""),
        privateKey: source === "path" ? undefined : text,
        path: source === "path" ? path.trim() : undefined,
        passphrase: pass || undefined,
        rememberPassphrase: remember,
      }),
    onSuccess: (res) => {
      setText("");
      toast.show(t("keys.keyImported", { name: res.key.name, type: res.key.type }), { variant: "success" });
      void qc.invalidateQueries({ queryKey: KEYS_KEY });
      onClose();
    },
  });
  const choose = async () => {
    const files = await pickFiles();
    const f = files[0];
    if (!f) return;
    if (f.size > 64 * 1024) {
      toast.error(t("keys.fileTooLarge"));
      return;
    }
    const bytes = new Uint8Array(await f.slice(0, f.size).arrayBuffer());
    let str = "";
    for (let i = 0; i < bytes.length; i += 1) str += String.fromCharCode(bytes[i]!);
    setText(str);
    setFileName(f.name);
    if (!name) setName(f.name.replace(/\.(ppk|pem|key)$/i, ""));
  };
  const ready = source === "path" ? !!path.trim() : !!text.trim();
  return (
    <Modal title={t("keys.importPrivateKey")} open={open} onOpenChange={(o) => !o && onClose()}>
      <Modal.Content>
        <Tabs<ImportSource>
          s={s}
          value={source}
          onChange={setSource}
          options={[
            { value: "path", label: t("keys.sourcePath"), icon: "HardDrive" },
            ...(isWeb ? [{ value: "file" as const, label: t("keys.sourceFile"), icon: "FileUp" }] : []),
            { value: "paste", label: t("common.paste"), icon: "ClipboardPaste" },
          ]}
        />
        {source === "path" ? (
          <>
            <Label s={s}>{t("keys.pathLabel")}</Label>
            <Input s={s} value={path} onChange={setPath} placeholder={t("keys.pathPlaceholder")} mono />
            <SecurityNote s={s}>{t("keys.pathNote")}</SecurityNote>
          </>
        ) : null}
        {source === "file" ? (
          <View style={[s.row, { gap: 8 }]}>
            <Btn s={s} primary icon="FileUp" label={t("keys.chooseKeyFile")} onPress={() => void choose()} />
            {fileName ? <Text style={s.muted}>{fileName}</Text> : null}
          </View>
        ) : null}
        {source === "paste" ? (
          <Input s={s} value={text} onChange={setText} multiline mono placeholder={"-----BEGIN OPENSSH PRIVATE KEY-----\n...\n-----END OPENSSH PRIVATE KEY-----"} />
        ) : null}
        {source !== "path" ? (
          <SecurityNote s={s}>{t("keys.uploadNote")}</SecurityNote>
        ) : null}
        <Label s={s}>{t("keys.nameInManager")}</Label>
        <Input s={s} value={name} onChange={setName} placeholder={t("keys.importNamePlaceholder")} />
        <Label s={s}>{t("keys.keyPassphraseIfAny")}</Label>
        <Input s={s} value={pass} onChange={setPass} secure />
        {pass ? (
          <Check s={s} checked={remember} onToggle={() => setRemember(!remember)} label={t("keys.rememberPassphrase")} />
        ) : null}
        {!puttygen ? (
          <Text style={s.small}>{t("keys.puttygenMissing")}</Text>
        ) : (
          <Text style={s.small}>{t("keys.puttygenAvailable")}</Text>
        )}
        {mutation.error ? <ErrorBox s={s} message={errorMessage(mutation.error)} /> : null}
        <View style={[s.row, { gap: 8, justifyContent: "flex-end" }]}>
          <Btn s={s} label={t("common.cancel")} onPress={onClose} />
          <Btn s={s} primary icon="Import" label={t("keys.import")} disabled={!ready} busy={mutation.isPending} onPress={() => mutation.mutate()} />
        </View>
      </Modal.Content>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Deploy to servers                                                   */
/* ------------------------------------------------------------------ */

type DeployAction = "publish" | "check" | "revoke";

function DeployModal({ s, open, keyInfo, servers, initial, onClose }: { s: Styles; open: boolean; keyInfo: KeyInfo; servers: readonly Server[]; initial: DeployAction; onClose(): void }) {
  s = s.modal; // dialogs keep the Paseo theme
  const t = useT();
  const deploy = useRpc(keysDeployRpc);
  const qc = useQueryClient();
  const refreshServers = useRefreshServers();
  const [action, setAction] = useState<DeployAction>(initial);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [setIdentity, setSetIdentity] = useState(true);
  const [results, setResults] = useState<KeyOpResult[] | null>(null);
  const ids = servers.filter((x) => selected[x.id]).map((x) => x.id);
  const mutation = useMutation({
    mutationFn: () => deploy({ id: keyInfo.id, serverIds: ids, action, setAsIdentity: action === "publish" ? setIdentity : undefined }),
    onSuccess: (res) => {
      setResults(res.results);
      void qc.invalidateQueries({ queryKey: KEYS_KEY });
      refreshServers();
    },
  });
  const go = async () => {
    if (action === "revoke") {
      const ok = await confirmAction(
        t("keys.revokeTitle"),
        t("keys.revokeConfirm", { name: keyInfo.name, count: ids.length }),
        t("keys.revoke"),
      );
      if (!ok) return;
    }
    mutation.mutate();
  };
  return (
    <Modal title={t("keys.deployTitle", { name: keyInfo.name })} open={open} onOpenChange={(o) => !o && onClose()}>
      <Modal.Content>
        <Tabs<DeployAction>
          s={s}
          value={action}
          onChange={(a) => {
            setAction(a);
            setResults(null);
          }}
          options={[
            { value: "publish", label: t("keys.publish"), icon: "Upload" },
            { value: "check", label: t("keys.check"), icon: "ShieldQuestion" },
            { value: "revoke", label: t("keys.revoke"), icon: "ShieldX" },
          ]}
        />
        <Text style={s.muted}>
          {action === "publish" ? t("keys.publishHint") : action === "check" ? t("keys.checkHint") : t("keys.revokeHint")}
        </Text>
        <View style={[s.row, { justifyContent: "space-between" }]}>
          <Text style={[s.muted, { fontWeight: "600" }]}>
            {t("keys.sessionsSelected", { selected: ids.length, total: servers.length })}
          </Text>
          <View style={[s.row, { gap: 4 }]}>
            <Btn
              s={s}
              compact
              label={t("keys.selectAll")}
              onPress={() => {
                const next: Record<string, boolean> = {};
                servers.forEach((x) => (next[x.id] = true));
                setSelected(next);
              }}
            />
            <Btn s={s} compact label={t("keys.selectNone")} onPress={() => setSelected({})} />
          </View>
        </View>
        <View style={{ gap: 2 }}>
          {servers.map((x) => {
            const r = results?.find((y) => y.id === x.id);
            return (
              <View key={x.id} style={{ gap: 2 }}>
                <View style={[s.row, { gap: 8 }]}>
                  <Check s={s} checked={!!selected[x.id]} onToggle={() => setSelected({ ...selected, [x.id]: !selected[x.id] })} />
                  <Icon name="SquareTerminal" size={13} color={x.color || s.x.ssh} />
                  <Text style={[s.text, { flex: 1 }]}>{x.name}</Text>
                  {r ? <Dot color={r.ok ? s.x.green : s.x.red} /> : null}
                </View>
                {r ? <Text style={[s.small, { paddingLeft: 46, color: r.ok ? s.c.foregroundMuted : s.x.red }]}>{r.message}</Text> : null}
              </View>
            );
          })}
        </View>
        {action === "publish" ? (
          <Check s={s} checked={setIdentity} onToggle={() => setSetIdentity(!setIdentity)} label={t("keys.setAsIdentity")} />
        ) : null}
        {mutation.error ? <ErrorBox s={s} message={errorMessage(mutation.error)} /> : null}
        <View style={[s.row, { gap: 8, justifyContent: "flex-end" }]}>
          <Btn s={s} label={t("common.close")} onPress={onClose} />
          <Btn
            s={s}
            primary
            danger={action === "revoke"}
            icon={action === "publish" ? "Upload" : action === "check" ? "ShieldQuestion" : "ShieldX"}
            label={action === "publish" ? t("keys.publish") : action === "check" ? t("keys.check") : t("keys.revoke")}
            disabled={!ids.length}
            busy={mutation.isPending}
            onPress={() => void go()}
          />
        </View>
      </Modal.Content>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Passphrase memory                                                   */
/* ------------------------------------------------------------------ */

function PassphraseModal({ s, open, keyInfo, onClose }: { s: Styles; open: boolean; keyInfo: KeyInfo; onClose(): void }) {
  s = s.modal; // dialogs keep the Paseo theme
  const t = useT();
  const set = useRpc(keysPassphraseRpc);
  const qc = useQueryClient();
  const toast = useToast();
  const [pass, setPass] = useState("");
  const mutation = useMutation({
    mutationFn: (value: string | null) => set({ id: keyInfo.id, passphrase: value }),
    onSuccess: (_, value) => {
      toast.show(value ? t("keys.passphraseSaved") : t("keys.passphraseForgotten"), { variant: "success" });
      void qc.invalidateQueries({ queryKey: KEYS_KEY });
      onClose();
    },
  });
  return (
    <Modal title={t("keys.passphraseTitle", { name: keyInfo.name })} open={open} onOpenChange={(o) => !o && onClose()}>
      <Modal.Content>
        <Text style={s.muted}>{t("keys.passphraseHint")}</Text>
        <Input s={s} value={pass} onChange={setPass} secure placeholder={t("keys.passphrase")} />
        {mutation.error ? <ErrorBox s={s} message={errorMessage(mutation.error)} /> : null}
        <View style={[s.row, { gap: 8, justifyContent: "flex-end" }]}>
          {keyInfo.passphraseStored ? <Btn s={s} danger icon="Trash2" label={t("keys.forget")} onPress={() => mutation.mutate(null)} /> : null}
          <Btn s={s} label={t("common.cancel")} onPress={onClose} />
          <Btn s={s} primary icon="Save" label={t("keys.verifyAndSave")} disabled={!pass} busy={mutation.isPending} onPress={() => mutation.mutate(pass)} />
        </View>
      </Modal.Content>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Manager                                                             */
/* ------------------------------------------------------------------ */

type KeyDialog =
  | { kind: "generate" }
  | { kind: "import" }
  | { kind: "deploy"; key: KeyInfo; action: DeployAction }
  | { kind: "passphrase"; key: KeyInfo }
  | null;

export function KeyManager({ s, servers }: { s: Styles; servers: readonly Server[] }) {
  const t = useT();
  const keys = useKeys();
  const del = useRpc(keysDeleteRpc);
  const qc = useQueryClient();
  const toast = useToast();
  const [dialog, setDialog] = useState<KeyDialog>(null);
  const dlg = useLinger(dialog);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = keys.data?.keys ?? [];

  const remove = async (k: KeyInfo) => {
    const lines = [
      t("keys.deleteConfirm", { name: k.name, type: k.type, fingerprint: k.fingerprint }),
      k.source === "ssh-dir" ? t("keys.deleteSshDirWarning", { path: k.path }) : "",
      k.usedBy.length ? t("keys.deleteUsedBy", { names: k.usedBy.join(", ") }) : "",
      t("keys.deleteRevokeTip"),
      t("keys.irreversible"),
    ].filter(Boolean);
    if (!(await confirmAction(t("keys.deleteTitle"), lines.join("\n\n"), t("common.delete")))) return;
    if (k.source === "ssh-dir" && !(await confirmAction(t("common.confirm"), t("keys.deleteFileConfirm", { path: k.path }), t("keys.yesDelete")))) return;
    try {
      const res = await del({ id: k.id, detach: true });
      toast.show(res.detached.length ? t("keys.deletedAndDetached", { names: res.detached.join(", ") }) : t("keys.deleted"), { variant: "success" });
      if (openId === k.id) setOpenId(null);
      void qc.invalidateQueries({ queryKey: KEYS_KEY });
      void qc.invalidateQueries({ queryKey: ["ssh-manager", "servers"] });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={[s.row, { gap: 0, paddingHorizontal: 2, backgroundColor: s.x.toolbar, borderBottomWidth: 1, borderBottomColor: s.c.border }]}>
        <IconBtn s={s} icon="KeyRound" label={t("keys.generateKeyPair")} color={s.x.star} size={15} onPress={() => setDialog({ kind: "generate" })} />
        <IconBtn s={s} icon="Import" label={t("keys.importPrivateKey")} color={s.x.green} size={15} onPress={() => setDialog({ kind: "import" })} />
        <IconBtn s={s} icon="RefreshCw" label={t("common.refresh")} color={s.x.green} size={15} onPress={() => void qc.invalidateQueries({ queryKey: KEYS_KEY })} />
      </View>
      <View style={{ padding: 8, gap: 6 }}>
        {keys.isLoading ? <ActivityIndicator color={s.c.accent} /> : null}
        {keys.error ? <ErrorBox s={s} message={errorMessage(keys.error)} /> : null}
        {keys.data && list.length === 0 ? (
          <Empty s={s} icon="KeyRound" text={t("keys.empty")}>
            <View style={[s.row, { gap: 8 }]}>
              <Btn s={s} primary icon="KeyRound" label={t("keys.generate")} onPress={() => setDialog({ kind: "generate" })} />
              <Btn s={s} icon="Import" label={t("keys.import")} onPress={() => setDialog({ kind: "import" })} />
            </View>
          </Empty>
        ) : null}
        {list.map((k) => {
          const open = openId === k.id;
          return (
            <View key={k.id} style={{ borderWidth: 1, borderColor: open ? s.c.accent : s.c.border, borderRadius: 4, backgroundColor: s.c.surface1 }}>
              <Pressable
                onPress={() => setOpenId(open ? null : k.id)}
                style={(state) => [s.row, { gap: 8, padding: 8, backgroundColor: isHovered(state) ? s.c.surface2 : "transparent" }]}
              >
                <Icon name={k.encrypted ? "KeySquare" : "KeyRound"} size={18} color={k.encrypted ? s.x.green : s.x.star} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[s.text, { fontWeight: "600" }]} numberOfLines={1}>
                    {k.name}
                  </Text>
                  <Text style={s.small} numberOfLines={1}>
                    {k.type} {k.bits ? t("keys.bits", { bits: k.bits }) : ""}
                    {k.source === "ssh-dir" ? "  -  ~/.ssh" : ""}
                    {`  -  ${k.encrypted ? (k.passphraseStored ? t("keys.statusPassphraseSaved") : t("keys.statusProtected")) : t("keys.statusNoPassphrase")}`}
                    {k.usedBy.length ? `  -  ${t("keys.sessionCount", { count: k.usedBy.length })}` : ""}
                  </Text>
                </View>
                <IconBtn s={s} icon="Trash2" label={t("keys.deleteKeyNamed", { name: k.name })} color={s.x.red} size={14} onPress={() => void remove(k)} />
                <Icon name={open ? "ChevronUp" : "ChevronDown"} size={14} color={s.c.foregroundMuted} />
              </Pressable>
              {open ? (
                <View style={{ padding: 8, paddingTop: 0, gap: 6 }}>
                  <Text style={[s.small, { fontFamily: MONO }]} selectable>
                    {k.fingerprint}
                  </Text>
                  <Text style={[s.small, { fontFamily: MONO, color: s.c.foreground }]} selectable numberOfLines={3}>
                    {k.publicKey}
                  </Text>
                  {k.usedBy.length ? <Text style={s.small}>{t("keys.usedBy", { names: k.usedBy.join(", ") })}</Text> : null}
                  {!k.encrypted ? (
                    <Text style={[s.small, { color: s.c.statusWarning }]}>{t("keys.noPassphraseWarning")}</Text>
                  ) : null}
                  <View style={[s.row, { gap: 6, flexWrap: "wrap" }]}>
                    <Btn s={s} compact primary icon="Upload" label={t("keys.publish")} onPress={() => setDialog({ kind: "deploy", key: k, action: "publish" })} />
                    <Btn s={s} compact icon="ShieldQuestion" label={t("keys.check")} onPress={() => setDialog({ kind: "deploy", key: k, action: "check" })} />
                    <Btn s={s} compact icon="ShieldX" label={t("keys.revoke")} onPress={() => setDialog({ kind: "deploy", key: k, action: "revoke" })} />
                    <Btn
                      s={s}
                      compact
                      icon="Copy"
                      label={t("keys.copyPublicKey")}
                      onPress={() => void copyText(k.publicKey).then(() => toast.show(t("keys.publicKeyCopied")))}
                    />
                    {k.encrypted ? (
                      <Btn
                        s={s}
                        compact
                        icon="LockKeyhole"
                        label={k.passphraseStored ? t("keys.passphraseStoredButton") : t("keys.rememberPassphraseButton")}
                        onPress={() => setDialog({ kind: "passphrase", key: k })}
                      />
                    ) : null}
                    <Btn s={s} compact danger icon="Trash2" label={t("common.delete")} onPress={() => void remove(k)} />
                  </View>
                </View>
              ) : null}
            </View>
          );
        })}
        <SecurityNote s={s}>{t("keys.storageNote")}</SecurityNote>
      </View>
      {dlg.shown?.kind === "generate" ? <GenerateModal s={s} open={dlg.open} onClose={() => setDialog(null)} /> : null}
      {dlg.shown?.kind === "import" ? (
        <ImportKeyModal s={s} open={dlg.open} puttygen={keys.data?.puttygen ?? false} onClose={() => setDialog(null)} />
      ) : null}
      {dlg.shown?.kind === "deploy" ? (
        <DeployModal
          s={s}
          open={dlg.open}
          keyInfo={dlg.shown.key}
          servers={servers}
          initial={dlg.shown.action}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dlg.shown?.kind === "passphrase" ? <PassphraseModal s={s} open={dlg.open} keyInfo={dlg.shown.key} onClose={() => setDialog(null)} /> : null}
    </View>
  );
}
