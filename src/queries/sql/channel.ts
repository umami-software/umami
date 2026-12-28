import {
  AI_PROVIDERS,
  EMAIL_DOMAINS,
  LLM_DOMAINS,
  PAID_AD_PARAMS,
  SEARCH_DOMAINS,
  SHOPPING_DOMAINS,
  SOCIAL_DOMAINS,
  VIDEO_DOMAINS,
} from '@/lib/constants';

type Dialect = 'postgres' | 'clickhouse';

// All patterns and column names here come from the source tree, never request parameters.
function literals(db: Dialect, values: string[]) {
  return values
    .map(value => {
      const escaped = db === 'clickhouse' ? value.replaceAll('\\', '\\\\') : value;
      return `'${escaped.replaceAll("'", "''")}'`;
    })
    .join(', ');
}

function contains(db: Dialect, field: string, values: string[]) {
  if (db === 'clickhouse') {
    return `multiSearchAny(lower(${field}), [${literals(
      db,
      values.map(value => value.toLowerCase()),
    )}]) != 0`;
  }
  const conditions = values
    .map(value => {
      const escaped = value.replace(/[\\%_]/g, '\\$&').replaceAll("'", "''");
      return `${field} ilike '%${escaped}%'`;
    })
    .join(' or ');
  return values.length > 1 ? `(${conditions})` : conditions;
}

// Matches whole domain labels, so `t.co` does not match `microsoft.com`.
// More labels may follow: `ebay.com` covers `ebay.com.au`, `google.` any country.
export function containsDomain(db: Dialect, field: string, values: string[]) {
  return contains(
    db,
    `concat('.', ${field}, '.')`,
    values.map(value => `.${value}${value.endsWith('.') ? '' : '.'}`),
  );
}

export function channelPrefix(
  db: Dialect,
  field: 'utm_medium' | 'website_event.utm_medium' = 'utm_medium',
) {
  return `case when ${contains(db, field, ['cp', 'ppc', 'retargeting', 'paid'])} then 'paid' else 'organic' end`;
}

export function aiSignals(db: Dialect) {
  const matches = (field: string, pattern: string) =>
    db === 'clickhouse'
      ? `match(${field}, ${literals(db, [pattern])})`
      : `${field} ~ ${literals(db, [pattern])}`;
  const host = "lower(trim(trailing '.' from trim(coalesce(referrer_domain, ''))))";
  const source = "lower(trim(coalesce(utm_source, '')))";
  const google = matches("lower(coalesce(url_query, ''))", '(^|&)googsrc=ai-uk(&|$)');
  const ad = matches("lower(coalesce(url_query, ''))", '(^|&)oppref=[^&]+');
  const provider = (byHost: boolean) => {
    const rules = AI_PROVIDERS.map(({ name, hosts, aliases }) => {
      const condition = byHost
        ? matches(host, `(^|[.])(${hosts.join('|').replaceAll('.', '[.]')})$`)
        : `${source} in (${literals(db, [...hosts, ...aliases])})`;
      return `when ${condition} then ${literals(db, [name])}`;
    });
    return `case ${rules.join('\n')} else '' end`;
  };
  // Fast substring prefilter, followed by a DNS label boundary check.
  const assistant = `((${contains(db, 'referrer_domain', LLM_DOMAINS)}) and ${matches(host, `(^|[.])(${LLM_DOMAINS.join('|').replaceAll('.', '[.]')})$`)})
    or (${host} = '' and ${source} in (${literals(db, [...LLM_DOMAINS, ...AI_PROVIDERS.flatMap(p => p.aliases)])}))`;
  return { google, ad, assistant, provider };
}

export function channelCase(db: Dialect, revenue = false) {
  const { google, ad, assistant } = aiSignals(db);
  const domains = (values: string[]) => containsDomain(db, 'referrer_domain', values);
  const medium = (value: string) => contains(db, 'utm_medium', [value]);
  const stripWww = db === 'postgres' ? 'regexp_replace' : 'replaceRegexpOne';
  const normalized = (column: string) => `${stripWww}(lower(${column}), '^www[.]', '')`;
  // A missing referrer or query is NULL in PostgreSQL and '' in ClickHouse.
  const direct = revenue
    ? "referrer_domain = '' and url_query = ''"
    : "coalesce(referrer_domain, '') = '' and coalesce(url_query, '') = ''";
  return `case
    ${revenue && db === 'clickhouse' ? "when tracked = 0 then 'unknown'" : ''}
    when ${direct} then 'direct'
    when ${ad} or ${contains(db, "concat('&', url_query)", PAID_AD_PARAMS)} then 'paidAds'
    when ${medium('affiliate')} then 'affiliate'
    when ${medium('sms')} or ${contains(db, 'utm_source', ['sms'])} then 'sms'
    when ${medium('mail')} then 'email'
    when ${google} and prefix != 'paid' then 'organicSearch'
    when (${assistant}) then case when prefix = 'paid' then 'paidAds' else 'llm' end
    when ${contains(db, 'utm_medium', ['referral', 'app', 'link'])} then 'referral'
    when ${domains(SEARCH_DOMAINS)} or ${medium('organic')} then concat(prefix, 'Search')
    when ${domains(SOCIAL_DOMAINS)} then concat(prefix, 'Social')
    when ${domains(EMAIL_DOMAINS)} then 'email'
    when ${domains(SHOPPING_DOMAINS)} or ${medium('shop')} then concat(prefix, 'Shopping')
    when ${domains(VIDEO_DOMAINS)} or ${medium('video')} then concat(prefix, 'Video')
    when ${normalized('referrer_domain')} != ${normalized('hostname')} and referrer_domain != '' then 'referral'
    else '${revenue ? 'unknown' : ''}' end`;
}
