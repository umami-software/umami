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

// The users whose settings this browser has already merged with the server. Once there is one, the
// cached settings belong to a user and must not be uploaded to another user's account.
const SYNCED_USERS = 'umami.user-config.synced';
const MIGRATION_STARTED = 'umami.user-config.migration-started';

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

function pendingKey(userId: string) {
  return `umami.user-config.pending.${userId}`;
}

// Persist edits before sending them. Each queued save retries any remaining changes for this user.
let queue: Promise<boolean> | undefined;

function saveConfig(userId: string, changes?: Record<string, any>) {
  const key = pendingKey(userId);
  const headers = getHeaders();

  if (changes) {
    setItem(key, { ...getItem(key), ...changes });
  }

  async function flush() {
    const data = getItem(key);
    if (store.getState().userId !== userId) {
      return false;
    }
    if (!data) {
      return true;
    }

    const res = await httpPost(getApiUrl('/me/config'), data, headers);

    if (!res.ok) {
      return false;
    }

    // An edit made while the request was in flight still needs to be sent.
    const pending = getItem(key) ?? {};
    for (const [type, value] of Object.entries(data)) {
      if (JSON.stringify(pending[type]) === JSON.stringify(value)) {
        delete pending[type];
      }
    }

    if (Object.keys(pending).length) {
      setItem(key, pending);
    } else {
      removeItem(key);
    }

    return true;
  }

  // A failed request leaves the changes in storage for the next edit or load.
  queue = (queue ? queue.then(flush) : flush()).catch(() => false);
  return queue;
}

export function getUserConfig<T = any>(key: UserConfigKey): T | undefined {
  return store.getState().values[key];
}

/** Saves a setting. A null or undefined value removes it, so the default applies. */
export function setUserConfig(key: UserConfigKey, value: any) {
  const { userId, values: current } = store.getState();
  if ((value ?? undefined) === current[key]) {
    if (userId && getItem(pendingKey(userId))) {
      void saveConfig(userId);
    }
    return;
  }

  const values = { ...current };

  if (value == null) {
    delete values[key];
  } else {
    values[key] = value;
  }

  store.setState({ values });
  writeLocal(key, value);

  if (userId) {
    void saveConfig(userId, { [USER_CONFIG_TYPES[key]]: value ?? null });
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
 * The first time anyone signs in on this browser, settings saved only here are uploaded, so
 * nothing is lost when moving from localStorage. Pending edits take precedence over server values.
 */
export async function loadUserConfig(userId: string) {
  const data = await fetchConfig();
  const synced: string[] = getItem(SYNCED_USERS) || [];
  const isFirstSync = synced.length === 0;
  // Once the first upload is queued, its settings belong to that user even if it fails.
  const migrateLocal = isFirstSync && !getItem(MIGRATION_STARTED);
  const local = store.getState().values;
  const values: UserConfigValues = {};
  const upload: Record<string, any> = getItem(pendingKey(userId)) ?? {};

  for (const key of KEYS) {
    const type = USER_CONFIG_TYPES[key];

    if (Object.hasOwn(upload, type)) {
      // A pending null is an explicit deletion, even if the server still has the old value.
      if (upload[type] != null) {
        values[key] = upload[type];
      }
    } else if (data[type] != null) {
      values[key] = data[type];
    } else if (migrateLocal && local[key] != null) {
      values[key] = local[key];
      upload[type] = local[key];
    }

    writeLocal(key, values[key]);
  }

  store.setState({ values, userId });

  if (Object.keys(upload).length > 0) {
    if (migrateLocal) {
      setItem(MIGRATION_STARTED, true);
    }

    if (!(await saveConfig(userId, upload))) return;
  }

  if (isFirstSync) {
    setItem(SYNCED_USERS, [userId]);
    removeItem(MIGRATION_STARTED);
  }
}

export const useUserConfigStore = store;

export function useUserConfig<T = any>(key: UserConfigKey): T | undefined {
  return store(state => state.values[key]);
}
