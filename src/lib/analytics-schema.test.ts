import { describe, expect, test } from 'vitest';
import {
  breakdownQuerySchema,
  funnelDefinitionSchema,
  funnelParametersSchema,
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
});

describe('funnel step filters', () => {
  const filter = { property: 'utmCampaign', operator: 'eq', value: 'spring' };
  const definition = (steps: unknown[]) => ({
    name: 'Signup',
    parameters: { window: 60, steps },
  });

  // getFunnel applies step filters to event data only, so a filter on a path step would be ignored.
  test('rejects filters on a path step', () => {
    const result = funnelDefinitionSchema.safeParse(
      definition([
        { type: 'path', value: '/rsvp', filters: [filter] },
        { type: 'event', value: 'signup' },
      ]),
    );

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(['parameters', 'steps', 0, 'filters']);
  });

  test('accepts filters on event steps and empty filters on path steps', () => {
    expect(
      funnelDefinitionSchema.safeParse(
        definition([
          { type: 'path', value: '/rsvp', filters: [] },
          { type: 'event', value: 'signup', filters: [filter] },
        ]),
      ).success,
    ).toBe(true);
  });

  test('still reads saved funnels that have filters on a path step', () => {
    expect(
      funnelParametersSchema.safeParse({
        window: 60,
        steps: [
          { type: 'path', value: '/rsvp', filters: [filter] },
          { type: 'event', value: 'signup' },
        ],
      }).success,
    ).toBe(true);
  });
});
