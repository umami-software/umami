import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_REGEX = /^[0-9a-fA-F]{64}$/;
const CONFIGURATION_ERROR = {
  code: 'gsc-error-encryption-not-configured',
  message: 'GSC_ENCRYPTION_KEY is missing or invalid. It must be a 32-byte (64-character hex) key.',
} as const;

/** Returns true when the dedicated GSC encryption key is configured correctly. */
export function isGscEncryptionConfigured(): boolean {
  const key = process.env.GSC_ENCRYPTION_KEY;
  return !!key && KEY_REGEX.test(key);
}

export function getGscEncryptionConfigurationError() {
  return CONFIGURATION_ERROR;
}

function getKey(): Buffer {
  if (!isGscEncryptionConfigured()) {
    throw new Error(CONFIGURATION_ERROR.message);
  }

  return Buffer.from(process.env.GSC_ENCRYPTION_KEY!, 'hex');
}

/** Encrypts a Google refresh token using AES-256-GCM. */
export function encryptGscToken(plaintext: string): string {
  if (!plaintext) {
    throw new Error('Cannot encrypt an empty Google refresh token.');
  }

  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);

  return [ciphertext.toString('hex'), iv.toString('hex'), cipher.getAuthTag().toString('hex')].join(':');
}

/** Decrypts a refresh token previously returned by encryptGscToken. */
export function decryptGscToken(stored: string): string {
  const [ciphertextHex, ivHex, authTagHex, ...extra] = stored.split(':');

  if (
    extra.length ||
    !ciphertextHex ||
    !/^[0-9a-f]+$/i.test(ciphertextHex) ||
    !/^[0-9a-f]{24}$/i.test(ivHex || '') ||
    !/^[0-9a-f]{32}$/i.test(authTagHex || '')
  ) {
    throw new Error('Stored Google refresh token has an invalid encrypted format.');
  }

  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextHex, 'hex')),
    decipher.final(),
  ]);

  return plaintext.toString('utf8');
}

/** Hashes OAuth state before persistence so the raw state is never stored in the database. */
export function hashGscOAuthState(state: string): string {
  return createHash('sha256').update(state).digest('hex');
}

/** Generates a high-entropy, URL-safe OAuth state value. */
export function generateGscOAuthState(): string {
  return randomBytes(32).toString('base64url');
}
