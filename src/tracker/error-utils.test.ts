import { describe, expect, test } from 'vitest';
import { scrubErrorTags, scrubErrorText } from './error-utils';

describe('scrubErrorText', () => {
  test.each(['Authorization', 'Proxy-Authorization', 'Cookie', 'Set-Cookie'])(
    'removes the entire %s value but keeps the next stack frame',
    header => {
      const text = `${header}: example value; second=sample\n    at render`;
      expect(scrubErrorText(text)).toBe(`${header}=[redacted]\n    at render`);
    },
  );

  test('preserves other fields and quoted delimiters', () => {
    expect(scrubErrorText('{"access_token":"sample value","status":400}')).toBe(
      '{"access_token": "[redacted]","status":400}',
    );
    expect(scrubErrorText("'clientSecret': 'sample value'")).toBe("'clientSecret': '[redacted]'");
    expect(scrubErrorText('api-key=value, phase=load')).toBe('api-key=[redacted], phase=load');
  });

  test.each([
    ['password:\n  sample-value', 'password=[redacted]'],
    ['api_key\r\n= sample-value, phase=load', 'api_key=[redacted], phase=load'],
    ['"password":\n  "sample value",\n"status": 400', '"password": "[redacted]",\n"status": 400'],
  ])('removes a value on the line after its field: %j', (text, expected) => {
    expect(scrubErrorText(text)).toBe(expected);
  });

  test.each([
    ['secret:\n  token: sample-value', 'secret:\n  token=[redacted]'],
    ['secret:\r\n  "api_key": "sample value"', 'secret:\r\n  "api_key": "[redacted]"'],
  ])('redacts nested fields on both passes: %j', (text, expected) => {
    const scrubbed = scrubErrorText(text);
    expect(scrubbed).toBe(expected);
    expect(scrubErrorText(scrubbed)).toBe(expected);
  });

  test('keeps the next stack frame when a field has no value', () => {
    const text = 'Invalid token:\n    at parse (https://example.org/app.js:3:7)';

    expect(scrubErrorText(text)).toBe(text);
    expect(scrubErrorText('password: at sample')).toBe('password=[redacted] sample');
  });

  test('keeps the location when removing a URL query', () => {
    expect(scrubErrorText('at load (https://example.org/app(v2).js?view=(local):3:7)')).toBe(
      'at load (https://example.org/app(v2).js:3:7)',
    );
  });

  test('preserves surrounding text and bounds the scrubbed result', () => {
    expect(scrubErrorText('contact user@example.org for help')).toBe('contact [email] for help');
    expect(scrubErrorText('token=x', 7)).toHaveLength(7);
    expect(scrubErrorText('Unexpected token in JSON')).toBe('Unexpected token in JSON');
    expect(scrubErrorText('a'.repeat(16000), 16000)).toHaveLength(16000);
  });

  test('uses the same rules for tag values', () => {
    expect(scrubErrorTags({ phase: 'load', detail: 'access_token=sample' })).toEqual({
      phase: 'load',
      detail: 'access_token=[redacted]',
    });
  });
});
