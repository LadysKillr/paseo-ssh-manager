import type {
  PluginClientContext,
  PluginScreenProps,
  PluginSidebarItemProps,
  PluginSurfaceProps,
  PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import { usePaseo, useSettings, useWorkspace } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsSection, SettingsSelect, SettingsSwitch, SidebarRow } from "@getpaseo/plugin/client/ui";
import { View } from "react-native";
import { prefsSettings } from "./shared/settings";
import { SshApp } from "./client/app";
import { installI18n, msg, useT } from "./client/i18n";
import { useServerLocaleSync } from "./client/i18n/sync";

const SCREEN_ID = "sessions";
const PANEL_ID = "ssh";

function SshScreen({ theme, navigation }: PluginScreenProps) {
  const paseo = usePaseo();
  useServerLocaleSync();
  return (
    <SshApp
      page
      theme={theme}
      paseo={paseo}
      workspaceId={null}
      localDir={null}
      openWorkspace={navigation ? (workspaceId) => navigation.openWorkspace({ workspaceId }) : undefined}
    />
  );
}

function SshPanel({ theme, workspaceId }: PluginWorkspacePanelProps) {
  const paseo = usePaseo();
  useServerLocaleSync();
  const directory = useWorkspace(workspaceId, (w) => w.directory);
  return <SshApp theme={theme} paseo={paseo} workspaceId={workspaceId} localDir={directory} />;
}

function SshSidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="SquareTerminal"
      label="SSH"
      active={currentScreen?.screenId === SCREEN_ID}
      onPress={() => openScreen({ screenId: SCREEN_ID })}
    />
  );
}

const INTERVALS = ["2", "5", "10", "30", "60"] as const;

function SshSettings({ theme }: PluginSurfaceProps) {
  const t = useT();
  useServerLocaleSync();
  const settings = useSettings(prefsSettings);
  if (settings.status !== "ready") return null;
  const values = settings.values;
  const current = String(values.monitorInterval);
  return (
    <View style={{ gap: 16, backgroundColor: theme.colors.surface0 }}>
      <SettingsSection title={t("settings.appearance")}>
        <SettingsCard>
          <SettingsSelect
            label={t("settings.theme")}
            hint={t("settings.themeHint")}
            value={values.appearance}
            options={[
              { label: "Paseo", value: "paseo" },
              { label: "MobaXterm", value: "mobaxterm" },
            ]}
            onValueChange={(v) => void settings.save({ ...values, appearance: v as "mobaxterm" | "paseo" }, settings.revision)}
          />
          <SettingsSwitch
            label={t("settings.sidebarAutoHide")}
            hint={t("settings.sidebarAutoHideHint")}
            value={values.sidebarAutoHide}
            onValueChange={(v) => void settings.save({ ...values, sidebarAutoHide: v }, settings.revision)}
          />
          <SettingsSwitch
            label={t("settings.remoteMonitoring")}
            hint={t("settings.remoteMonitoringHint")}
            value={values.remoteMonitoring}
            onValueChange={(v) => void settings.save({ ...values, remoteMonitoring: v }, settings.revision)}
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={t("settings.terminal")}>
        <SettingsCard>
          <SettingsSelect
            label={t("settings.fontSize")}
            hint={t("settings.fontSizeHint")}
            value={String(values.terminalFontSize)}
            options={["10", "11", "12", "13", "14", "15", "16", "18", "20", "22", "24"].map((v) => ({ label: `${v} px`, value: v }))}
            onValueChange={(v) => void settings.save({ ...values, terminalFontSize: Number(v) }, settings.revision)}
          />
          <SettingsSwitch
            label={t("settings.confirmClose")}
            hint={t("settings.confirmCloseHint")}
            value={values.confirmClose}
            onValueChange={(v) => void settings.save({ ...values, confirmClose: v }, settings.revision)}
          />
          <SettingsSwitch
            label={t("settings.copyOnSelect")}
            hint={t("settings.copyOnSelectHint")}
            value={values.copyOnSelect}
            onValueChange={(v) => void settings.save({ ...values, copyOnSelect: v }, settings.revision)}
          />
          <SettingsSwitch
            label={t("settings.rightClickPaste")}
            hint={t("settings.rightClickPasteHint")}
            value={values.rightClickPaste}
            onValueChange={(v) => void settings.save({ ...values, rightClickPaste: v }, settings.revision)}
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={t("settings.monitoring")}>
        <SettingsCard>
          <SettingsSelect
            label={t("settings.refreshInterval")}
            hint={t("settings.refreshIntervalHint")}
            value={(INTERVALS as readonly string[]).includes(current) ? current : "5"}
            options={INTERVALS.map((v) => ({ label: `${v} s`, value: v }))}
            onValueChange={(v) => void settings.save({ ...values, monitorInterval: Number(v) }, settings.revision)}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}

export default function contribute(client: PluginClientContext) {
  const cleanups = [
    installI18n(client.i18n),
    client.addScreen({ id: SCREEN_ID, title: "SSH", Component: SshScreen }),
    client.addSidebarHeaderItem({ id: "ssh-sidebar", title: "SSH", Component: SshSidebarItem }),
    client.addWorkspacePanel({
      id: PANEL_ID,
      title: "SSH",
      icon: "SquareTerminal",
      locations: ["workspace", "explorer"],
      Component: SshPanel,
    }),
    client.addSettingsScreen({ id: "ssh-settings", title: "SSH Manager", icon: "SquareTerminal", Component: SshSettings }),
    client.addCommandCenterItem({
      id: "ssh-open-page",
      title: msg("settings.commandAllSessions"),
      icon: "SquareTerminal",
      keywords: ["ssh", "serveur", "server", "서버", "mobaxterm", "sftp", "terminal", "터미널"],
      context: "global",
      onSelect: (ctx) => ctx.openScreen({ screenId: SCREEN_ID }),
    }),
    client.addCommandCenterItem({
      id: "ssh-open-panel",
      title: msg("settings.commandOpenPanel"),
      icon: "SquareTerminal",
      keywords: ["ssh", "sftp", "fichiers", "files", "파일", "multi-exec"],
      context: "workspace",
      onSelect: (ctx) => ctx.openPanel(PANEL_ID, { location: "explorer" }),
    }),
  ];
  return () => {
    for (const cleanup of cleanups) void cleanup();
  };
}
