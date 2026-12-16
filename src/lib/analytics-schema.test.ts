import { describe, expect, test } from 'vitest';
import {
  breakdownQuerySchema,
  funnelDefinitionSchema,
  funnelQuerySchema,
  journeyQuerySchema,
  retentionQuerySchema,
  savedFunnelParametersSchema,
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
  test('preserves campaign and explicit event fields on saved and ad hoc funnels', () => {
    const steps = [
      {
        type: 'path',
        value: '/RSVP',
        filters: [{ property: 'utmCampaign', operator: 'eq', value: 'invite' }],
      },
      {
        type: 'event',
        value: 'rsvp_success',
        filters: [{ source: 'field', property: 'country', operator: 'eq', value: 'US' }],
      },
    ];
    const saved = funnelDefinitionSchema.safeParse({
      name: 'RSVP',
      parameters: { window: 60, steps },
    });
    const query = funnelQuerySchema.safeParse({
      ...range,
      window: '60',
      steps: JSON.stringify(steps),
    });

    expect(saved.data?.parameters.steps).toEqual(steps);
    expect(query.data?.steps).toEqual(steps);
  });

  test.each(['utm_campaign', 'plan', 'constructor', 'utmCampaign1'])(
    'rejects unsupported field %s instead of ignoring it',
    property => {
      const filters = [{ property, operator: 'eq', value: 'invite' }];
      const steps = [
        { type: 'path', value: '/RSVP', filters },
        { type: 'event', value: 'rsvp_success', filters: [{ ...filters[0], source: 'field' }] },
      ];
      const query = funnelQuerySchema.safeParse({
        ...range,
        window: '60',
        steps: JSON.stringify(steps),
      });
      expect(query.error?.issues.map(issue => issue.path)).toEqual([
        ['steps', 0, 'filters', 0, 'property'],
        ['steps', 1, 'filters', 0, 'property'],
      ]);
      expect(
        funnelDefinitionSchema.safeParse({ name: 'RSVP', parameters: { window: 60, steps } })
          .success,
      ).toBe(false);
    },
  );

  // Those filters never had any effect, so dropping them keeps the funnel's numbers as they were.
  test('reads saved funnels that hold event properties on a path step', () => {
    const campaign = { property: 'utmCampaign', operator: 'eq', value: 'invite' };
    const plan = { property: 'plan', operator: 'eq', value: 'pro' };
    const parameters = {
      window: 60,
      steps: [
        { type: 'path', value: '/RSVP', filters: [plan, campaign] },
        { type: 'event', value: 'rsvp_success', filters: [plan] },
      ],
    };

    expect(savedFunnelParametersSchema.parse(parameters).steps.map(step => step.filters)).toEqual([
      [campaign],
      [plan],
    ]);
    expect(funnelDefinitionSchema.safeParse({ name: 'RSVP', parameters }).success).toBe(false);
  });

  test.each([null, {}, { window: 60, steps: [null, {}] }])(
    'fails to parse malformed saved funnel parameters %j without throwing',
    parameters => {
      expect(savedFunnelParametersSchema.safeParse(parameters).success).toBe(false);
    },
  );

  test('accepts empty path filters from the editor and preserves event data filters', () => {
    const steps = [
      { type: 'path', value: '/RSVP', filters: [] },
      {
        type: 'event',
        value: 'rsvp_success',
        filters: [{ property: 'answer', operator: 'eq', value: 'yes' }],
      },
    ];
    expect(
      funnelDefinitionSchema.parse({ name: 'RSVP', parameters: { window: 60, steps } }).parameters
        .steps,
    ).toEqual(steps);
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
