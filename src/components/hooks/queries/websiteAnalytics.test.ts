import { keepPreviousData } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { MAX_PAGING_RESULTS } from '@/lib/constants';
import { touch } from '../useModified';
import { useEventStatsQuery } from './useEventStatsQuery';
import { useGoalsOverviewQuery } from './useGoalQuery';
import { useJourneyQuery } from './useJourneyQuery';
import { usePropertyDateSeriesQuery } from './usePropertyDateSeriesQuery';
import { usePropertyFieldsQuery } from './usePropertyFieldsQuery';
import { usePropertySeriesQuery } from './usePropertySeriesQuery';
import { usePropertyValuesQuery } from './usePropertyValuesQuery';
import { useReplaysQuery } from './useReplaysQuery';
import { useRevenueSessionsQuery } from './useRevenueSessionsQuery';
import { useSessionReplaysQuery } from './useSessionReplaysQuery';
import { useWebsiteEventsQuery } from './useWebsiteEventsQuery';
import { useWebsiteMetricsQuery } from './useWebsiteMetricsQuery';
import { useWebsiteSessionsQuery } from './useWebsiteSessionsQuery';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  query: vi.fn((options: any) => options),
  share: vi.fn(),
}));
const range = { startAt: 100, endAt: 200 };
const series = { ...range, timezone: 'UTC', unit: 'day' };
const paging = { page: '2', search: 'abc', orderBy: 'name', sortDescending: 'true' };
const filters = { eventType: '2', browser1: 'eq.Chrome', spf0: '1.eq.plan.pro' };

vi.mock('../useApi', () => ({ useApi: () => ({ get: mocks.get, useQuery: mocks.query }) }));
vi.mock('../useDateParameters', () => ({ useDateParameters: () => series }));
vi.mock('../useTimezone', () => ({ useTimezone: () => ({}) }));
vi.mock('../context/useShare', () => ({ useShare: mocks.share }));
vi.mock('../useNavigation', () => ({
  useNavigation: () => ({
    pathname: '/websites/w/events',
    query: { ...filters, ...paging, pageSize: '20' },
  }),
}));

function checkRequest(path: string, params: object) {
  const options = mocks.query.mock.lastCall[0];
  options.queryFn();
  expect(mocks.get.mock.lastCall).toStrictEqual([`/websites/w/${path}`, params]);
  expect(options.queryKey).toEqual([
    `websites:${path}`,
    { websiteId: 'w', ...params, modified: options.queryKey[1].modified },
  ]);
  return options;
}

test('events cache the actual event type, page, sort and limit', () => {
  renderHook(() => useWebsiteEventsQuery('w', { view: 'views' }));
  checkRequest('events', {
    ...series,
    ...filters,
    ...paging,
    pageSize: '20',
    eventType: 1,
    maxResults: MAX_PAGING_RESULTS,
  });
});

test('the All tab clears the URL event type, while journeys inherit it', () => {
  const { eventType, ...otherFilters } = filters;
  renderHook(() => useWebsiteEventsQuery('w', { view: 'all' }));
  checkRequest('events', {
    ...series,
    ...otherFilters,
    ...paging,
    pageSize: '20',
    maxResults: MAX_PAGING_RESULTS,
  });

  renderHook(() => useJourneyQuery({ websiteId: 'w', eventType: undefined }));
  checkRequest('journeys', { ...series, ...otherFilters, eventType, search: 'abc' });
});

test('session overrides win over URL parameters in the request and cache', () => {
  renderHook(() => useWebsiteSessionsQuery('w', { page: 1, search: 'override' }));
  checkRequest('sessions', {
    ...series,
    ...filters,
    ...paging,
    pageSize: '20',
    page: 1,
    search: 'override',
    maxResults: MAX_PAGING_RESULTS,
  });
});

test('overview requests honor share restrictions and leave page size to the endpoint', () => {
  mocks.share.mockReturnValueOnce({ parameters: { allowFilter: false } });
  renderHook(() => useGoalsOverviewQuery({ websiteId: 'w' }));
  checkRequest('goals/overview', { ...series, ...paging });
});

test('session replays use only dates and their own page in the request and cache', () => {
  renderHook(() => useSessionReplaysQuery('w', 's'));
  checkRequest('sessions/s/replays', { ...series, page: 1 });

  renderHook(() => useSessionReplaysQuery('w', 's', 3));
  checkRequest('sessions/s/replays', { ...series, page: 3 });
});

test('metrics accept previous-period timestamps and an explicit local search reset', () => {
  renderHook(() =>
    useWebsiteMetricsQuery('w', { type: 'country', search: undefined, startAt: 0, endAt: 99 }),
  );
  const options = checkRequest('metrics', {
    ...filters,
    timezone: 'UTC',
    type: 'country',
    page: '2',
    pageSize: '20',
    startAt: 0,
    endAt: 99,
  });
  expect(options.placeholderData).toBe(keepPreviousData);
});

test('event stats select the response data and omit time buckets and paging', () => {
  renderHook(() => useEventStatsQuery({ websiteId: 'w' }, { enabled: false }));
  const options = checkRequest('events/stats', {
    ...filters,
    ...range,
    timezone: 'UTC',
    search: 'abc',
  });
  expect(options.enabled).toBe(false);
  expect(options.select({ data: { events: 4 } })).toEqual({ events: 4 });
});

test('page view properties override the URL event type in requests and cache keys', () => {
  const params = { ...series, ...filters, search: 'abc', eventType: 1 };

  renderHook(() => usePropertyFieldsQuery('pageview', 'w'));
  checkRequest('event-data/fields', params);

  renderHook(() => usePropertyValuesQuery('pageview', 'w', 'page_topic'));
  checkRequest('event-data/values', { ...params, propertyName: 'page_topic' });
});

test('session date properties ignore the event name and omit the unit', () => {
  renderHook(() => usePropertyDateSeriesQuery('session', 'w', 'date', [], 'ignored'));
  checkRequest('session-data/date-series', {
    ...range,
    timezone: 'UTC',
    ...filters,
    search: 'abc',
    propertyName: 'date',
  });
});

test('explicit enablement cannot bypass missing event names or website IDs', () => {
  renderHook(() => usePropertySeriesQuery('event', 'w', 'plan', [], undefined, { enabled: true }));
  expect(mocks.query.mock.lastCall[0].enabled).toBe(false);
  renderHook(() => useWebsiteEventsQuery('', {}, { enabled: true }));
  expect(mocks.query.mock.lastCall[0].enabled).toBe(false);
});

test.each([
  ['sessions', () => useWebsiteSessionsQuery('w')],
  ['replays', () => useReplaysQuery('w')],
  ['revenue-sessions', () => useRevenueSessionsQuery('w', 'USD')],
  ['websites:goals', () => useGoalsOverviewQuery({ websiteId: 'w' })],
] as const)(
  'touching %s refreshes the matching list without changing request criteria',
  (key, useList) => {
    renderHook(() => {
      useList();
    });
    const [path, params] = mocks.query.mock.lastCall[0].queryKey;
    act(() => touch(key));
    expect(mocks.query.mock.lastCall[0].queryKey).toEqual([
      path,
      { ...params, modified: expect.any(Number) },
    ]);
    expect(mocks.query.mock.lastCall[0].queryKey[1].modified).not.toBe(params.modified);
  },
);
