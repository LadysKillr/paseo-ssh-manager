import { useRpc } from "@getpaseo/plugin/client";
import { useEffect, useRef } from "react";
import { i18nSetLocaleRpc } from "../../shared/i18n";
import { useLocale } from "./index";

/**
 * Tell the daemon which language the app shows, so server-built text (errors, alerts,
 * notifications, log banners) uses it too. Sent once per mounted surface and again on change.
 */
export function useServerLocaleSync(): void {
  const locale = useLocale();
  const setLocale = useRpc(i18nSetLocaleRpc);
  const send = useRef(setLocale);
  send.current = setLocale;
  useEffect(() => {
    void send.current({ locale }).catch(() => undefined);
  }, [locale]);
}
