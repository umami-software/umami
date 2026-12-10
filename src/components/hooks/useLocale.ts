import { useEffect } from 'react';
import { LOCALE_CONFIG } from '@/lib/constants';
import { httpGet } from '@/lib/fetch';
import { getDateLocale, getTextDirection } from '@/lib/lang';
import { useApp } from '@/store/app';
import { setUserConfig } from '@/store/user-config';
import enUS from '../../../public/intl/messages/en-US.json';
import { useForceUpdate } from './useForceUpdate';

const messages = {
  'en-US': enUS,
};

// Any message a translation lacks, at any depth, falls back to English rather than showing its key.
function withFallback(fallback: Record<string, any>, translated: Record<string, any> = {}) {
  const result = { ...fallback };

  for (const [key, value] of Object.entries(translated)) {
    const isSection = value && typeof value === 'object' && !Array.isArray(value);
    result[key] = isSection && fallback[key] ? withFallback(fallback[key], value) : value;
  }

  return result;
}

const selector = (state: { locale: string }) => state.locale;
const timeFormatSelector = (state: { timeFormat: string }) => state.timeFormat;

export function useLocale() {
  const locale = useApp(selector);
  const timeFormat = useApp(timeFormatSelector);
  const forceUpdate = useForceUpdate();
  const dir = getTextDirection(locale);
  const dateLocale = getDateLocale(locale);

  async function loadMessages(locale: string) {
    const { data } = await httpGet(`${process.env.basePath || ''}/intl/messages/${locale}.json`);

    messages[locale] = withFallback(enUS, data);
  }

  async function saveLocale(value: string) {
    if (!messages[value]) {
      await loadMessages(value);
    }

    // Also updates the app's locale.
    setUserConfig(LOCALE_CONFIG, value);

    if (locale === value) {
      forceUpdate();
    }
  }

  useEffect(() => {
    if (!messages[locale]) {
      saveLocale(locale);
    }
  }, [locale]);

  useEffect(() => {
    document.documentElement.lang = locale.split('-')[0];
    document.documentElement.setAttribute('dir', getTextDirection(locale));
  }, [locale]);

  useEffect(() => {
    const url = new URL(window?.location?.href);
    const locale = url.searchParams.get('locale');

    if (locale) {
      saveLocale(locale);
    }
  }, []);

  return { locale, saveLocale, messages, dir, dateLocale, timeFormat };
}
