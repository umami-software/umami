import clickhouse from '@/lib/clickhouse';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters, RealtimeActivity, RealtimeData, RealtimeEvent } from '@/lib/types';
import { getRealtimeActivity } from '@/queries/sql/getRealtimeActivity';
import { getPageviewStats } from '@/queries/sql/pageviews/getPageviewStats';
import { getSessionStats } from '@/queries/sql/sessions/getSessionStats';

const FUNCTION_NAME = 'getRealtimeVisitorCount';

async function getRealtimeVisitorCount(websiteId: string, filters: QueryFilters): Promise<number> {
  return runQuery({
    [PRISMA]: async () => {
      const { parseFilters, rawQuery } = prisma;
      const { filterQuery, joinSessionQuery, cohortQuery, excludeBounceQuery, queryParams } =
        parseFilters({
          ...filters,
          websiteId,
        });

      const result = await rawQuery(
        `
        select count(distinct website_event.session_id) as "visitors"
        from website_event
        ${cohortQuery}
        ${excludeBounceQuery}
        ${joinSessionQuery}
        where website_event.website_id = {{websiteId::uuid}}
          and website_event.created_at between {{startDate}} and {{endDate}}
          and website_event.event_type NOT IN (2, 5)
          ${filterQuery}
        `,
        queryParams,
        FUNCTION_NAME,
      );

      return Number(result?.[0]?.visitors ?? 0);
    },
    [CLICKHOUSE]: async () => {
      const { parseFilters, rawQuery } = clickhouse;
      const { filterQuery, cohortQuery, excludeBounceQuery, queryParams } = parseFilters({
        ...filters,
        websiteId,
      });

      const result = await rawQuery(
        `
        select count(distinct session_id) as visitors
        from website_event
        ${cohortQuery}
        ${excludeBounceQuery}
        where website_id = {websiteId:UUID}
          and created_at between {startDate:DateTime64} and {endDate:DateTime64}
          and event_type NOT IN (2, 5)
          ${filterQuery}
        `,
        queryParams,
        FUNCTION_NAME,
      );

      return Number(result?.[0]?.visitors ?? 0);
    },
  });
}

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
  const [activity, pageviews, sessions, visitors] = await Promise.all([
    getRealtimeActivity(websiteId, filters),
    getPageviewStats(websiteId, filters),
    getSessionStats(websiteId, filters),
    getRealtimeVisitorCount(websiteId, filters),
  ]);

  const uniques = new Set();

  const { countries, urls, referrers, events } = activity.reverse().reduce(
    (
      obj: {
        countries: Record<string, number>;
        urls: Record<string, number>;
        referrers: Record<string, number>;
        events: RealtimeEvent[];
      },
      event: RealtimeActivity,
    ) => {
      const { countries, urls, referrers, events } = obj;
      const { sessionId, urlPath, referrerDomain, country, eventName } = event;

      if (!uniques.has(sessionId)) {
        uniques.add(sessionId);
        increment(countries, country);

        events.push({ __type: 'session', ...event });
      }

      increment(urls, urlPath);
      increment(referrers, referrerDomain);

      events.push({ __type: eventName ? 'event' : 'pageview', ...event });

      return obj;
    },
    {
      countries: {},
      urls: {},
      referrers: {},
      events: [],
    },
  );

  return {
    countries,
    urls,
    referrers,
    events: events.reverse(),
    series: {
      views: pageviews,
      visitors: sessions,
    },
    totals: {
      views: pageviews.reduce((sum: number, { y }: { y: number }) => Number(sum) + Number(y), 0),
      visitors,
      events: activity.filter(e => e.eventName).length,
      countries: Object.keys(countries).length,
    },
    timestamp: Date.now(),
  };
}
