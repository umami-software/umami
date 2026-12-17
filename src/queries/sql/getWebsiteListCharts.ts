import { addDays, format, parseISO } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';

const FUNCTION_NAME = 'getWebsiteListCharts';
const DEFAULT_TIMEZONE = 'UTC';
const BUCKET_HOURS = 12;

interface WebsiteListChartPoint {
  websiteId: string;
  x: string | null;
  y: number;
}

export interface WebsiteListChartData {
  values: number[];
  total: number;
}

export async function getWebsiteListCharts(
  websiteIds: string[],
  {
    startDate,
    endDate,
    timezone = DEFAULT_TIMEZONE,
    eventType,
    bucketStartDate = startDate,
    skipHourlyRollup,
  }: {
    startDate: Date;
    endDate: Date;
    timezone?: string;
    eventType?: number;
    // First bucket of the sparkline when the query starts later (e.g. at a website reset), so
    // every row in the list keeps the same number of buckets
    bucketStartDate?: Date;
    skipHourlyRollup?: boolean;
  },
): Promise<Record<string, WebsiteListChartData>> {
  if (!websiteIds.length) {
    return {};
  }

  return runQuery({
    [PRISMA]: async () => {
      const points = await relationalQuery(websiteIds, startDate, endDate, timezone, eventType);

      return formatResults({
        points,
        websiteIds,
        startDate: bucketStartDate,
        endDate,
        timezone,
      });
    },
    [CLICKHOUSE]: async () => {
      const points = await clickhouseQuery(
        websiteIds,
        startDate,
        endDate,
        timezone,
        eventType,
        skipHourlyRollup,
      );

      return formatResults({
        points,
        websiteIds,
        startDate: bucketStartDate,
        endDate,
        timezone,
      });
    },
  });
}

async function relationalQuery(
  websiteIds: string[],
  startDate: Date,
  endDate: Date,
  timezone: string,
  eventType?: number,
): Promise<WebsiteListChartPoint[]> {
  const { rawQuery } = prisma;
  const eventTypeQuery =
    eventType != null
      ? `and website_event.event_type = ${eventType}`
      : `and website_event.event_type NOT IN (${EVENT_TYPE.customEvent}, ${EVENT_TYPE.performance})`;
  const bucketSql =
    timezone.toLowerCase() === 'utc'
      ? `
        to_char(
          date_trunc('day', website_event.created_at)
          + floor(extract(hour from website_event.created_at) / ${BUCKET_HOURS}) * interval '${BUCKET_HOURS} hour',
          'YYYY-MM-DD HH24:00:00'
        )
      `
      : `
        to_char(
          date_trunc('day', website_event.created_at at time zone '${timezone}')
          + floor(extract(hour from website_event.created_at at time zone '${timezone}') / ${BUCKET_HOURS}) * interval '${BUCKET_HOURS} hour',
          'YYYY-MM-DD HH24:00:00'
        )
      `;

  return rawQuery(
    `
    select
      "websiteId",
      x,
      count(distinct session_id) as y
    from (
      select
        website_event.website_id as "websiteId",
        ${bucketSql} as x,
        website_event.session_id
      from website_event
      where website_event.website_id = any({{websiteIds}}::uuid[])
        ${eventTypeQuery}
        and website_event.created_at between {{startDate}} and {{endDate}}
    ) as events
    group by grouping sets (("websiteId", x), ("websiteId"))
    order by 1, 2
    `,
    { websiteIds, startDate, endDate },
    FUNCTION_NAME,
  );
}

