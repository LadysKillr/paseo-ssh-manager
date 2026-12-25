import { defineTranslations, useTranslation, type PluginI18n } from "@getpaseo/plugin/client";
import * as app from "./app";
import * as common from "./common";
import * as files from "./files";
import * as keys from "./keys";
import * as sessions from "./sessions";
import * as settings from "./settings";
import * as terminal from "./terminal";

/*
 * The plugin follows the Paseo app language (Settings > Language). English is the source
 * and the fallback; French is the plugin's original text; Korean is added.
 *
 * - Inside React components: `const t = useT();` then `t("files.upload")`.
 * - Outside components (helpers, event handlers built at module level): `tr("files.upload")`.
 * - Registration labels (titles of screens, panels, Command Center items): `msg("settings.theme")`.
 *
 * Never compute translated text at module load time (top-level constants): the language
 * can change while the plugin runs. Build such text inside a function or a component.
 */

const en = {
  common: common.en,
  app: app.en,
  files: files.en,
  keys: keys.en,
  sessions: sessions.en,
  settings: settings.en,
  terminal: terminal.en,
};

const fr = {
  common: common.fr,
  app: app.fr,
  files: files.fr,
  keys: keys.fr,
  sessions: sessions.fr,
  settings: settings.fr,
  terminal: terminal.fr,
};

const ko = {
  common: common.ko,
  app: app.ko,
  files: files.ko,
  keys: keys.ko,
  sessions: sessions.ko,
  settings: settings.ko,
  terminal: terminal.ko,
};

export const messages = defineTranslations({ resources: { en, fr, ko } });

/** Translation function for the current app language, for use inside React components. */
export function useT() {
  return useTranslation(messages).t;
}

/** The current app language ("en", "fr", "ko", or any other app locale). */
export function useLocale(): string {
  return useTranslation(messages).locale;
}

export type T = ReturnType<typeof useT>;

/** A label that the host resolves in the app language (screen titles, Command Center items). */
export const msg = messages.message;

let runtime: PluginI18n | null = null;

/** Called once by the client entry so that `tr` works outside React components. */
export function installI18n(i18n: PluginI18n | undefined): () => void {
  runtime = i18n ?? null;
  return () => {
    if (runtime === i18n) runtime = null;
  };
}

/** Translation function for code that runs outside React components. */
export const tr = ((key: string, options?: Record<string, unknown>) => {
  if (runtime) {
    return (runtime.t as unknown as (m: unknown, k: string, o?: Record<string, unknown>) => string)(messages, key, options);
  }
  return englishFallback(key, options);
}) as unknown as T;

function englishFallback(key: string, options?: Record<string, unknown>): string {
  const lookup = (path: string): string | undefined => {
    let node: unknown = en;
    for (const part of path.split(".")) {
      if (!node || typeof node !== "object") return undefined;
      node = (node as Record<string, unknown>)[part];
    }
    return typeof node === "string" ? node : undefined;
  };
  const count = typeof options?.count === "number" ? options.count : undefined;
  const template =
    (count === 1 ? lookup(`${key}_one`) : undefined) ?? lookup(key) ?? lookup(`${key}_other`) ?? key;
  return template.replace(/{{-?\s*([^},\s]+)[^}]*}}/g, (_m, name: string) => {
    const value = options?.[name];
    return value === undefined ? "" : String(value);
  });
}
