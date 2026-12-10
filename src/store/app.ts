import { create } from 'zustand';
import {
  DATE_RANGE_CONFIG,
  DEFAULT_DATE_RANGE_VALUE,
  DEFAULT_LOCALE,
  DEFAULT_TIME_FORMAT,
  LOCALE_CONFIG,
  TIME_FORMAT_CONFIG,
  TIME_FORMATS,
  TIMEZONE_CONFIG,
} from '@/lib/constants';
import { getTimezone } from '@/lib/date';
import { setHour12 } from '@/lib/lang';
import { getUserConfig, onUserConfigChange } from '@/store/user-config';

const getDefaultLocale = () => process.env.defaultLocale || DEFAULT_LOCALE;

const initialState = {
  locale: getUserConfig(LOCALE_CONFIG) || getDefaultLocale(),
  timezone: getUserConfig(TIMEZONE_CONFIG) || getTimezone(),
  timeFormat: getUserConfig(TIME_FORMAT_CONFIG) || DEFAULT_TIME_FORMAT,
  dateRangeValue: getUserConfig(DATE_RANGE_CONFIG) || DEFAULT_DATE_RANGE_VALUE,
  share: null,
  shareToken: null,
  user: null,
};

const store = create(() => ({ ...initialState }));

setHour12(toHour12(initialState.timeFormat));

function toHour12(timeFormat: string) {
  return timeFormat === TIME_FORMATS.h12
    ? true
    : timeFormat === TIME_FORMATS.h24
      ? false
      : undefined;
}

export function setTimezone(timezone: string) {
  store.setState({ timezone });
}

export function setLocale(locale: string) {
  store.setState({ locale });
}

export function setTimeFormat(timeFormat: string) {
  setHour12(toHour12(timeFormat));
  store.setState({ timeFormat });
}

export function setShareData(share: object | null, shareToken: { token?: string } | null) {
  store.setState({ share, shareToken });
}

export function setUser(user: object) {
  store.setState({ user });
}

export function setDateRangeValue(dateRangeValue: string) {
  store.setState({ dateRangeValue });
}

// Saved settings change when they are edited and when the user's settings load from the server.
onUserConfigChange(LOCALE_CONFIG, value => setLocale(value || getDefaultLocale()));
onUserConfigChange(TIMEZONE_CONFIG, value => setTimezone(value || getTimezone()));
onUserConfigChange(TIME_FORMAT_CONFIG, value => setTimeFormat(value || DEFAULT_TIME_FORMAT));
onUserConfigChange(DATE_RANGE_CONFIG, value =>
  setDateRangeValue(value || DEFAULT_DATE_RANGE_VALUE),
);

export const useApp = store;
