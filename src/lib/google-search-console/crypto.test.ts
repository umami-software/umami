import { beforeEach, expect, test, vi } from 'vitest';
import {
    decryptGscToken,
    encryptGscToken,
    generateGscOAuthState,
    getGscEncryptionConfigurationError,
    hashGscOAuthState,
    isGscEncryptionConfigured,
} from './crypto';

const KEY = 'a'.repeat(64);

beforeEach(() => {
    vi.unstubAllEnvs();
});

test('recognizes a valid 32-byte hexadecimal encryption key', () => {
    vi.stubEnv('GSC_ENCRYPTION_KEY', KEY);

    expect(isGscEncryptionConfigured()).toBe(true);
});

test.each(['', 'invalid', 'a'.repeat(63), 'a'.repeat(65), 'g'.repeat(64)])(
    'rejects an invalid encryption key: %s',
    key => {
        vi.stubEnv('GSC_ENCRYPTION_KEY', key);

        expect(isGscEncryptionConfigured()).toBe(false);
    },
);

test('reports the encryption configuration error', () => {
    expect(getGscEncryptionConfigurationError()).toEqual({
        code: 'gsc-error-encryption-not-configured',
        message:
            'GSC_ENCRYPTION_KEY is missing or invalid. It must be a 32-byte (64-character hex) key.',
    });
});

test('encrypts and decrypts a Google refresh token', () => {
    vi.stubEnv('GSC_ENCRYPTION_KEY', KEY);

    const token = 'google-refresh-token-example';
    const encrypted = encryptGscToken(token);

    expect(encrypted).not.toContain(token);
    expect(decryptGscToken(encrypted)).toBe(token);
});

test('uses a different initialization vector for each encryption', () => {
    vi.stubEnv('GSC_ENCRYPTION_KEY', KEY);

    const token = 'same-refresh-token';

    const first = encryptGscToken(token);
    const second = encryptGscToken(token);

    expect(first).not.toBe(second);
    expect(decryptGscToken(first)).toBe(token);
    expect(decryptGscToken(second)).toBe(token);
});

test('rejects an empty refresh token', () => {
    vi.stubEnv('GSC_ENCRYPTION_KEY', KEY);

    expect(() => encryptGscToken('')).toThrow(
        'Cannot encrypt an empty Google refresh token.',
    );
});

test('rejects encryption when the key is missing', () => {
    vi.stubEnv('GSC_ENCRYPTION_KEY', '');

    expect(() => encryptGscToken('refresh-token')).toThrow(
        'GSC_ENCRYPTION_KEY is missing or invalid.',
    );
});

test('rejects decryption when the key is missing', () => {
    vi.stubEnv('GSC_ENCRYPTION_KEY', KEY);

    const encrypted = encryptGscToken('refresh-token');

    vi.stubEnv('GSC_ENCRYPTION_KEY', '');

    expect(() => decryptGscToken(encrypted)).toThrow(
        'GSC_ENCRYPTION_KEY is missing or invalid.',
    );
});

test.each([
    '',
    'invalid',
    'abcd',
    'abcd:1234',
    'abcd:123456789012345678901234',
    'abcd:123456789012345678901234:12345678901234567890123456789012:extra',
])('rejects malformed encrypted token data: %s', stored => {
    vi.stubEnv('GSC_ENCRYPTION_KEY', KEY);

    expect(() => decryptGscToken(stored)).toThrow(
        'Stored Google refresh token has an invalid encrypted format.',
    );
});

test('rejects structurally valid data with an invalid authentication tag', () => {
    vi.stubEnv('GSC_ENCRYPTION_KEY', KEY);

    const stored =
        'abcd:123456789012345678901234:12345678901234567890123456789012';

    expect(() => decryptGscToken(stored)).toThrow(
        'Unsupported state or unable to authenticate data',
    );
});

test('rejects ciphertext modified after encryption', () => {
    vi.stubEnv('GSC_ENCRYPTION_KEY', KEY);

    const encrypted = encryptGscToken('refresh-token');
    const [ciphertext, iv, authTag] = encrypted.split(':');

    const modifiedCiphertext = `${ciphertext[0] === 'a' ? 'b' : 'a'}${ciphertext.slice(1)}`;
    const tampered = `${modifiedCiphertext}:${iv}:${authTag}`;

    expect(() => decryptGscToken(tampered)).toThrow();
});

test('rejects decryption with a different encryption key', () => {
    vi.stubEnv('GSC_ENCRYPTION_KEY', KEY);

    const encrypted = encryptGscToken('refresh-token');

    vi.stubEnv('GSC_ENCRYPTION_KEY', 'b'.repeat(64));

    expect(() => decryptGscToken(encrypted)).toThrow();
});

test('generates a high-entropy URL-safe OAuth state', () => {
    const state = generateGscOAuthState();

    expect(state).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(state, 'base64url')).toHaveLength(32);
});

test('generates a different OAuth state each time', () => {
    expect(generateGscOAuthState()).not.toBe(generateGscOAuthState());
});

test('hashes OAuth state deterministically using SHA-256', () => {
    const state = 'test-oauth-state';

    const first = hashGscOAuthState(state);
    const second = hashGscOAuthState(state);

    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(first).not.toBe(state);
});