async function clickhouseQuery(
  websiteIds: string[],
  startDate: Date,
  endDate: Date,
  timezone: string,
  eventType?: number,
  skipHourlyRollup?: boolean,
): Promise<WebsiteListChartPoint[]> {
  const { rawQuery } = clickhouse;
  // The hourly rollup stamps rows at the start of the hour, so a range starting mid-hour at a
  // website reset would miss that hour's events. Read raw events in that case.
  const table = skipHourlyRollup ? 'website_event' : 'website_event_stats_hourly as website_event';
  const eventTypeQuery =
    eventType != null
      ? `and event_type = ${eventType}`
      : `and event_type NOT IN (${EVENT_TYPE.customEvent}, ${EVENT_TYPE.performance})`;
  const localTime = `toTimeZone(website_event.created_at, '${timezone}')`;
  // Build the label from the local date and hour rather than adding hours to midnight, which
  // lands on 11:00 or 13:00 on a DST change day
  const bucketSql = `
    concat(
      formatDateTime(${localTime}, '%Y-%m-%d '),
      leftPad(toString(intDiv(toHour(${localTime}), ${BUCKET_HOURS}) * ${BUCKET_HOURS}), 2, '0'),
      ':00:00'
    )
  `;

  return rawQuery(
    `
    select
      website_id as websiteId,
      ${bucketSql} as x,
      uniq(session_id) as y
    from ${table}
    where website_id in {websiteIds:Array(UUID)}
      ${eventTypeQuery}
      and created_at between {startDate:DateTime64} and {endDate:DateTime64}
    group by grouping sets ((website_id, x), (website_id))
    order by websiteId, x
    `,
    { websiteIds, startDate, endDate },
    FUNCTION_NAME,
  );
}

function formatResults(
  {
    points,
    websiteIds,
    startDate,
    endDate,
    timezone,
  }: {
    points: WebsiteListChartPoint[];
    websiteIds: string[];
    startDate: Date;
    endDate: Date;
    timezone: string;
  },
) {
  const buckets = getBucketKeys(startDate, endDate, timezone);

  const bucketIndex = new Map(buckets.map((bucket, index) => [bucket, index]));
  const charts = websiteIds.reduce<Record<string, WebsiteListChartData>>((result, websiteId) => {
    result[websiteId] = {
      values: Array.from({ length: buckets.length }, () => 0),
      total: 0,
    };
    return result;
  }, {});

  points.forEach(({ websiteId, x, y }) => {
    if (!charts[websiteId]) {
      return;
    }

    // Subtotal rows from GROUPING SETS (null x on Postgres, '' on ClickHouse)
    // carry the window-wide distinct total per website
    if (!x) {
      charts[websiteId].total = Number(y);
      return;
    }

    const index = bucketIndex.get(String(x).slice(0, 19));

    if (index !== undefined) {
      charts[websiteId].values[index] = Number(y);
    }
  });

  return charts;
}

// Walk local calendar days instead of adding absolute hours, so the keys stay on the same
// wall-clock boundaries as the SQL buckets when a DST change falls inside the range
function getBucketKeys(startDate: Date, endDate: Date, timezone: string) {
  const startBucket = getBucketKey(startDate, timezone);
  const endBucket = getBucketKey(endDate, timezone);
  const endDay = endBucket.slice(0, 10);
  const buckets: string[] = [];

  for (
    let day = parseISO(startBucket.slice(0, 10));
    format(day, 'yyyy-MM-dd') <= endDay;
    day = addDays(day, 1)
  ) {
    for (let hour = 0; hour < 24; hour += BUCKET_HOURS) {
      const bucket = `${format(day, 'yyyy-MM-dd')} ${String(hour).padStart(2, '0')}:00:00`;

      if (bucket >= startBucket && bucket <= endBucket) {
        buckets.push(bucket);
      }
    }
  }

  return buckets;
}

function getBucketKey(date: Date, timezone: string) {
  const hour = Number(formatInTimeZone(date, timezone, 'H'));
  const bucketHour = Math.floor(hour / BUCKET_HOURS) * BUCKET_HOURS;

  return `${formatInTimeZone(date, timezone, 'yyyy-MM-dd')} ${String(bucketHour).padStart(2, '0')}:00:00`;
}
