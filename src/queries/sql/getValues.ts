import clickhouse from '@/lib/clickhouse';
import { FILTER_COLUMNS, SESSION_COLUMNS } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import { escapeLikeValue } from '@/lib/search';
import type { QueryFilters } from '@/lib/types';

const SESSION_DB_COLUMNS = new Set(
  SESSION_COLUMNS.map(col => FILTER_COLUMNS[col as keyof typeof FILTER_COLUMNS]).filter(Boolean),
);

const FUNCTION_NAME = 'getValues';

export async function getValues(
  ...args: [websiteId: string, column: string, filters: QueryFilters]
) {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(websiteId: string, column: string, filters: QueryFilters) {
  const { rawQuery, getSearchSQL } = prisma;
  const params = {};
  const { startDate, endDate, search } = filters;
  const searchColumn = column === 'entry' ? 'entry_page.url_path' : column;

  let searchQuery = '';
  let excludeDomain = '';

  if (column === 'referrer_domain') {
    excludeDomain = `and website_event.referrer_domain != regexp_replace(website_event.hostname, '^www.', '')
      and website_event.referrer_domain != ''`;
  }

  if (search) {
    if (search.includes(',')) {
      searchQuery = `AND (${search
        .split(',')
        .slice(0, 5)
        .map((value: string, index: number) => {
          const key = `search${index}`;

          params[key] = `%${escapeLikeValue(value)}%`;

          return getSearchSQL(searchColumn, key).replace(/^and\s+/i, '');
        })
        .join(' OR ')})`;
    } else {
      searchQuery = getSearchSQL(searchColumn);
    }
  }

  if (column === 'entry') {
    const whereClause = searchQuery ? `where ${searchQuery.replace(/^and\s+/i, '')}` : '';

    return rawQuery(
      `
      select url_path as "value", count(*) as "count"
      from (
        select distinct on (visit_id)
          url_path
        from website_event
        where website_id = {{websiteId::uuid}}
          and created_at between {{startDate}} and {{endDate}}
          and event_type NOT IN (2, 5)
        order by visit_id, created_at asc
      ) entry_page
      ${whereClause}
      group by 1
      order by 2 desc
      limit 10
      `,
      { websiteId, startDate, endDate, search: `%${escapeLikeValue(search ?? '')}%`, ...params },
      FUNCTION_NAME,
    );
  }

  if (SESSION_DB_COLUMNS.has(column)) {
    return rawQuery(
      `
      select ${column} as "value", count(*) as "count"
      from session
      where website_id = {{websiteId::uuid}}
        and created_at between {{startDate}} and {{endDate}}
        ${searchQuery}
      group by 1
      order by 2 desc
      limit 10
      `,
      { websiteId, startDate, endDate, search: `%${escapeLikeValue(search ?? '')}%`, ...params },
      FUNCTION_NAME,
    );
  }

  return rawQuery(
    `
    select ${column} as "value", count(*) as "count"
    from website_event
    where website_event.website_id = {{websiteId::uuid}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      ${searchQuery}
      ${excludeDomain}
    group by 1
    order by 2 desc
    limit 10
    `,
    { websiteId, startDate, endDate, search: `%${escapeLikeValue(search ?? '')}%`, ...params },
    FUNCTION_NAME,
  );
}

async function clickhouseQuery(websiteId: string, column: string, filters: QueryFilters) {
  const { rawQuery, getSearchSQL } = clickhouse;
  const params = {};
  const { startDate, endDate, search } = filters;
  const searchColumn = column === 'entry' ? 'entry_url_path' : column;

  let searchQuery = '';
  let excludeDomain = '';

  if (column === 'referrer_domain') {
    excludeDomain = `and referrer_domain != hostname and referrer_domain != ''`;
  }

  if (search) {
    if (search.includes(',')) {
      searchQuery = `AND (${search
        .split(',')
        .slice(0, 5)
        .map((value: string, index: number) => {
          const key = `search${index}`;

          params[key] = value;

          return getSearchSQL(searchColumn, key).replace(/^and\s+/i, '');
        })
        .join(' OR ')})`;
    } else {
      searchQuery = getSearchSQL(searchColumn);
    }
  }

  if (column === 'entry') {
    const whereClause = searchQuery ? `where ${searchQuery.replace(/^and\s+/i, '')}` : '';

    return rawQuery(
      `
      select entry_url_path as "value", count(*) as "count"
      from (
        select argMin(url_path, created_at) as entry_url_path
        from website_event
        where website_id = {websiteId:UUID}
          and created_at between {startDate:DateTime64} and {endDate:DateTime64}
          and event_type NOT IN (2, 5)
        group by visit_id
      )
      ${whereClause}
      group by 1
      order by 2 desc
      limit 10
      `,
      {
        websiteId,
        startDate,
        endDate,
        search,
        ...params,
      },
      FUNCTION_NAME,
    );
  }

  return rawQuery(
    `
    select ${column} as "value", count(*) as "count"
    from website_event
    where website_id = {websiteId:UUID}
      and created_at between {startDate:DateTime64} and {endDate:DateTime64}
      ${searchQuery}
      ${excludeDomain}
    group by 1
    order by 2 desc
    limit 10
    `,
    {
      websiteId,
      startDate,
      endDate,
      search,
      ...params,
    },
    FUNCTION_NAME,
  );
}
