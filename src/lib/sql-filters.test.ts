import { describe, expect, test } from 'vitest';
import { DATA_TYPE } from './constants';
import { compileFilters, heatmapFilters, propertyFilters, withoutFilter } from './sql-filters';

// Anyone with a share link can filter by regex, and one back reference can tie up a database
// connection for minutes
describe('Postgres regex back references', () => {
  const pattern = '^/(a*)(a*)\\1\\2b$';

  test.each(['re', 'nre'] as const)('rejects them for %s on every kind of filter', operator => {
    const property = { propertyName: 'plan', dataType: DATA_TYPE.string, operator, value: pattern };

    for (const filters of [
      { path: `${operator}.${pattern}` },
      { path: { name: 'path', operator, value: pattern } },
      { cohort_path: { name: 'cohort_path', operator, value: pattern } },
      { eventPropertyFilters: [property] },
      { sessionPropertyFilters: [property] },
    ]) {
      expect(() => compileFilters('postgres', filters)).toThrow('Back references');
    }
  });

  test.each(['^/\\d+\\.html$', 'v\\\\1', '(a|b){1,2}', '\\0'])('allows %s', value => {
    expect(compileFilters('postgres', { path: `re.${value}` }).queryParams.path).toBe(value);
  });

  test('leaves other operators alone', () => {
    expect(() => compileFilters('postgres', { path: `c.${pattern}` })).not.toThrow();
  });
});

