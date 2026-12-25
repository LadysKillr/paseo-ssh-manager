import { useRpc } from "@getpaseo/plugin/client";
import { Icon, Modal, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { mobaImportRpc, mobaParseRpc, type MobaSession } from "../shared/rpc";
import { useRefreshServers } from "./data";
import { dialogStore } from "./dialog-store";
import { useT } from "./i18n";
import { afterMenu, errorMessage, MONO, type Styles } from "./util";
import { bytesToBase64, isWeb, pickFiles } from "./web";
import { Btn, Check, ErrorBox, Tabs } from "./widgets";

type Source = "file" | "path" | "paste";

export function MobaImportModal({ s, open, onClose }: { s: Styles; open: boolean; onClose(): void }) {
  s = s.modal; // dialogs keep the Paseo theme
  const t = useT();
  const parse = useRpc(mobaParseRpc);
  const doImport = useRpc(mobaImportRpc);
  const refresh = useRefreshServers();
  const toast = useToast();
  const [source, setSource] = useState<Source>(isWeb ? "file" : "path");
  const [path, setPath] = useState("");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [prefix, setPrefix] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [result, setResult] = useState<{ sessions: MobaSession[]; skipped: { kind: string; count: number }[] } | null>(null);

  const parsed = useMutation({
    mutationFn: (input: { base64?: string; path?: string; text?: string }) => parse(input),
    onSuccess: (res) => {
      setResult(res);
      const next: Record<string, boolean> = {};
      res.sessions.forEach((m) => (next[m.key] = !m.alreadyImported));
      setSelected(next);
    },
  });

  const imported = useMutation({
    mutationFn: () =>
      doImport({ sessions: (result?.sessions ?? []).filter((m) => selected[m.key]), groupPrefix: prefix.trim() || undefined }),
    onSuccess: (res) => {
      toast.show(t("keys.moba.imported", { count: res.imported }), { variant: "success" });
      refresh();
      onClose();
    },
  });

  const chooseFile = async () => {
    const files = await pickFiles();
    const file = files[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      toast.error(t("keys.moba.fileTooLarge"));
      return;
    }
    setFileName(file.name);
    const bytes = new Uint8Array(await file.slice(0, file.size).arrayBuffer());
    parsed.mutate({ base64: bytesToBase64(bytes) });
  };

  const sessions = result?.sessions ?? [];
  // Sessions at the top level have no group; "" is their group key, shown as "(root)".
  const groups = Array.from(new Set(sessions.map((m) => m.group || "")));
  const count = sessions.filter((m) => selected[m.key]).length;

  return (
    <Modal title={t("keys.moba.title")} open={open} onOpenChange={(o) => !o && onClose()}>
      <Modal.Content>
        <View style={[s.card, { padding: 10, gap: 4 }]}>
          <Text style={s.text}>{t("keys.moba.intro")}</Text>
          <Text style={s.muted}>{t("keys.moba.step1")}</Text>
          <Text style={s.muted}>{t("keys.moba.step2")}</Text>
          <Text style={s.small}>{t("keys.moba.scope")}</Text>
        </View>

        <Tabs<Source>
          s={s}
          value={source}
          onChange={setSource}
          options={[
            ...(isWeb ? [{ value: "file" as const, label: t("keys.sourceFile"), icon: "Upload" }] : []),
            { value: "path" as const, label: t("keys.sourcePath"), icon: "HardDrive" },
            { value: "paste" as const, label: t("keys.moba.sourcePaste"), icon: "ClipboardPaste" },
          ]}
        />
        {source === "file" ? (
          <View style={[s.row, { gap: 8 }]}>
            <Btn s={s} primary icon="FileUp" label={t("keys.moba.chooseFile")} busy={parsed.isPending} onPress={() => void chooseFile()} />
            {fileName ? <Text style={s.muted}>{fileName}</Text> : null}
          </View>
        ) : null}
        {source === "path" ? (
          <View style={[s.row, { gap: 8 }]}>
            <TextInput
              value={path}
              onChangeText={setPath}
              placeholder="~/MobaXterm.ini"
              placeholderTextColor={s.c.foregroundMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={[s.input, { flex: 1, fontFamily: MONO }]}
            />
            <Btn s={s} primary label={t("keys.moba.read")} disabled={!path.trim()} busy={parsed.isPending} onPress={() => parsed.mutate({ path })} />
          </View>
        ) : null}
        {source === "paste" ? (
          <View style={{ gap: 8 }}>
            <TextInput
              multiline
              value={text}
              onChangeText={setText}
              placeholder={t("keys.moba.pastePlaceholder")}
              placeholderTextColor={s.c.foregroundMuted}
              autoCapitalize="none"
              autoCorrect={false}
              textAlignVertical="top"
              style={[s.input, { minHeight: 120, fontFamily: MONO, fontSize: 11 }]}
            />
            <Btn s={s} primary label={t("keys.moba.analyze")} disabled={!text.trim()} busy={parsed.isPending} onPress={() => parsed.mutate({ text })} />
          </View>
        ) : null}

        {parsed.error ? <ErrorBox s={s} message={errorMessage(parsed.error)} /> : null}

        {result ? (
          <View style={{ gap: 8 }}>
            <View style={[s.row, { justifyContent: "space-between" }]}>
              <Text style={[s.text, { fontWeight: "600" }]}>
                {t("keys.moba.found", { count: sessions.length })}
                {result.skipped.length
                  ? `  -  ${t("keys.moba.skipped", { list: result.skipped.map((k) => `${k.count} ${k.kind}`).join(", ") })}`
                  : ""}
              </Text>
              <View style={[s.row, { gap: 4 }]}>
                <Btn
                  s={s}
                  compact
                  label={t("keys.moba.selectAll")}
                  onPress={() => {
                    const next: Record<string, boolean> = {};
                    sessions.forEach((m) => (next[m.key] = true));
                    setSelected(next);
                  }}
                />
                <Btn s={s} compact label={t("keys.moba.selectNone")} onPress={() => setSelected({})} />
              </View>
            </View>
            {groups.map((g) => (
              <View key={g} style={{ gap: 2 }}>
                <View style={[s.row, { gap: 6, marginTop: 4 }]}>
                  <Icon name="Folder" size={14} color={s.x.folder} />
                  <Text style={[s.muted, { fontWeight: "600" }]}>{g || t("keys.moba.root")}</Text>
                </View>
                {sessions
                  .filter((m) => (m.group || "") === g)
                  .map((m) => (
                    <View key={m.key} style={[s.row, { gap: 8, paddingLeft: 18, opacity: m.alreadyImported ? 0.55 : 1 }]}>
                      <Check s={s} checked={!!selected[m.key]} onToggle={() => setSelected({ ...selected, [m.key]: !selected[m.key] })} />
                      <Icon name="SquareTerminal" size={14} color={s.x.ssh} />
                      <View style={{ flex: 1 }}>
                        <Text style={s.text}>
                          {m.name}
                          {m.kind !== "SSH" ? <Text style={s.small}>{`  (${m.kind})`}</Text> : null}
                          {m.alreadyImported ? <Text style={s.small}>{`  ${t("keys.moba.alreadyPresent")}`}</Text> : null}
                        </Text>
                        <Text style={s.small}>
                          {m.user ? `${m.user}@` : ""}
                          {m.host}
                          {m.port ? `:${m.port}` : ""}
                          {m.jumpHost ? `  ${t("keys.moba.via", { host: m.jumpHost })}` : ""}
                          {m.identityFile ? `  ${t("keys.moba.keyFile", { file: m.identityFile })}` : ""}
                        </Text>
                        {m.warning ? <Text style={[s.small, { color: s.c.statusWarning }]}>{m.warning}</Text> : null}
                      </View>
                    </View>
                  ))}
              </View>
            ))}
            <View style={{ gap: 4 }}>
              <Text style={s.muted}>{t("keys.moba.folderLabel")}</Text>
              <TextInput
                value={prefix}
                onChangeText={setPrefix}
                placeholder="MobaXterm"
                placeholderTextColor={s.c.foregroundMuted}
                style={s.input}
              />
            </View>
          </View>
        ) : null}

        {imported.error ? <ErrorBox s={s} message={errorMessage(imported.error)} /> : null}
        <Pressable
          onPress={() => {
            // Close this sheet first, then open the other one.
            dialogStore.set(null);
            afterMenu(() => dialogStore.set({ kind: "import-ssh" }));
          }}
          style={[s.row, { gap: 6 }]}
        >
          <Icon name="FileKey" size={13} color={s.x.blue} />
          <Text style={[s.small, { color: s.x.blue }]}>{t("keys.moba.importSshConfig")}</Text>
        </Pressable>
        <View style={[s.row, { gap: 8, justifyContent: "flex-end" }]}>
          <Btn s={s} label={t("common.cancel")} onPress={onClose} />
          <Btn s={s} primary icon="Download" label={t("keys.moba.importCount", { count })} disabled={!count} busy={imported.isPending} onPress={() => imported.mutate()} />
        </View>
      </Modal.Content>
    </Modal>
  );
}
