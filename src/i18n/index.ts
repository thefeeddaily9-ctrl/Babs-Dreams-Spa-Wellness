import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '@/src/locales/en.json';
import am from '@/src/locales/am.json';
import fr from '@/src/locales/fr.json';
import ar from '@/src/locales/ar.json';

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
    am: { translation: am },
    fr: { translation: fr },
    ar: { translation: ar },
  },
  lng: initialLng,
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

if (typeof window !== 'undefined') {
  applyDocumentDirection(initialLng);
}

export function changeAuraLanguage(lang: SupportedLang): void {
  i18n.changeLanguage(lang);
  applyDocumentDirection(lang);
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage restriction
  }
}

export default i18n;
