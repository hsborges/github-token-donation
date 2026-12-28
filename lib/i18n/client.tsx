"use client";

import * as React from "react";
import { readCookie } from "@/lib/cookies";
import {
  type Dictionary,
  getDictionary,
  isLocale,
  LOCALE_COOKIE,
  type Locale,
  matchLocale,
} from "@/lib/i18n";

const I18nContext = React.createContext<{
  locale: Locale;
  t: Dictionary;
  setLocale: (locale: Locale) => void;
} | null>(null);

// Locale precedence: explicit choice (cookie) > browser preference > default
function detectLocale(): Locale {
  const chosen = readCookie(document.cookie, LOCALE_COOKIE);
  return isLocale(chosen) ? chosen : matchLocale(navigator.languages.join(","));
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocale] = React.useState<Locale | null>(null);

  React.useEffect(() => setLocale(detectLocale()), []);
  React.useEffect(() => {
    if (locale) document.documentElement.lang = locale;
  }, [locale]);

  const value = React.useMemo(
    () =>
      locale && {
        locale,
        t: getDictionary(locale),
        setLocale: (chosen: Locale) => {
          // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not available in every browser
          document.cookie = `${LOCALE_COOKIE}=${chosen}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`;
          setLocale(chosen);
        },
      },
    [locale],
  );

  // The static HTML is the same for everyone: wait for the locale instead of flashing the wrong one
  if (!value) return null;
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = React.useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside <I18nProvider>");
  return context;
}
