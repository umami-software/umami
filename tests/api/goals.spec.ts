import { expect, test } from './fixtures';
import { assertStatus, createWebsite, deleteWebsite } from './helpers/entities';

/**
 * Ten visitors land on `/` and then view `/pricing`; some go on to send `signup`. Only the landing
 * page carries the visitor's source, as in real traffic.
 *
 *   newsletter  4 visitors, 3 sign up
 *   google      6 visitors, 1 signs up
 *
 * The first visitor signs up for the `pro` plan, the other three for `free`.
 */
const VISITORS = [
  ...[true, true, true, false].map(signup => ({ newsletter: true, signup })),
  ...[true, false, false, false, false, false].map(signup => ({ newsletter: false, signup })),
];
const GOAL = { type: 'event', value: 'signup' };
const DAY = 86_400;

test.describe('Goal filters', () => {
  let websiteId = '';
  let goalId = '';
  const saved = { segment: '', cohort: '' };
  let base = '';
  let range: { startAt: number; endAt: number };

  test.beforeAll(async ({ admin }) => {
    websiteId = (await createWebsite(admin)).id;
    base = `/api/websites/${websiteId}`;

    // Noon yesterday, so every event is in the past and on one UTC day.
    const now = Math.floor(Date.now() / 1000);
    const start = now - (now % DAY) - DAY / 2;
    range = { startAt: (start - 3600) * 1000, endAt: (start + 3600) * 1000 };

    const events = VISITORS.flatMap(({ newsletter, signup }, index) => {
      const event = (step: number, url: string, extra: Record<string, unknown> = {}) => ({
        type: 'event',
        payload: {
          website: websiteId,
          hostname: 'example.test',
          language: 'en-US',
          screen: '1920x1080',
          userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0',
          ip: `10.0.1.${index + 1}`,
          timestamp: start + step * 60,
          url,
          ...extra,
        },
      });

      return [
        newsletter
          ? event(0, '/?utm_source=newsletter')
          : event(0, '/', { referrer: 'https://www.google.com/' }),
        event(1, '/pricing'),
        ...(signup
          ? [event(2, '/pricing', { name: 'signup', data: { plan: index ? 'free' : 'pro' } })]
          : []),
      ];
    });
    const batch = assertStatus(await admin.post('/api/batch', events), 200, 'ingest visitors');
    expect(batch.body.errors).toBe(0);

    const goal = await admin.post(`${base}/goals`, { name: 'Sign up', parameters: GOAL });
    goalId = assertStatus(goal, 200, 'create goal').body.id;

    for (const [type, parameters] of [
      ['segment', { filters: [{ name: 'utmSource', operator: 'neq', value: 'newsletter' }] }],
      ['cohort', { filters: [], dateRange: '7day', action: GOAL }],
    ] as const) {
      const response = await admin.post(`${base}/segments`, { type, name: type, parameters });
      saved[type] = assertStatus(response, 200, `create ${type}`).body.id;
    }
  });

  test.afterAll(async ({ admin }) => {
    await deleteWebsite(admin, websiteId);
  });

  const cases: [
    name: string,
    filters: Record<string, string> | (() => Record<string, string>),
    num: number,
    total: number,
  ][] = [
    ['no filter', {}, 4, 10],
    ['a browser every visitor has', { browser: 'eq.firefox' }, 4, 10],
    ['a UTM source', { utmSource: 'eq.newsletter' }, 3, 4],
    ['not a UTM source', { utmSource: 'neq.newsletter' }, 1, 6],
    ['not containing a UTM source', { utmSource: 'dnc.news' }, 1, 6],
    ['not matching a UTM source', { utmSource: 'nre.^news' }, 1, 6],
    ['a referrer', { referrer: 'eq.google.com' }, 1, 6],
    ['not a referrer', { referrer: 'neq.google.com' }, 3, 4],
    ['a page seen on the way', { path: 'eq./pricing' }, 4, 10],
    ['a page everyone saw, negated', { path: 'neq./pricing' }, 0, 0],
    ['the goal event', { event: 'eq.signup' }, 4, 4],
    ['not the goal event', { event: 'neq.signup' }, 0, 6],
    ['an event property', { epf0: '1.eq.plan.pro' }, 1, 1],
    ['not an event property', { epf0: '1.neq.plan.pro' }, 3, 3],
    ['a segment without a UTM source', () => ({ segment: saved.segment }), 1, 6],
    ['a cohort who signed up', () => ({ cohort: saved.cohort }), 4, 4],
    [
      'a cohort and a UTM source',
      () => ({ cohort: saved.cohort, utmSource: 'eq.newsletter' }),
      3,
      3,
    ],
    ['all: source and landing page', { utmSource: 'eq.newsletter', path: 'eq./' }, 3, 4],
    [
      'any: source or event',
      { utmSource: 'eq.newsletter', event: 'eq.signup', match: 'any' },
      4,
      5,
    ],
    [
      'any: not source or event',
      { utmSource: 'neq.newsletter', event: 'eq.signup', match: 'any' },
      4,
      9,
    ],
  ];

  for (const [name, filters, num, total] of cases) {
    test(`every goal view counts ${num} of ${total} for ${name}`, async ({ admin }) => {
      const params = {
        ...range,
        unit: 'day',
        timezone: 'UTC',
        ...(typeof filters === 'function' ? filters() : filters),
      };
      const get = async (path: string, extra: Record<string, string> = {}) =>
        assertStatus(
          await admin.get(`${base}${path}`, { params: { ...params, ...extra } }),
          200,
          path,
        ).body;
      const sum = (rows: any[], key: string) => rows.reduce((n, row) => n + Number(row[key]), 0);

      const stats = await get('/goals/stats', GOAL);
      const chart = await get(`/goals/${goalId}/chart`);
      const summary = await get(`/goals/${goalId}/summary`);
      const breakdown = await get(`/goals/${goalId}/breakdown`, { field: 'browser' });
      const list = await get('/goals/overview');

      expect([Number(stats.num), Number(stats.total)]).toEqual([num, total]);
      expect([sum(chart, 'converted'), sum(chart, 'entered')]).toEqual([num, total]);
      expect([sum(breakdown, 'converted'), sum(breakdown, 'visitors')]).toEqual([num, total]);
      // Everyone who signs up does so once, two minutes after landing.
      expect(summary).toEqual({ completions: num, median: num ? 120 : null });
      expect(list.data).toMatchObject([{ id: goalId, stats: { num, total } }]);
    });
  }
});
