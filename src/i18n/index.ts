import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '@/src/locales/en.json';

export type SupportedLang = 'en' | 'am' | 'fr' | 'ar';

export interface LanguageOption {
  code: SupportedLang;
  label: string;
  shortLabel: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', shortLabel: 'EN', dir: 'ltr' },
  { code: 'am', label: 'አማርኛ', shortLabel: 'አማ', dir: 'ltr' },
  { code: 'fr', label: 'Français', shortLabel: 'FR', dir: 'ltr' },
  { code: 'ar', label: 'العربية', shortLabel: 'ع', dir: 'rtl' },
];

const STORAGE_KEY = 'aura_lang';

const loadedLanguages = new Set<SupportedLang>(['en']);

const LOCALE_LOADERS: Record<Exclude<SupportedLang, 'en'>, () => Promise<{ default: Record<string, unknown> }>> = {
  am: () => import('@/src/locales/am.json'),
  fr: () => import('@/src/locales/fr.json'),
  ar: () => import('@/src/locales/ar.json'),
};

async function ensureLanguageLoaded(lang: SupportedLang): Promise<void> {
  if (lang === 'en' || loadedLanguages.has(lang)) return;
  try {
    const mod = await LOCALE_LOADERS[lang]();
    i18n.addResourceBundle(lang, 'translation', mod.default, true, true);
    loadedLanguages.add(lang);
  } catch {
    // Fallback to English bundle gracefully if chunk fetch fails offline
  }
}

function getInitialLanguage(): SupportedLang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY) as SupportedLang | null;
    if (saved && ['en', 'am', 'fr', 'ar'].includes(saved)) return saved;
  } catch {
    // ignore storage restriction
  }
  return 'en';
}

export function applyDocumentDirection(lang: SupportedLang): void {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.setAttribute('lang', lang);
  document.documentElement.setAttribute('dir', dir);
}

const initialLng = typeof window !== 'undefined' ? getInitialLanguage() : 'en';

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

if (typeof window !== 'undefined') {
  applyDocumentDirection(initialLng);
  if (initialLng !== 'en') {
    void ensureLanguageLoaded(initialLng).then(() => {
      void i18n.changeLanguage(initialLng);
    });
  }
}

export function changeAuraLanguage(lang: SupportedLang): void {
  applyDocumentDirection(lang);
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage restriction
  }
  if (loadedLanguages.has(lang)) {
    void i18n.changeLanguage(lang);
  } else {
    void ensureLanguageLoaded(lang).then(() => {
      void i18n.changeLanguage(lang);
    });
  }
}

export default i18n;
