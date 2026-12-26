import { useTranslation, defineTranslations, type PluginClientContext } from "@getpaseo/plugin/client";
import type { ReactNode } from "react";
import en from "./locales/en.json";
import fr from "./locales/fr.json";

/**
 * Message catalogue. Keys are the English source text; `en` is required by Paseo
 * and is the fallback for every other locale.
 */
export const messages = defineTranslations({ resources: { en, fr } });

type Translate = (messages: unknown, key: unknown, options?: unknown) => string;

let translate: Translate | null = null;

/** Binds the app language source once, from index.client.tsx. */
export function bindI18n(i18n: PluginClientContext["i18n"]) {
  translate = i18n.t.bind(i18n) as unknown as Translate;
}

/**
 * Translates a message key in the app's current language. A plain function on
 * purpose: it works in JSX, in event callbacks and in module helpers. Returns the
 * key itself (English) when called before the client context is bound.
 */
export function tr(key: string, options?: Record<string, unknown>): string {
  return translate ? translate(messages, key, options) : key;
}

/**
 * Subscribes its subtree to the app language. `useTranslation` re-renders the
 * subscribers when the user changes language in Paseo, which is what makes the
 * `tr()` calls below it pick up the new locale without reloading the plugin.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  useTranslation(messages);
  return <>{children}</>;
}
