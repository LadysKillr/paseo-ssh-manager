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
import { bindI18n, I18nProvider, messages, tr } from "./client/i18n";

const SCREEN_ID = "sessions";
const PANEL_ID = "ssh";

function SshScreen({ theme, navigation }: PluginScreenProps) {
  const paseo = usePaseo();
  return (
    <I18nProvider>
      <SshApp
        page
        theme={theme}
        paseo={paseo}
        workspaceId={null}
        localDir={null}
        openWorkspace={navigation ? (workspaceId) => navigation.openWorkspace({ workspaceId }) : undefined}
      />
    </I18nProvider>
  );
}

function SshPanel({ theme, workspaceId }: PluginWorkspacePanelProps) {
  const paseo = usePaseo();
  const directory = useWorkspace(workspaceId, (w) => w.directory);
  return (
    <I18nProvider>
      <SshApp theme={theme} paseo={paseo} workspaceId={workspaceId} localDir={directory} />
    </I18nProvider>
  );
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

function SshSettings(props: PluginSurfaceProps) {
  return (
    <I18nProvider>
      <SshSettingsBody {...props} />
    </I18nProvider>
  );
}

function SshSettingsBody({ theme }: PluginSurfaceProps) {
  const settings = useSettings(prefsSettings);
  if (settings.status !== "ready") return null;
  const values = settings.values;
  const current = String(values.monitorInterval);
  return (
    <View style={{ gap: 16, backgroundColor: theme.colors.surface0 }}>
      <SettingsSection title={tr("Appearance")}>
        <SettingsCard>
          <SettingsSelect
            label={tr("Theme")}
            hint={tr("MobaXterm: uses MobaXterm's dark colors. Paseo: follows the app theme.")}
            value={values.appearance}
            options={[
              { label: "Paseo", value: "paseo" },
              { label: "MobaXterm", value: "mobaxterm" },
            ]}
            onValueChange={(v) => void settings.save({ ...values, appearance: v as "mobaxterm" | "paseo" }, settings.revision)}
          />
          <SettingsSwitch
            label={tr("Hide the sidebar")}
            hint={tr("The sidebar (sessions / SFTP) is hidden and slides back in when the mouse reaches the left edge.")}
            value={values.sidebarAutoHide}
            onValueChange={(v) => void settings.save({ ...values, sidebarAutoHide: v }, settings.revision)}
          />
          <SettingsSwitch
            label="Remote monitoring"
            hint={tr("Status bar at the bottom (CPU, RAM, network, uptime, users, disks).")}
            value={values.remoteMonitoring}
            onValueChange={(v) => void settings.save({ ...values, remoteMonitoring: v }, settings.revision)}
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Terminal">
        <SettingsCard>
          <SettingsSelect
            label={tr("Font size")}
            hint={tr("Also: Ctrl + wheel, Ctrl + / Ctrl - in the terminal.")}
            value={String(values.terminalFontSize)}
            options={["10", "11", "12", "13", "14", "15", "16", "18", "20", "22", "24"].map((v) => ({ label: `${v} px`, value: v }))}
            onValueChange={(v) => void settings.save({ ...values, terminalFontSize: Number(v) }, settings.revision)}
          />
          <SettingsSwitch
            label={tr("Confirm closing a session")}
            hint={tr("Asks \"Close the session?\" before closing a terminal tab.")}
            value={values.confirmClose}
            onValueChange={(v) => void settings.save({ ...values, confirmClose: v }, settings.revision)}
          />
          <SettingsSwitch
            label={tr("Copy on select")}
            hint={tr("Like MobaXterm: selecting text copies it to the clipboard.")}
            value={values.copyOnSelect}
            onValueChange={(v) => void settings.save({ ...values, copyOnSelect: v }, settings.revision)}
          />
          <SettingsSwitch
            label={tr("Right click to paste")}
            hint={tr("Like MobaXterm: right click (and middle click) pastes the clipboard.")}
            value={values.rightClickPaste}
            onValueChange={(v) => void settings.save({ ...values, rightClickPaste: v }, settings.revision)}
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Monitoring">
        <SettingsCard>
          <SettingsSelect
            label={tr("Refresh rate")}
            hint={tr("Interval between two CPU / RAM / network / disk samples of the selected server.")}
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
  bindI18n(client.i18n);
  const cleanups = [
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
      title: messages.message("All my SSH sessions"),
      icon: "SquareTerminal",
      keywords: ["ssh", "server", "mobaxterm", "sftp", "terminal"],
      context: "global",
      onSelect: (ctx) => ctx.openScreen({ screenId: SCREEN_ID }),
    }),
    client.addCommandCenterItem({
      id: "ssh-open-panel",
      title: messages.message("Open the SSH panel in this workspace"),
      icon: "SquareTerminal",
      keywords: ["ssh", "sftp", "files", "multi-exec"],
      context: "workspace",
      onSelect: (ctx) => ctx.openPanel(PANEL_ID, { location: "explorer" }),
    }),
  ];
  return () => {
    for (const cleanup of cleanups) void cleanup();
  };
}
