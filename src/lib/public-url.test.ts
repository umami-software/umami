import { describe, expect, test } from 'vitest';
import {
  getPublicBaseUrl,
  getPublicScriptUrls,
  isValidPublicUrl,
  normalizePublicUrl,
  PUBLIC_URL_MAX_LENGTH,
} from './public-url';

describe('team public URL preferences', () => {
  test.each([
    '',
    '   ',
    'https://track.example.com',
    'https://track.example.com/',
    'http://localhost:3000',
    'http://[::1]:3000',
  ])('accepts an optional HTTP(S) base URL: %s', value => {
    expect(isValidPublicUrl(value)).toBe(true);
  });

  test.each([
    'track.example.com',
    '//track.example.com',
    'https:track.example.com',
    'https:///track.example.com',
    'https://',
    'javascript:alert(1)',
    'data:text/html,test',
    'ftp://track.example.com',
    'https://user:password@track.example.com',
    'https://@track.example.com',
    'https://track.example.com?campaign=test',
    'https://track.example.com?',
    'https://track.example.com#public',
    'https://track.example.com#',
    'https://track.example.com/with space',
    'https://track.example.com/with\ttab',
    'https://track.example.com/with\nnewline',
    'https://track.example.com\\path',
  ])('rejects an invalid or ambiguous public URL: %s', value => {
    expect(isValidPublicUrl(value)).toBe(false);
  });

  test('requires the application base path so shared page assets and navigation resolve', () => {
    expect(isValidPublicUrl('https://track.example.com/analytics', '/analytics')).toBe(true);
    expect(isValidPublicUrl('https://track.example.com/analytics/', '/analytics')).toBe(true);
    expect(isValidPublicUrl('https://track.example.com/analytics')).toBe(false);
    expect(isValidPublicUrl('https://track.example.com', '/analytics')).toBe(false);
    expect(isValidPublicUrl('https://track.example.com/another-path', '/analytics')).toBe(false);
    expect(isValidPublicUrl('', '/analytics')).toBe(true);
  });

  test('limits the complete public URL to the database column length', () => {
    const origin = 'https://track.example.com';
    const basePath = `/${'a'.repeat(PUBLIC_URL_MAX_LENGTH - origin.length - 1)}`;
    expect(isValidPublicUrl(`${origin}${basePath}`, basePath)).toBe(true);
    expect(isValidPublicUrl(`${origin}${basePath}a`, `${basePath}a`)).toBe(false);
  });

  test('normalizes whitespace and trailing slashes without losing the base path', () => {
    expect(normalizePublicUrl(' https://track.example.com/analytics/// ')).toBe(
      'https://track.example.com/analytics',
    );
    expect(normalizePublicUrl('https://track.example.com/')).toBe('https://track.example.com');
  });

  test.each([null, '', '   '])('clears the preference for %s', value => {
    expect(normalizePublicUrl(value)).toBeNull();
  });
});

const defaults = { origin: 'https://analytics.example.com', basePath: '/stats' };

describe('generated public URLs', () => {
  test('uses the team base ahead of the browser and Cloud defaults', () => {
    expect(
      getPublicBaseUrl({
        ...defaults,
        publicUrl: 'https://brand.example.com/stats',
        cloudMode: true,
        cloudUrl: 'https://cloud.example.com',
      }),
    ).toBe('https://brand.example.com/stats');
  });

  test('keeps installation base paths and Cloud defaults when there is no override', () => {
    expect(getPublicBaseUrl(defaults)).toBe('https://analytics.example.com/stats');
    expect(
      getPublicBaseUrl({ ...defaults, cloudMode: true, cloudUrl: 'https://cloud.example.com' }),
    ).toBe('https://cloud.example.com/stats');
  });

  test('uses canonical scripts for an ordinary installation', () => {
    expect(getPublicScriptUrls(defaults)).toEqual({
      trackerUrl: 'https://analytics.example.com/stats/script.js',
      recorderUrl: 'https://analytics.example.com/stats/recorder.js',
    });
  });

  test('Cloud shares retain the app base path while default scripts use the script host root', () => {
    const options = {
      ...defaults,
      cloudMode: true,
      cloudUrl: 'https://cloud.example.com',
      publicUrl: '   ',
    };
    expect(getPublicBaseUrl(options)).toBe('https://cloud.example.com/stats');
    expect(getPublicScriptUrls(options)).toEqual({
      trackerUrl: 'https://cloud.example.com/script.js',
      recorderUrl: 'https://cloud.example.com/recorder.js',
    });
  });

  test('uses the first configured alias consistently', () => {
    expect(
      getPublicScriptUrls({
        ...defaults,
        trackerScriptName: ' metrics.js , https://elsewhere.example.com/script.js',
      }),
    ).toEqual({
      trackerUrl: 'https://analytics.example.com/stats/metrics.js',
      recorderUrl: 'https://analytics.example.com/stats/recorder.js',
    });
  });

  test('aligns the recorder with the directory of the configured public tracker', () => {
    expect(
      getPublicScriptUrls({
        ...defaults,
        trackerScriptName: 'https://cdn.example.com/assets/tracker.js,script.js',
      }),
    ).toEqual({
      trackerUrl: 'https://cdn.example.com/assets/tracker.js',
      recorderUrl: 'https://cdn.example.com/assets/recorder.js',
    });
  });

  test.each(['http-tracker.js', 'https-script.js'])(
    'does not mistake the relative alias %s for an absolute URL',
    trackerScriptName => {
      expect(getPublicScriptUrls({ ...defaults, trackerScriptName })).toEqual({
        trackerUrl: `https://analytics.example.com/stats/${trackerScriptName}`,
        recorderUrl: 'https://analytics.example.com/stats/recorder.js',
      });
    },
  );

  test('validates HTTP(S) scheme case rather than checking a string prefix', () => {
    expect(
      getPublicScriptUrls({
        ...defaults,
        trackerScriptName: 'HTTPS://cdn.example.com/assets/tracker.js',
      }).recorderUrl,
    ).toBe('https://cdn.example.com/assets/recorder.js');
  });

  test('a team override uses a configured relative alias and the standard recorder', () => {
    expect(
      getPublicScriptUrls({
        ...defaults,
        publicUrl: 'https://brand.example.com/stats',
        trackerScriptName: '/custom/metrics.js,script.js',
      }),
    ).toEqual({
      trackerUrl: 'https://brand.example.com/stats/custom/metrics.js',
      recorderUrl: 'https://brand.example.com/stats/recorder.js',
    });
  });

  test('a team alias does not assume an external tracker path is served by Umami', () => {
    expect(
      getPublicScriptUrls({
        ...defaults,
        publicUrl: 'https://brand.example.com/stats',
        trackerScriptName: 'https://cdn.example.com/assets/tracker.js',
      }),
    ).toEqual({
      trackerUrl: 'https://brand.example.com/stats/script.js',
      recorderUrl: 'https://brand.example.com/stats/recorder.js',
    });
  });

  test('retains the existing Cloud recorder default when there is no team override', () => {
    expect(
      getPublicScriptUrls({
        ...defaults,
        cloudMode: true,
        cloudUrl: 'https://cloud.example.com',
        trackerScriptName: 'https://cdn.example.com/script.js',
      }),
    ).toEqual({
      trackerUrl: 'https://cdn.example.com/script.js',
      recorderUrl: 'https://cloud.example.com/recorder.js',
    });
  });
});
