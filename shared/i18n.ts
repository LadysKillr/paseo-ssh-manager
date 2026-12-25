import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** Languages the plugin ships. English is the fallback for any other app language. */
export const SUPPORTED_LOCALES = ["en", "fr", "ko"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/** Map an app locale such as "fr-CA" or "ko-KR" to a shipped language. */
export function pickLocale(locale: string | null | undefined): SupportedLocale {
  const base = (locale ?? "").toLowerCase().split(/[-_]/)[0] ?? "";
  return (SUPPORTED_LOCALES as readonly string[]).includes(base) ? (base as SupportedLocale) : "en";
}

/**
 * The client tells the daemon which language the app shows, so messages built on the
 * server (errors, alerts, notifications, terminal log banners) use the same language.
 */
export const i18nSetLocaleRpc = defineRpc({
  name: "i18n.set-locale",
  input: z.object({ locale: z.string().max(35) }),
  output: z.object({ locale: z.enum(SUPPORTED_LOCALES) }),
});
