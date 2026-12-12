import { create } from 'zustand';
import { getApiUrl } from '@/lib/api-url';
import { getClientAuthToken } from '@/lib/client';
import { THEME_CONFIG, USER_CONFIG_TYPES } from '@/lib/constants';
import { httpGet, httpPost } from '@/lib/fetch';
import { getItem, removeItem, setItem } from '@/lib/storage';

/**
 * User settings, saved to the user_config table so they follow the user across machines.
 *
 * localStorage caches the settings so the app starts with them before the server answers, and so
 * pages without a signed-in user (login, shares) still use them. Changes are sent to the server
 * only once `loadUserConfig` has run for the signed-in user.
 */

export type UserConfigKey = keyof typeof USER_CONFIG_TYPES;

type UserConfigValues = Partial<Record<UserConfigKey, any>>;

interface UserConfigState {
  values: UserConfigValues;
  /** The user whose settings are loaded. Until set, changes are only kept in this browser. */
  userId: string | null;
}

const KEYS = Object.keys(USER_CONFIG_TYPES) as UserConfigKey[];

// The users whose settings this browser has already merged with the server.
const SYNCED_USERS = 'umami.user-config.synced';

// react-zen keeps the theme here; it predates the user config.
const ZEN_THEME_KEY = 'theme';

function readLocal(key: UserConfigKey) {
  const value = getItem(key);

  if (value == null && key === THEME_CONFIG && typeof window !== 'undefined') {
    const theme = localStorage.getItem(ZEN_THEME_KEY);

    return theme === 'light' || theme === 'dark' ? theme : undefined;
  }

  return value ?? undefined;
}

function writeLocal(key: UserConfigKey, value: any) {
  if (value == null) {
    removeItem(key);
  } else {
    setItem(key, value);
  }
}

function readAllLocal() {
  const values: UserConfigValues = {};

  for (const key of KEYS) {
    const value = readLocal(key);

    if (value !== undefined) {
      values[key] = value;
    }
  }

  return values;
}

const store = create<UserConfigState>(() => ({
  values: readAllLocal(),
  userId: null,
}));

function getHeaders() {
  return { authorization: `Bearer ${getClientAuthToken()}` };
}

async function fetchConfig(): Promise<Record<string, any>> {
  const res = await httpGet(getApiUrl('/me/config'), {}, getHeaders());

  if (!res.ok) {
    throw new Error(res.data?.error?.message || 'Failed to load user settings.');
  }

  return res.data || {};
}

// Saves run one at a time, so the server ends up with the last change.
let queue: Promise<unknown> = Promise.resolve();

function saveConfig(data: Record<string, any>) {
  const result = queue.then(async () => {
    const res = await httpPost(getApiUrl('/me/config'), data, getHeaders());

    if (!res.ok) {
      throw new Error(res.data?.error?.message || 'Failed to save user settings.');
    }
  });

  queue = result.catch(() => {});

  return result;
}

export function getUserConfig<T = any>(key: UserConfigKey): T | undefined {
  return store.getState().values[key];
}

/** Saves a setting. A null or undefined value removes it, so the default applies. */
export function setUserConfig(key: UserConfigKey, value: any) {
  if ((value ?? undefined) === store.getState().values[key]) {
    return;
  }

  const values = { ...store.getState().values };

  if (value == null) {
    delete values[key];
  } else {
    values[key] = value;
  }

  store.setState({ values });
  writeLocal(key, value);

  if (store.getState().userId) {
    saveConfig({ [USER_CONFIG_TYPES[key]]: value ?? null }).catch(() => {
      // The setting still applies in this browser; the next change will try again.
    });
  }
}

export function removeUserConfig(key: UserConfigKey) {
  setUserConfig(key, null);
}

/** Calls `callback` with the new value whenever the setting changes, including on load. */
export function onUserConfigChange(key: UserConfigKey, callback: (value: any) => void) {
  return store.subscribe((state, prev) => {
    if (state.values[key] !== prev.values[key]) {
      callback(state.values[key]);
    }
  });
}

/**
 * Loads the user's settings from the server and applies them.
 *
 * The first time any user signs in on this browser, settings saved only here are uploaded, so
 * nothing is lost when moving from localStorage. After that the server is the source of truth:
 * the cache then holds the settings of whoever used this browser last, so it is never moved
 * into another user's account.
 */
export async function loadUserConfig(userId: string) {
  const data = await fetchConfig();
  const synced: string[] = getItem(SYNCED_USERS) || [];
  const isFirstSync = !synced.includes(userId);
  const migrateLocal = isFirstSync && synced.length === 0;
  const local = store.getState().values;
  const values: UserConfigValues = {};
  const upload: Record<string, any> = {};

  for (const key of KEYS) {
    const type = USER_CONFIG_TYPES[key];

    if (data[type] != null) {
      values[key] = data[type];
    } else if (migrateLocal && local[key] != null) {
      values[key] = local[key];
      upload[type] = local[key];
    }

    writeLocal(key, values[key]);
  }

  store.setState({ values, userId });

  if (isFirstSync) {
    try {
      if (Object.keys(upload).length > 0) {
        await saveConfig(upload);
      }

      setItem(SYNCED_USERS, [...synced, userId]);
    } catch {
      // Not marked as synced, so the upload is retried on the next load.
    }
  }
}

export const useUserConfigStore = store;

export function useUserConfig<T = any>(key: UserConfigKey): T | undefined {
  return store(state => state.values[key]);
}
