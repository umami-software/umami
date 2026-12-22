import crypto from 'node:crypto';
import { startOfDay, startOfMonth, startOfWeek } from 'date-fns';
import { v4, v5, v7 } from 'uuid';
import { getAppSecret } from './app-secret';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const SALT_LENGTH = 64;
const TAG_LENGTH = 16;
const TAG_POSITION = SALT_LENGTH + IV_LENGTH;
const ENC_POSITION = TAG_POSITION + TAG_LENGTH;

const HASH_ALGO = 'sha512';
const HASH_ENCODING = 'hex';

// Derived keys of recent tokens. Deriving a key blocks the event loop for ~2 ms, and
// every authenticated request decrypts a token whose salt never changes.
const KEY_CACHE_SIZE = 1000;
const keyCache = new Map<string, Buffer>();

const getKey = (password: string, salt: Buffer) =>
  crypto.pbkdf2Sync(password, salt, 10000, 32, 'sha512');

export function encrypt(value: any, secret: any) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const salt = crypto.randomBytes(SALT_LENGTH);
  const key = getKey(secret, salt);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);

  const tag = cipher.getAuthTag();

  return Buffer.concat([salt, iv, tag, encrypted]).toString('base64');
}

export function decrypt(value: any, secret: any) {
  const str = Buffer.from(String(value), 'base64');

  // Signed-out and share page requests send no usable token, so don't derive a key for them.
  if (str.length < ENC_POSITION) {
    throw new Error('Invalid token');
  }

  const salt = str.subarray(0, SALT_LENGTH);
  const iv = str.subarray(SALT_LENGTH, TAG_POSITION);
  const tag = str.subarray(TAG_POSITION, ENC_POSITION);
  const encrypted = str.subarray(ENC_POSITION);

  const cacheKey = crypto.createHash('sha256').update(secret).update(salt).digest('base64');
  const key = keyCache.get(cacheKey) ?? getKey(secret, salt);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);

  decipher.setAuthTag(tag);

  const decrypted = decipher.update(encrypted) + decipher.final('utf8');

  // final() throws unless the token is authentic, so forged tokens can't fill the cache.
  keyCache.set(cacheKey, key);

  if (keyCache.size > KEY_CACHE_SIZE) {
    keyCache.delete(keyCache.keys().next().value);
  }

  return decrypted;
}

export function hash(...args: string[]) {
  return crypto.createHash(HASH_ALGO).update(args.join('')).digest(HASH_ENCODING);
}

export function md5(...args: string[]) {
  return crypto.createHash('md5').update(args.join('')).digest('hex');
}

export function secret() {
  return hash(getAppSecret());
}

export function uuid(...args: any) {
  if (args.length) {
    return v5(hash(...args, secret()), v5.DNS);
  }

  return process.env.USE_UUIDV7 ? v7() : v4();
}

export function createAuthKey() {
  return crypto.randomBytes(16).toString('hex');
}

const SALT_ROTATION_PERIODS: Record<string, (date: Date) => Date> = {
  day: startOfDay,
  daily: startOfDay,
  week: startOfWeek,
  weekly: startOfWeek,
  month: startOfMonth,
  monthly: startOfMonth,
};

/**
 * Session salt, controlled by SALT_ROTATION:
 * - unset/empty: rotates monthly (default)
 * - day/daily, week/weekly, month/monthly: rotates on that period
 * - any other string: a fixed salt derived from that string (no rotation)
 */
export function getSalt(saltRotation: string | undefined, createdAt: Date): string {
  const value = saltRotation?.trim();

  if (!value) {
    return hash(startOfMonth(createdAt).toUTCString());
  }

  const startOfPeriod = SALT_ROTATION_PERIODS[value.toLowerCase()];

  if (startOfPeriod) {
    return hash(startOfPeriod(createdAt).toUTCString());
  }

  return hash(value);
}
