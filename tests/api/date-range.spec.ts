import { expect, test } from './fixtures';
import { assertStatus, createWebsite, deleteWebsite } from './helpers/entities';

const DAY = 86_400_000;
/** Page views at noon UTC on three days in a row. */
const VIEWS = [1, 2, 4];

test.describe('Date ranges', () => {
  let websiteId = '';
  let base = '';
  let first = 0;

  /** Midnight UTC, `days` after the first day with views. */
  const at = (days: number) => first + days * DAY;
  const iso = (days: number) => new Date(at(days)).toISOString();
  const day = (days: number) => iso(days).slice(0, 10);

  test.beforeAll(async ({ admin }) => {
    websiteId = (await createWebsite(admin)).id;
    base = `/api/websites/${websiteId}`;

    // The last day with views is yesterday, so every event is in the past.
    const now = Date.now();
    first = now - (now % DAY) - VIEWS.length * DAY;

    const events = VIEWS.flatMap((views, index) =>
      Array.from({ length: views }, (_, view) => ({
        type: 'event',
        payload: {
          website: websiteId,
          hostname: 'example.test',
          language: 'en-US',
          screen: '1920x1080',
          userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0',
          ip: '10.0.2.1',
          timestamp: (at(index) + DAY / 2) / 1000 + view * 60,
          url: '/',
        },
      })),
    );
    const batch = assertStatus(await admin.post('/api/batch', events), 200, 'ingest views');
    expect(batch.body.errors).toBe(0);
  });

  test.afterAll(async ({ admin }) => {
    await deleteWebsite(admin, websiteId);
  });

  const cases: [name: string, params: () => Record<string, string | number>, views: number][] = [
    ['startAt/endAt', () => ({ startAt: at(1), endAt: at(2) }), 2],
    ['date-times', () => ({ startDate: iso(1), endDate: iso(2) }), 2],
    ['dates', () => ({ startDate: day(1), endDate: day(3) }), 6],
    ['date-times over all three days', () => ({ startDate: iso(0), endDate: iso(3) }), 7],
    ['date-times before the first view', () => ({ startDate: iso(-2), endDate: iso(0) }), 0],
  ];

  for (const [name, params, views] of cases) {
    test(`stats, pageviews and metrics count the views in a range of ${name}`, async ({
      admin,
    }) => {
      const stats = await admin.get(`${base}/stats`, { params: params() });
      const pageviews = await admin.get(`${base}/pageviews`, { params: params() });
      const metrics = await admin.get(`${base}/metrics`, {
        params: { ...params(), type: 'path' },
      });

      expect([stats.status, pageviews.status, metrics.status]).toEqual([200, 200, 200]);
      expect(Number(stats.body.pageviews)).toBe(views);
      expect(pageviews.body.pageviews.reduce((sum: number, { y }: any) => sum + Number(y), 0)).toBe(
        views,
      );
      expect(metrics.body.map(({ x }: any) => x)).toEqual(views ? ['/'] : []);
    });
  }

  test('an incomplete or invalid startDate/endDate range is a bad request', async ({ admin }) => {
    for (const params of [
      { startDate: iso(0) },
      { startDate: 'yesterday', endDate: iso(3) },
      { startAt: at(0), endDate: iso(3) },
    ]) {
      expect((await admin.get(`${base}/stats`, { params })).status).toBe(400);
    }
  });
});
