import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { parseRequest, setWebsiteDate } from '@/lib/request';
import { canViewBatchWebsites } from '@/permissions/website';
import { getWebsiteListCharts } from '@/queries/sql';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
  resolvePeriodDateRange: (query: any) => query,
  setWebsiteDate: vi.fn(),
}));

vi.mock('@/permissions/website', () => ({
  canViewBatchWebsites: vi.fn(),
}));

vi.mock('@/queries/sql', () => ({
  getWebsiteListCharts: vi.fn(),
}));

const parseRequestMock = vi.mocked(parseRequest);
const setWebsiteDateMock = vi.mocked(setWebsiteDate);
const canViewBatchWebsitesMock = vi.mocked(canViewBatchWebsites);
const getWebsiteListChartsMock = vi.mocked(getWebsiteListCharts);

const websiteId = '00000000-0000-0000-0000-000000000001';

beforeEach(() => {
  vi.useFakeTimers();
  parseRequestMock.mockReset();
  canViewBatchWebsitesMock.mockReset();
  getWebsiteListChartsMock.mockReset();
  setWebsiteDateMock.mockReset();
  setWebsiteDateMock.mockImplementation(async (_websiteId, data) => data);
  canViewBatchWebsitesMock.mockResolvedValue([websiteId]);
  getWebsiteListChartsMock.mockResolvedValue({});
});

afterEach(() => {
  vi.useRealTimers();
});

// The default range ends at the end of today; the hours still to come would
// otherwise be drawn as an empty bucket at the end of the sparkline
test('GET ends the default range now, not at the end of today', async () => {
  const now = new Date('2026-10-23T07:46:00Z');
  vi.setSystemTime(now);
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user' } },
    query: { ids: [websiteId], timezone: 'Europe/Berlin' },
    error: undefined,
  } as any);

  await GET(new Request('http://localhost/api/websites/charts'));

  const [, { startDate, endDate }] = getWebsiteListChartsMock.mock.calls[0];

  expect(startDate).toEqual(new Date('2026-10-15T22:00:00Z'));
  expect(endDate).toEqual(now);
});

test('GET keeps an explicit range that ends in the past', async () => {
  vi.setSystemTime(new Date('2026-10-23T07:46:00Z'));
  const startAt = Date.parse('2026-10-01T00:00:00Z');
  const endAt = Date.parse('2026-10-07T23:59:59Z');
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user' } },
    query: { ids: [websiteId], timezone: 'UTC', startAt, endAt },
    error: undefined,
  } as any);

  await GET(new Request('http://localhost/api/websites/charts'));

  const [, { endDate }] = getWebsiteListChartsMock.mock.calls[0];

  expect(endDate).toEqual(new Date(endAt));
});

// ClickHouse keeps events after a reset and hides them with the website's resetAt, so the list
// must start each website's range at its reset like the website's own dashboard does
test('GET starts a reset website at its reset date and keeps the shared buckets', async () => {
  vi.setSystemTime(new Date('2026-10-23T15:30:00Z'));
  const resetWebsiteId = '00000000-0000-0000-0000-000000000002';
  const otherWebsiteId = '00000000-0000-0000-0000-000000000003';
  const resetAt = new Date('2026-10-23T14:23:00Z');
  const startAt = Date.parse('2026-10-16T00:00:00Z');
  const endAt = Date.parse('2026-10-23T15:30:00Z');

  canViewBatchWebsitesMock.mockResolvedValue([websiteId, resetWebsiteId, otherWebsiteId]);
  setWebsiteDateMock.mockImplementation(async (id, data) =>
    id === resetWebsiteId ? { ...data, startDate: resetAt, skipHourlyRollup: true } : data,
  );
  getWebsiteListChartsMock.mockImplementation(async ids =>
    Object.fromEntries(ids.map(id => [id, { values: [], total: id === resetWebsiteId ? 1 : 5 }])),
  );
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user' } },
    query: { ids: [websiteId, resetWebsiteId, otherWebsiteId], timezone: 'UTC', startAt, endAt },
    error: undefined,
  } as any);

  const response = await GET(new Request('http://localhost/api/websites/charts'));
  const { data } = await response.json();

  expect(getWebsiteListChartsMock).toHaveBeenCalledTimes(2);
  expect(getWebsiteListChartsMock).toHaveBeenCalledWith([websiteId, otherWebsiteId], {
    startDate: new Date(startAt),
    endDate: new Date(endAt),
    timezone: 'UTC',
    bucketStartDate: new Date(startAt),
    skipHourlyRollup: undefined,
  });
  expect(getWebsiteListChartsMock).toHaveBeenCalledWith([resetWebsiteId], {
    startDate: resetAt,
    endDate: new Date(endAt),
    timezone: 'UTC',
    bucketStartDate: new Date(startAt),
    skipHourlyRollup: true,
  });
  expect(Object.keys(data).sort()).toEqual([websiteId, resetWebsiteId, otherWebsiteId].sort());
  expect(data[resetWebsiteId].total).toBe(1);
});
