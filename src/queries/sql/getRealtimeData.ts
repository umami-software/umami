import type { QueryFilters, RealtimeActivity, RealtimeData, RealtimeEvent } from '@/lib/types';
import { getWebsiteEventStats } from '@/queries/sql/events/getWebsiteEventStats';
import { getRealtimeActivity } from '@/queries/sql/getRealtimeActivity';
import { getPageviewStats } from '@/queries/sql/pageviews/getPageviewStats';
import { getSessionMetrics } from '@/queries/sql/sessions/getSessionMetrics';
import { getSessionStats } from '@/queries/sql/sessions/getSessionStats';

function increment(data: object, key: string) {
  if (key) {
    if (!data[key]) {
      data[key] = 1;
    } else {
      data[key] += 1;
    }
  }
}

export async function getRealtimeData(
  websiteId: string,
  filters: QueryFilters,
): Promise<RealtimeData> {
  // Half an hour is finer than the ClickHouse hourly rollup.
  const rawFilters = { ...filters, skipHourlyRollup: true };

  const [activity, pageviews, sessions, eventStats, countryMetrics] = await Promise.all([
    getRealtimeActivity(websiteId, filters),
    getPageviewStats(websiteId, filters),
    getSessionStats(websiteId, filters, true),
    getWebsiteEventStats(websiteId, rawFilters),
    getSessionMetrics(websiteId, { type: 'country' }, rawFilters),
  ]);

  // The distinct total has no time bucket (null in Postgres, empty string in ClickHouse).
  const total = sessions.find(({ x }) => !x);
  const uniques = new Set();

  const { urls, referrers, events } = activity.reverse().reduce(
    (
      obj: {
        urls: Record<string, number>;
        referrers: Record<string, number>;
        events: RealtimeEvent[];
      },
      event: RealtimeActivity,
    ) => {
      const { urls, referrers, events } = obj;
      const { sessionId, urlPath, referrerDomain, eventName } = event;

      if (!uniques.has(sessionId)) {
        uniques.add(sessionId);

        events.push({ __type: 'session', ...event });
      }

      increment(urls, urlPath);
      increment(referrers, referrerDomain);

      events.push({ __type: eventName ? 'event' : 'pageview', ...event });

      return obj;
    },
    {
      urls: {},
      referrers: {},
      events: [],
    },
  );

  return {
    countries: Object.fromEntries(countryMetrics.map(({ x, y }) => [x, Number(y)])),
    urls,
    referrers,
    events: events.reverse(),
    series: {
      views: pageviews,
      visitors: sessions.filter(({ x }) => x),
    },
    totals: {
      views: pageviews.reduce((sum: number, { y }: { y: number }) => Number(sum) + Number(y), 0),
      visitors: Number(total?.y ?? 0),
      events: Number(eventStats.events),
      countries: countryMetrics.length,
    },
    timestamp: Date.now(),
  };
}
