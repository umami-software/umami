import clickhouse from '@/lib/clickhouse';
import { DATA_TYPE, EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';

const FUNCTION_NAME = 'getEventDataValues';

interface WebsiteEventData {
  value: string;
  total: number;
  // Sum of every value's total, taken before the top-100 limit, so callers can compute real shares.
  grandTotal: number;
}

export async function getEventDataValues(
  ...args: [
    websiteId: string,
    eventName: string | undefined,
    filters: QueryFilters & { propertyName?: string; dataType?: number },
  ]
): Promise<WebsiteEventData[]> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

// A page-view property can contain both individual tags and lists in the same date range.
function shouldExpandArrays(eventType: number, dataType?: number) {
  return (
    dataType === DATA_TYPE.array || (eventType === EVENT_TYPE.pageView && dataType === undefined)
  );
}

async function relationalQuery(
  websiteId: string,
  eventName: string | undefined,
  filters: QueryFilters & { propertyName?: string; dataType?: number },
) {
  const { rawQuery, parseFilters, getDateSQL } = prisma;
  const { dataType } = filters;
  const eventType =
    filters.eventType === EVENT_TYPE.pageView ? EVENT_TYPE.pageView : EVENT_TYPE.customEvent;
  const { filterQuery, joinSessionQuery, cohortQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
  });
  const eventNameFilter = eventName ? 'and website_event.event_name = {{eventName}}' : '';

  const scalarValue = `case
    when data_type = ${DATA_TYPE.number} then replace(string_value, '.0000', '')
    when data_type = ${DATA_TYPE.date} then ${getDateSQL('date_value', 'hour')}
    else string_value
  end`;

  const expandArrays = shouldExpandArrays(eventType, dataType);
  const arrayJoin = expandArrays
    ? `cross join lateral jsonb_array_elements_text(
        case
          when event_data.data_type = ${DATA_TYPE.array} then nullif(event_data.string_value, 'null')::jsonb
          else jsonb_build_array(${scalarValue})
        end
      ) as array_item(value)`
    : '';

  return rawQuery(
    `
    select
      ${expandArrays ? 'array_item.value' : scalarValue} as "value",
      count(*) as "total",
      (sum(count(*)) over ())::bigint as "grandTotal"
    from event_data
    join website_event on website_event.event_id = event_data.website_event_id
      and website_event.website_id = {{websiteId::uuid}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and website_event.event_type = ${eventType}
      ${eventNameFilter}
    ${arrayJoin}
    ${cohortQuery}
    ${joinSessionQuery}
    where event_data.website_id = {{websiteId::uuid}}
      and event_data.created_at between {{startDate}} and {{endDate}}
      and event_data.data_key = {{propertyName}}
      ${dataType ? `and event_data.data_type = ${dataType}` : ''}
    ${filterQuery}
    group by value
    order by 2 desc
    limit 100
    `,
    { ...queryParams, eventName },
    FUNCTION_NAME,
  );
}

async function clickhouseQuery(
  websiteId: string,
  eventName: string | undefined,
  filters: QueryFilters & { propertyName?: string; dataType?: number },
): Promise<WebsiteEventData[]> {
  const { rawQuery, parseFilters } = clickhouse;
  const { dataType } = filters;
  const eventType =
    filters.eventType === EVENT_TYPE.pageView ? EVENT_TYPE.pageView : EVENT_TYPE.customEvent;
  const { filterQuery, cohortQuery, queryParams } = parseFilters({ ...filters, websiteId });
  const eventNameFilter = eventName ? 'and event_name = {eventName:String}' : '';
  const eventDataNameFilter = eventName ? 'and event_data.event_name = {eventName:String}' : '';

  const scalarValue = `multiIf(
    data_type = ${DATA_TYPE.number}, replaceAll(string_value, '.0000', ''),
    data_type = ${DATA_TYPE.date}, toString(date_trunc('hour', date_value)),
    string_value
  )`;

  const value = shouldExpandArrays(eventType, dataType)
    ? `arrayJoin(if(
        data_type = ${DATA_TYPE.array},
        JSONExtract(ifNull(string_value, '[]'), 'Array(String)'),
        [${scalarValue}]
      ))`
    : scalarValue;

  return rawQuery(
    `
    select
      ${value} as "value",
      count(*) as "total",
      sum(count(*)) over () as "grandTotal"
    from event_data
    any left join (
          select *
          from website_event
          where website_id = {websiteId:UUID}
            and created_at between {startDate:DateTime64} and {endDate:DateTime64}
            and event_type = ${eventType}
            ${eventNameFilter}) website_event
    on website_event.event_id = event_data.event_id
      and website_event.session_id = event_data.session_id
      and website_event.website_id = event_data.website_id
    ${cohortQuery}
    where event_data.website_id = {websiteId:UUID}
      and event_data.created_at between {startDate:DateTime64} and {endDate:DateTime64}
      ${eventDataNameFilter}
      and event_data.data_key = {propertyName:String}
      ${dataType ? `and event_data.data_type = ${dataType}` : ''}
    ${filterQuery}
    group by value
    order by 2 desc
    limit 100
    `,
    { ...queryParams, eventName },
    FUNCTION_NAME,
  );
}
