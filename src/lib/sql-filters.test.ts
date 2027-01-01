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

  test('binds custom columns with the same operator that emitted their SQL', () => {
    const { filterQuery, queryParams } = compileFilters(
      db,
      { propertyName: 'eq.plan,tier' },
      { columns: { propertyName: 'event_data.data_key' } },
    );
    expect(filterQuery).toContain('and event_data.data_key');
    expect(queryParams.propertyName).toEqual(['plan', 'tier']);
  });

  test.each([
    [
      'eq./pricing',
      pg ? 'entry_page.url_path = ANY({{entry}})' : 'entry_url_path IN {entry:Array(String)}',
      ['/pricing'],
    ],
    [
      'neq./pricing',
      pg
        ? "coalesce(entry_page.url_path, '') != ALL({{entry}})"
        : 'entry_url_path NOT IN {entry:Array(String)}',
      ['/pricing'],
    ],
    [
      'c./blog',
      pg
        ? 'entry_page.url_path ilike {{entry}}'
        : 'positionCaseInsensitive(entry_url_path, {entry:String}) > 0',
      pg ? '%/blog%' : '/blog',
    ],
    [
      'dnc./blog',
      pg
        ? "coalesce(entry_page.url_path, '') not ilike {{entry}}"
        : 'positionCaseInsensitive(entry_url_path, {entry:String}) = 0',
      pg ? '%/blog%' : '/blog',
    ],
    [
      're.^/pricing',
      pg
        ? 'entry_page.url_path ~* {{entry}}'
        : "match(entry_url_path, concat('(?i)', {entry:String}))",
      '^/pricing',
    ],
    [
      'nre.^/pricing',
      pg
        ? "coalesce(entry_page.url_path, '') !~* {{entry}}"
        : "not match(entry_url_path, concat('(?i)', {entry:String}))",
      '^/pricing',
    ],
  ])('compiles entry filter for %s against first non-event pageview', (value, condition, bound) => {
    const { filterQuery, queryParams } = compileFilters(db, {
      websiteId: 'website-1',
      entry: value,
    });

    expect(filterQuery).toContain('website_event.visit_id in (');
    expect(filterQuery).toContain(
      pg ? 'select distinct on (visit_id)' : 'argMin(url_path, created_at) as entry_url_path',
    );
    expect(filterQuery).toContain('and event_type NOT IN (2, 5)');
    expect(filterQuery).toContain(condition);
    expect(queryParams.entry).toEqual(bound);
  });

  test('includes date bounds, timezone conversion, and cohort bounds for entry filters', () => {
    const startDate = new Date('2026-01-01T00:00:00Z');
    const endDate = new Date('2026-01-02T00:00:00Z');
    const { filterQuery, cohortFilterQuery } = compileFilters(db, {
      websiteId: 'website-1',
      startDate,
      endDate,
      timezone: 'UTC',
      entry: 'eq./pricing',
      cohort_startDate: startDate,
      cohort_endDate: endDate,
      cohort_entry: 'eq./landing',
    });

    expect(filterQuery).toContain(
      pg
        ? 'and created_at between {{startDate}} and {{endDate}}'
        : 'and created_at between toTimezone({startDate:DateTime64},{timezone:String}) and toTimezone({endDate:DateTime64},{timezone:String})',
    );
    expect(cohortFilterQuery).toContain(
      pg
        ? 'and created_at between {{cohort_startDate}} and {{cohort_endDate}}'
        : 'and created_at between toTimezone({cohort_startDate:DateTime64},{timezone:String}) and toTimezone({cohort_endDate:DateTime64},{timezone:String})',
    );
  });

  test('supports match any grouping and multiple entry filters', () => {
    const { filterQuery } = compileFilters(db, {
      match: 'any',
      entry: 'eq./pricing',
      entry1: 'c./blog',
      browser: 'eq.chrome',
    });

    expect(filterQuery).toContain('and (\n  website_event.visit_id in (');
    expect(filterQuery).toContain(
      pg
        ? 'entry_page.url_path ilike {{entry1}}'
        : 'positionCaseInsensitive(entry_url_path, {entry1:String}) > 0',
    );
    expect(filterQuery).toContain(
      pg ? 'or session.browser = ANY({{browser}})' : 'or browser IN {browser:Array(String)}',
    );
  });
});
