import { describe, expect, test } from 'vitest';
import {
  breakdownQuerySchema,
  funnelDefinitionSchema,
  funnelQuerySchema,
  journeyQuerySchema,
  retentionQuerySchema,
} from './analytics-schema';

const range = { startAt: '1000', endAt: '2000' };

describe('analytics GET schemas', () => {
  test('decodes structured fields without losing escaped characters', () => {
    expect(
      breakdownQuerySchema.parse({ ...range, fields: JSON.stringify(['path', 'utmSource']) })
        .fields,
    ).toEqual(['path', 'utmSource']);
  });
  test.each(['{', '["not-a-field"]', '{}'])('rejects invalid fields: %s', fields => {
    expect(breakdownQuerySchema.safeParse({ ...range, fields }).success).toBe(false);
  });
  test('requires a finite, ordered timestamp range', () => {
    for (const input of [
      {},
      { startAt: 1000 },
      { startAt: 2000, endAt: 1000 },
      { startAt: 'NaN', endAt: 2000 },
      { startAt: 0, endAt: 1e20 },
    ]) {
      expect(retentionQuerySchema.safeParse(input).success).toBe(false);
    }
    expect(retentionQuerySchema.parse(range)).toMatchObject({ startAt: 1000, endAt: 2000 });
  });
  test('validates feature parameters', () => {
    expect(journeyQuerySchema.safeParse({ ...range, steps: 8 }).success).toBe(false);
    expect(journeyQuerySchema.parse({ ...range, steps: '3', eventType: '2' })).toMatchObject({
      steps: 3,
      eventType: 2,
    });
  });
  // Query values are strings, and a plain boolean coercion would read 'false' as true.
  test('reads funnel strict order from the query string', () => {
    const funnel = {
      ...range,
      window: '60',
      steps: JSON.stringify([
        { type: 'path', value: '/' },
        { type: 'path', value: '/pricing' },
      ]),
    };

    expect(funnelQuerySchema.parse({ ...funnel, strict: 'true' }).strict).toBe(true);
    expect(funnelQuerySchema.parse({ ...funnel, strict: 'false' }).strict).toBe(false);
    expect(funnelQuerySchema.parse(funnel).strict).toBeUndefined();
  });
  // A path step has no event data, so accepting a filter for it stores configuration that does nothing.
  test('rejects funnel step filters on a path step', () => {
    const definition = {
      name: 'Funnel',
      parameters: {
        startDate: '2024-01-01',
        endDate: '2024-01-31',
        window: 60,
        steps: [
          {
            type: 'path',
            value: '/',
            filters: [{ property: 'utmCampaign', operator: 'eq', value: 'campaign' }],
          },
          { type: 'event', value: 'purchase' },
        ],
      },
    };

    expect(funnelDefinitionSchema.safeParse(definition).success).toBe(false);
    expect(
      funnelDefinitionSchema.safeParse({
        ...definition,
        parameters: {
          ...definition.parameters,
          steps: [
            { type: 'path', value: '/' },
            { type: 'event', value: 'purchase' },
          ],
        },
      }).success,
    ).toBe(true);
  });
});
