import i18n, { changeLanguage, use as applyI18nPlugin } from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import ko from './locales/ko.json';
import en from './locales/en.json';

export type AppLocale = 'ko' | 'en';

export const ACVIM_REFERENCE_URL =
  'https://onlinelibrary.wiley.com/doi/10.1111/jvim.15488';

export function resolveLocale(override?: string | null): AppLocale {
  if (override === 'ko' || override === 'en') {
    return override;
  }
  const deviceCode = Localization.getLocales()[0]?.languageCode;
  return deviceCode === 'ko' ? 'ko' : 'en';
}

const resources = {
  ko: { translation: ko },
  en: { translation: en },
} as const;

if (!i18n.isInitialized) {
  void applyI18nPlugin(initReactI18next).init({
    resources,
    lng: resolveLocale(),
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
    initAsync: false,
  });
}

export async function initI18n(override?: string | null): Promise<AppLocale> {
  const target = resolveLocale(override);
  if (i18n.language !== target) {
    await changeLanguage(target);
  }
  return target;
}

export async function setAppLocale(locale: AppLocale): Promise<void> {
  if (i18n.language !== locale) {
    await changeLanguage(locale);
  }
}

export default i18n;
