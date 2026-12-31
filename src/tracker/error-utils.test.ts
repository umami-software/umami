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