describe.each(['postgres', 'clickhouse'] as const)('%s filter compilation', db => {
  const pg = db === 'postgres';
  const literal = '50%_\\off';
  const pattern = pg ? '%50\\%\\_\\\\off%' : literal;

  test.each([
    [DATA_TYPE.string, 'eq', 'a\\,b,c', ['a,b', 'c']],
    [DATA_TYPE.string, 'neq', 'a\\,b', ['a,b']],
    [DATA_TYPE.string, 'c', literal, pattern],
    [DATA_TYPE.string, 'dnc', literal, pattern],
    [DATA_TYPE.string, 're', 'a.{1,2}', 'a.{1,2}'],
    [DATA_TYPE.string, 'nre', 'a.{1,2}', 'a.{1,2}'],
    [DATA_TYPE.boolean, 'eq', 'false', ['false']],
    [DATA_TYPE.number, 'gte', '2.5', 2.5],
    [DATA_TYPE.date, 'bf', '2026-12-01', '2026-12-01'],
    [DATA_TYPE.array, 'dnc', 'a,b', 'a,b'],
  ] as const)(
    'binds type %s with %s consistently across property scopes',
    (dataType, operator, value, expected) => {
      const properties = [{ propertyName: "user's plan", dataType, operator, value }];
      const timezone = 'America/Cancun';
      const { filterQuery, queryParams } = compileFilters(db, {
        eventPropertyFilters: properties,
        sessionPropertyFilters: properties,
        timezone,
      });
      expect(queryParams).toMatchObject({
        epf_val_0: expected,
        spf_val_0: expected,
        epf_key_0: "user's plan",
        spf_key_0: "user's plan",
      });
      expect(filterQuery).not.toContain("user's plan");
      for (const type of ['event', 'session'] as const) {
        const { sql, params } = propertyFilters(db, properties, type, timezone);
        expect(params).toEqual({ pf_key_0: "user's plan", pf_val_0: expected });
        expect(sql).not.toContain("user's plan");
        const grouped = filterQuery.replaceAll(type === 'event' ? 'epf_' : 'spf_', 'pf_');
        // Both shapes must apply the very same predicate, including its parameter type.
        const predicate = sql.slice(sql.indexOf('data_key ='), sql.lastIndexOf(')')).trim();
        expect(grouped).toContain(predicate);
      }
    },
  );

  test('leaves no references for empty properties and groups multiple conditions on one event', () => {
    const base = { propertyName: 'plan', dataType: DATA_TYPE.string, operator: 'eq' };
    const { filterQuery, queryParams } = compileFilters(db, {
      eventPropertyFilters: [
        { ...base, value: '' },
        { ...base, value: 'free' },
        { ...base, propertyName: 'name', value: 'Jane' },
      ],
    });
    expect(filterQuery).not.toContain('epf_key_0');
    expect(queryParams).not.toHaveProperty('epf_val_0');
    expect(filterQuery.match(/from event_data/g)).toHaveLength(1);
    expect(filterQuery).toContain(pg ? 'group by website_event_id' : 'group by event_id');
    expect(filterQuery.match(pg ? /bool_or\(/g : /max\(if\(/g)).toHaveLength(2);
  });

  test('keeps cohort action and search required while qualifying both sides of referrer checks', () => {
    const { filterQuery, cohortFilterQuery, queryParams } = compileFilters(
      db,
      {
        referrer: 'c.example',
        country: 'eq.US',
        path: 'eq./a',
        path1: 'eq./b',
        path2: `c.${literal}`,
        searchKey: 'path2',
        match: 'any',
        cohort_match: 'any',
        cohort_event1: 'c.sign',
        cohort_browser: 'eq.Firefox',
        cohort_event: 'eq.signup',
        cohort_actionName: 'cohort_event',
      },
      { prefix: 'website_event.' },
    );
    expect(filterQuery).toContain('website_event.referrer_domain != ');
    expect(filterQuery).toContain('website_event.hostname');
    expect(filterQuery).toContain(pg ? 'session.country' : 'website_event.country');
    expect(filterQuery).toMatch(/website_event.hostname.*\n {2}or /);
    expect(filterQuery).toMatch(/\nand [^\n]*path2/);
    expect(cohortFilterQuery).toMatch(/cohort_event1.*\n {2}or .*browser.*\n\)\nand .*event_name/);
    expect(queryParams).toMatchObject({ path2: pattern, cohort_event: ['signup'] });
  });

  test('selects heatmap paths separately and keeps suffixed and cohort fields distinct', () => {
    const filters = {
      path3: `c.${literal}`,
      eventType: 2,
      eventType1: 1,
      cohort_path: 'eq./start',
      country: 'US',
    };
    const { filterQuery, queryParams, visitFilters } = heatmapFilters(db, filters);
    expect(queryParams).toEqual({ path3: pattern });
    expect(filterQuery).toContain('h.url_path');
    expect(withoutFilter(visitFilters, 'eventType')).toEqual({
      country: 'US',
      cohort_path: 'eq./start',
    });
    expect(filters.path3).toBe(`c.${literal}`);
  });

  test('empty numeric filters are skipped while zero remains a valid value', () => {
    const base = { propertyName: 'size', dataType: DATA_TYPE.number, operator: 'gt' };
    const { queryParams, filterQuery } = compileFilters(db, {
      eventPropertyFilters: [
        { ...base, value: '' },
        { ...base, value: 'zero' },
        { ...base, value: '0' },
      ],
    });
    expect(filterQuery).not.toMatch(/epf_val_[01]/);
    expect(queryParams.epf_val_2).toBe(0);
  });

  test('negative filters preserve missing values on overridden columns', () => {
    const { filterQuery } = compileFilters(
      db,
      { title: 'neq.Example' },
      { columns: { title: 'we.page_title' } },
    );
    expect(filterQuery).toContain(
      pg ? "coalesce(we.page_title, '') != ALL" : 'we.page_title NOT IN',
    );
  });

  // Only the landing page carries the tag, so "is not" is true of every other event of the session.
  test.each([
    ['neq', pg ? 'excluded.utm_source = ANY(' : 'utm_source IN {'],
    ['dnc', pg ? 'excluded.utm_source ilike ' : 'positionCaseInsensitive(utm_source, '],
    ['nre', pg ? 'excluded.utm_source ~* ' : "and match(utm_source, concat('(?i)', "],
  ])('%s excludes the whole session when filters choose sessions', (operator, positive) => {
    const filters = {
      startDate: new Date('2026-12-01'),
      endDate: new Date('2026-12-02'),
      utmSource: `${operator}.newsletter`,
      country: 'neq.US',
      cohort_path: 'neq./a',
    };
    const row = compileFilters(db, filters);
    const session = compileFilters(db, filters, { negateBySession: true });

    expect(row.filterQuery).not.toContain('from website_event');
    expect(session.filterQuery).toContain(
      pg ? 'not exists (\n      select 1 from website_event excluded' : 'session_id not in (',
    );
    expect(session.filterQuery).toContain(positive);
    expect(session.filterQuery).toContain(
      pg ? 'excluded.created_at between' : 'and created_at between',
    );
    // A country is the same on every event, and cohorts pick their sessions separately.
    expect(session.filterQuery.match(/from website_event/g)).toHaveLength(1);
    expect(session.filterQuery).toContain(row.filterQuery.match(/and .*country.*/)[0]);
    expect(session.cohortFilterQuery).toBe(row.cohortFilterQuery);
    expect(session.queryParams).toEqual(row.queryParams);
  });

  test('session exclusion stays inside its match-any group and ignores self-referrals', () => {
    const { filterQuery } = compileFilters(
      db,
      { referrer: 'neq.google.com', path: 'eq./a', match: 'any' },
      { negateBySession: true },
    );
    expect(filterQuery).toMatch(
      pg
        ? /^and \(\n {2}not exists \([\s\S]*excluded\.hostname[\s\S]*\n {2}or website_event\.url_path/
        : /^and \(\n {2}session_id not in \([\s\S]*!= hostname[\s\S]*\n {2}or url_path/,
    );
  });

  test('binds custom columns with the same operator that emitted their SQL', () => {
    const { filterQuery, queryParams } = compileFilters(
      db,
      { propertyName: 'eq.plan,tier' },
      { columns: { propertyName: 'event_data.data_key' } },
    );
    expect(filterQuery).toContain('and event_data.data_key');
    expect(queryParams.propertyName).toEqual(['plan', 'tier']);
  });
});
