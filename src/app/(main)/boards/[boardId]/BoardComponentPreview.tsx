import { Box, Column, DataColumn, DataTable, Grid, Row, Text } from '@umami/react-zen';
import { colord } from 'colord';
import { addDays, addHours, format, startOfDay, subDays } from 'date-fns';
import { useMemo } from 'react';
import { TextBlock } from '@/app/(main)/boards/TextBlock';
import { Funnel } from '@/app/(main)/websites/[websiteId]/(reports)/funnels/Funnel';
import { Goal } from '@/app/(main)/websites/[websiteId]/(reports)/goals/Goal';
import { RevenueChart } from '@/app/(main)/websites/[websiteId]/(reports)/revenue/RevenueChart';
import { RevenueMetricsBar } from '@/app/(main)/websites/[websiteId]/(reports)/revenue/RevenueMetricsBar';
import {
  buildUtmChartData,
  getUtmDimension,
} from '@/app/(main)/websites/[websiteId]/(reports)/utm/UTM';
import { BarChart } from '@/components/charts/BarChart';
import { PieChart } from '@/components/charts/PieChart';
import { Panel } from '@/components/common/Panel';
import { PercentageProgress } from '@/components/common/PercentageBar';
import { useLocale, useMessages, useThemeColors } from '@/components/hooks';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { METRIC_TYPE_LABEL_KEYS } from '@/components/metrics/MetricsTable';
import { PageviewsChart } from '@/components/metrics/PageviewsChart';
import { WorldMap } from '@/components/metrics/WorldMap';
import { renderDateLabels } from '@/lib/charts';
import { CHART_COLORS, DEFAULT_CURRENCY, TIME_FORMATS } from '@/lib/constants';
import { DATE_FORMATS, formatDate, getDayOfWeekAsDate } from '@/lib/date';
import { formatLongCurrency, formatLongNumber, formatShortTime } from '@/lib/format';
import type { BoardComponentConfig } from '@/lib/types';
import type { FunnelTimesData } from '@/queries/sql/funnels/getFunnel';
import { BoardColumnHeader, BoardComponentSurface } from './BoardComponentFrame';

interface MockMetricItem {
  label: string;
  count: number;
}

const METRIC_LABELS_BY_TYPE: Record<string, string[]> = {
  path: [
    '/',
    '/pricing',
    '/docs/getting-started',
    '/blog/analytics-guide',
    '/features',
    '/login',
    '/signup',
    '/docs/api',
    '/changelog',
    '/about',
    '/contact',
    '/docs/install',
    '/blog/privacy-first',
    '/customers',
    '/enterprise',
    '/docs/events',
    '/status',
    '/security',
    '/terms',
    '/privacy',
  ],
  fullPath: [
    '/?ref=producthunt',
    '/pricing?plan=pro',
    '/docs/getting-started',
    '/signup?source=hero',
    '/blog/analytics-guide',
    '/features?tab=boards',
    '/login',
    '/docs/api#auth',
    '/changelog?v=3',
    '/about',
    '/contact?topic=sales',
    '/docs/install',
    '/blog/privacy-first?utm_source=newsletter',
    '/customers?industry=saas',
    '/enterprise?plan=annual',
    '/docs/events#custom',
    '/status?region=us',
    '/security#compliance',
    '/terms?lang=en',
    '/privacy',
  ],
  entry: [
    '/',
    '/blog/analytics-guide',
    '/pricing',
    '/docs/getting-started',
    '/features',
    '/login',
    '/changelog',
    '/about',
    '/docs/api',
    '/signup',
    '/blog/privacy-first',
    '/docs/install',
    '/customers',
    '/enterprise',
    '/docs/events',
    '/contact',
    '/security',
    '/status',
    '/terms',
    '/privacy',
  ],
  exit: [
    '/signup',
    '/pricing',
    '/',
    '/docs/getting-started',
    '/blog/analytics-guide',
    '/login',
    '/docs/api',
    '/contact',
    '/features',
    '/about',
    '/docs/install',
    '/changelog',
    '/customers',
    '/enterprise',
    '/blog/privacy-first',
    '/docs/events',
    '/security',
    '/status',
    '/terms',
    '/privacy',
  ],
  title: [
    'Home — Acme Analytics',
    'Pricing — Acme Analytics',
    'Getting Started — Docs',
    'Privacy-First Web Analytics',
    'Features — Acme Analytics',
    'Sign In',
    'Create Account',
    'API Reference — Docs',
    'Changelog',
    'About Us',
    'Contact Sales — Acme Analytics',
    'Installation — Docs',
    'Why Privacy Matters — Blog',
    'Customer Stories',
    'Enterprise — Acme Analytics',
    'Custom Events — Docs',
    'System Status',
    'Security & Compliance',
    'Terms of Service',
    'Privacy Policy',
  ],
  query: [
    'utm_source=newsletter',
    'ref=github',
    'plan=pro',
    'tab=boards',
    'page=2',
    'q=metrics',
    'lang=en',
    'sort=popular',
    'filter=recent',
    'v=3',
    'utm_medium=cpc',
    'period=30d',
    'view=summary',
    'currency=usd',
    'region=eu',
    'source=docs',
    'campaign=launch',
    'format=csv',
    'compare=prev',
    'theme=dark',
  ],
  referrer: [
    'google.com',
    'github.com',
    'x.com',
    'news.ycombinator.com',
    'linkedin.com',
    'reddit.com',
    'producthunt.com',
    'dev.to',
    'youtube.com',
    'bing.com',
    'duckduckgo.com',
    'substack.com',
    'medium.com',
    'stackoverflow.com',
    'indiehackers.com',
    'lobste.rs',
    'hashnode.dev',
    'bluesky.app',
    'threads.net',
    'chatgpt.com',
  ],
  channel: [
    'Direct',
    'Organic search',
    'Referral',
    'Organic social',
    'Email',
    'Paid search',
    'Paid social',
    'Affiliate',
    'LLM',
    'Organic video',
    'Paid video',
    'Display',
    'SMS',
    'Audio',
    'Organic shopping',
    'Paid shopping',
    'Cross-network',
    'Mobile push',
    'Paid other',
    'Other',
  ],
  country: [
    'United States',
    'Germany',
    'United Kingdom',
    'France',
    'Canada',
    'Netherlands',
    'Japan',
    'Australia',
    'Brazil',
    'India',
    'Spain',
    'Sweden',
    'Italy',
    'Poland',
    'Switzerland',
    'South Korea',
    'Singapore',
    'Ireland',
    'Norway',
    'Mexico',
  ],
  region: [
    'California',
    'New York',
    'England',
    'Bavaria',
    'Île-de-France',
    'Texas',
    'Ontario',
    'North Holland',
    'Tokyo',
    'New South Wales',
    'Washington',
    'Massachusetts',
    'Berlin',
    'Catalonia',
    'Stockholm',
    'British Columbia',
    'Victoria',
    'Illinois',
    'São Paulo',
    'Karnataka',
  ],
  city: [
    'San Francisco',
    'London',
    'New York',
    'Berlin',
    'Paris',
    'Toronto',
    'Amsterdam',
    'Tokyo',
    'Austin',
    'Sydney',
    'Seattle',
    'Boston',
    'Munich',
    'Barcelona',
    'Stockholm',
    'Vancouver',
    'Melbourne',
    'Chicago',
    'Singapore',
    'Dublin',
  ],
  browser: [
    'Chrome',
    'Safari',
    'Firefox',
    'Edge',
    'Arc',
    'Brave',
    'Opera',
    'Samsung Internet',
    'Vivaldi',
    'DuckDuckGo',
    'Yandex',
    'UC Browser',
    'Whale',
    'Silk',
    'Tor Browser',
    'Orion',
    'Kiwi',
    'MIUI Browser',
    'SeaMonkey',
    'Other',
  ],
  os: [
    'macOS',
    'Windows 11',
    'iOS',
    'Android',
    'Linux',
    'Chrome OS',
    'iPadOS',
    'Windows 10',
    'Ubuntu',
    'Fedora',
    'Debian',
    'Arch Linux',
    'FreeBSD',
    'Linux Mint',
    'Pop!_OS',
    'Manjaro',
    'NixOS',
    'openSUSE',
    'OpenBSD',
    'Other',
  ],
  device: ['Desktop', 'Mobile', 'Laptop', 'Tablet', 'Other'],
  language: [
    'en-US',
    'en-GB',
    'de-DE',
    'fr-FR',
    'es-ES',
    'ja-JP',
    'pt-BR',
    'nl-NL',
    'zh-CN',
    'sv-SE',
    'it-IT',
    'pl-PL',
    'ko-KR',
    'en-CA',
    'en-AU',
    'es-MX',
    'nb-NO',
    'da-DK',
    'fi-FI',
    'tr-TR',
  ],
  screen: [
    '1920x1080',
    '1440x900',
    '1512x982',
    '390x844',
    '2560x1440',
    '1728x1117',
    '1366x768',
    '430x932',
    '1280x800',
    '375x812',
    '1680x1050',
    '3840x2160',
    '412x915',
    '1536x864',
    '1280x720',
    '360x800',
    '2560x1080',
    '1600x900',
    '820x1180',
    '768x1024',
  ],
  utmSource: [
    'newsletter',
    'google',
    'github',
    'twitter',
    'linkedin',
    'producthunt',
    'reddit',
    'partner',
    'youtube',
    'podcast',
    'hackernews',
    'substack',
    'discord',
    'slack',
    'devto',
    'bing',
    'bluesky',
    'threads',
    'medium',
    'referral',
  ],
  utmMedium: [
    'email',
    'cpc',
    'social',
    'organic',
    'referral',
    'banner',
    'affiliate',
    'video',
    'display',
    'push',
    'newsletter',
    'sponsored',
    'podcast',
    'webinar',
    'community',
    'partner',
    'sms',
    'retargeting',
    'native',
    'print',
  ],
  utmCampaign: [
    'spring_launch',
    'v3_release',
    'black_friday',
    'weekly_digest',
    'onboarding_tips',
    'docs_promo',
    'cloud_trial',
    'enterprise_q4',
    'webinar_oct',
    'retargeting',
    'summer_sale',
    'product_tour',
    'changelog_nov',
    'partner_spotlight',
    'annual_upgrade',
    'feature_boards',
    'migration_guide',
    'dev_summit',
    'year_in_review',
    'referral_bonus',
  ],
  utmContent: [
    'hero_cta',
    'sidebar_banner',
    'footer_link',
    'pricing_card',
    'header_badge',
    'inline_button',
    'card_a',
    'card_b',
    'video_thumb',
    'text_link',
    'top_nav',
    'modal_cta',
    'announcement_bar',
    'case_study',
    'comparison_table',
    'feature_grid',
    'author_bio',
    'code_snippet',
    'changelog_item',
    'social_card',
  ],
  utmTerm: [
    'web analytics',
    'privacy analytics',
    'open source analytics',
    'ga alternative',
    'website metrics',
    'funnel tracking',
    'realtime visitors',
    'product analytics',
    'event tracking',
    'utm builder',
    'cookie free analytics',
    'self hosted analytics',
    'gdpr analytics',
    'traffic dashboard',
    'conversion tracking',
    'session replay',
    'attribution model',
    'revenue analytics',
    'custom dashboards',
    'marketing analytics',
  ],
  event: [
    'signup_click',
    'pricing_toggle',
    'cta_hero',
    'docs_search',
    'trial_started',
    'plan_upgraded',
    'share_board',
    'export_csv',
    'demo_booked',
    'newsletter_join',
    'filter_applied',
    'report_created',
    'team_invited',
    'api_key_created',
    'site_added',
    'goal_saved',
    'funnel_viewed',
    'dark_mode_toggle',
    'help_opened',
    'feedback_sent',
  ],
  hostname: [
    'app.example.com',
    'example.com',
    'docs.example.com',
    'blog.example.com',
    'status.example.com',
    'cloud.example.com',
    'api.example.com',
    'community.example.com',
    'changelog.example.com',
    'pricing.example.com',
    'help.example.com',
    'eu.example.com',
    'us.example.com',
    'staging.example.com',
    'demo.example.com',
    'developers.example.com',
    'partners.example.com',
    'events.example.com',
    'careers.example.com',
    'shop.example.com',
  ],
};

const UTM_VALUES_BY_PARAM: Record<string, string[]> = {
  utm_source: METRIC_LABELS_BY_TYPE.utmSource,
  utm_medium: METRIC_LABELS_BY_TYPE.utmMedium,
  utm_campaign: METRIC_LABELS_BY_TYPE.utmCampaign,
  utm_content: METRIC_LABELS_BY_TYPE.utmContent,
  utm_term: METRIC_LABELS_BY_TYPE.utmTerm,
};

const METRIC_COUNTS = [
  1780, 940, 610, 420, 310, 245, 190, 148, 112, 86, 68, 54, 44, 37, 31, 26, 21, 17, 13, 9,
];

const MOCK_WORLD_MAP_DATA = [
  { x: 'US', y: 4280 },
  { x: 'DE', y: 1890 },
  { x: 'GB', y: 1640 },
  { x: 'FR', y: 1180 },
  { x: 'CA', y: 980 },
  { x: 'NL', y: 760 },
  { x: 'JP', y: 690 },
  { x: 'AU', y: 620 },
  { x: 'BR', y: 540 },
  { x: 'IN', y: 490 },
  { x: 'ES', y: 410 },
  { x: 'SE', y: 350 },
];

// 7 days x 24 hours deterministic mock traffic heatmap (Sun..Sat)
const MOCK_WEEKLY_TRAFFIC: number[][] = Array.from({ length: 7 }, (_, day) => {
  const isWeekend = day === 0 || day === 6;
  const dayFactor = isWeekend ? 0.55 : 0.85 + ((day * 7) % 5) * 0.06;

  return Array.from({ length: 24 }, (_, hour) => {
    const wave =
      Math.exp(-((hour - 11) ** 2) / 14) * 95 +
      Math.exp(-((hour - 16) ** 2) / 18) * 110 +
      Math.exp(-((hour - 20) ** 2) / 12) * 45;
    const jitter = ((day * 13 + hour * 7) % 11) * 2;
    return Math.max(0, Math.round((wave + jitter) * dayFactor));
  });
});

const MOCK_PAGEVIEW_SERIES = [
  { views: 1420, visitors: 810 },
  { views: 1680, visitors: 940 },
  { views: 1590, visitors: 890 },
  { views: 1940, visitors: 1120 },
  { views: 2210, visitors: 1290 },
  { views: 1760, visitors: 980 },
  { views: 1640, visitors: 910 },
  { views: 2050, visitors: 1180 },
  { views: 2380, visitors: 1360 },
  { views: 2490, visitors: 1420 },
  { views: 2180, visitors: 1240 },
  { views: 2620, visitors: 1510 },
  { views: 2310, visitors: 1320 },
  { views: 2540, visitors: 1460 },
];

const MOCK_EVENT_SERIES = [
  { name: 'signup_click', values: [42, 56, 48, 63, 72, 54, 49, 68, 79, 84, 71, 88, 76, 82] },
  { name: 'pricing_toggle', values: [28, 35, 31, 40, 46, 33, 29, 44, 51, 55, 45, 58, 49, 53] },
  { name: 'cta_hero', values: [19, 24, 22, 29, 34, 25, 21, 31, 36, 38, 32, 41, 35, 39] },
];

const MOCK_REVENUE_SERIES = [
  1240, 1580, 1410, 1890, 2320, 1740, 1620, 2150, 2480, 2690, 2290, 2840, 2510, 2760,
];

const MOCK_FUNNEL_STATS = [
  {
    type: 'path',
    value: '/',
    visitors: 2480,
    previous: 2480,
    dropped: 0,
    dropoff: 0,
    remaining: 1,
  },
  {
    type: 'path',
    value: '/pricing',
    visitors: 1340,
    previous: 2480,
    dropped: 1140,
    dropoff: 0.46,
    remaining: 0.54,
  },
  {
    type: 'path',
    value: '/signup',
    visitors: 620,
    previous: 1340,
    dropped: 720,
    dropoff: 0.537,
    remaining: 0.25,
  },
  {
    type: 'event',
    value: 'account_created',
    visitors: 348,
    previous: 620,
    dropped: 272,
    dropoff: 0.439,
    remaining: 0.14,
  },
];

const MOCK_FUNNEL_TIMES: FunnelTimesData = {
  total: 184,
  steps: [null, 42, 76, 66],
};

function buildMockMetricRows(
  labels: string[],
  limit: number,
): (MockMetricItem & { percent: number })[] {
  const sliced = labels.slice(0, limit).map((label, index) => ({
    label,
    count: METRIC_COUNTS[index] ?? Math.max(5, 20 - index),
  }));
  const total = sliced.reduce((sum, item) => sum + item.count, 0) || 1;

  return sliced.map(item => ({
    ...item,
    percent: (item.count / total) * 100,
  }));
}

function MockMetricsTablePreview({
  type = 'path',
  limit = 10,
  metric,
  formatCount = formatLongNumber,
}: {
  type?: string;
  limit?: number | string;
  metric?: string;
  formatCount?: (n: number) => string;
}) {
  const { t, labels: messageLabels } = useMessages();
  const rowLimit = Math.min(Math.max(Number(limit) || 10, 1), 20);
  const rowLabels = METRIC_LABELS_BY_TYPE[type] ?? METRIC_LABELS_BY_TYPE.path;
  const rows = useMemo(() => buildMockMetricRows(rowLabels, rowLimit), [rowLabels, rowLimit]);
  const labelKey = METRIC_TYPE_LABEL_KEYS[type];
  const titleLabel = labelKey ? t(messageLabels[labelKey]) : type;
  const metricLabel = metric ?? t(type === 'event' ? messageLabels.count : messageLabels.visitors);

  return (
    <DataTable data={rows} getRowId={(row, index) => `${row.label}-${index}`}>
      <DataColumn id="label" label={titleLabel} width="minmax(0, 1fr)">
        {row => (
          <Row alignItems="center" minWidth="0">
            <Text truncate>{row.label}</Text>
          </Row>
        )}
      </DataColumn>
      <DataColumn id="percent" align="end" width="minmax(0, 136px)">
        {row => <PercentageProgress value={row.percent} />}
      </DataColumn>
      <DataColumn id="count" label={metricLabel} align="end" width="88px">
        {row => (
          <Row
            alignItems="center"
            justifyContent="flex-end"
            border="left"
            borderColor="input"
            paddingLeft="3"
            width="100%"
          >
            <Text weight="bold" className="tabular-nums">
              {formatCount(row.count)}
            </Text>
          </Row>
        )}
      </DataColumn>
    </DataTable>
  );
}

function MockMetricsBarPreview({ entityType }: { entityType?: string }) {
  const { t, labels } = useMessages();
  const isCompactEntity = entityType === 'pixel' || entityType === 'link';

  const metrics = isCompactEntity
    ? [
        { label: t(labels.visitors), value: 4820, change: 610, formatValue: formatLongNumber },
        { label: t(labels.visits), value: 6190, change: 740, formatValue: formatLongNumber },
        { label: t(labels.views), value: 14820, change: 1920, formatValue: formatLongNumber },
      ]
    : [
        { label: t(labels.visitors), value: 12480, change: 1620, formatValue: formatLongNumber },
        { label: t(labels.visits), value: 16340, change: 2040, formatValue: formatLongNumber },
        { label: t(labels.views), value: 42910, change: 5380, formatValue: formatLongNumber },
        {
          label: t(labels.bounceRate),
          value: 38,
          change: -4,
          formatValue: (n: number) => `${Math.round(n)}%`,
          reverseColors: true,
        },
        {
          label: t(labels.visitDuration),
          value: 164,
          change: 18,
          formatValue: (n: number) => formatShortTime(Math.round(n), ['m', 's'], ' '),
        },
      ];

  return (
    <MetricsBar>
      {metrics.map(metric => (
        <MetricCard key={metric.label} {...metric} showChange />
      ))}
    </MetricsBar>
  );
}

function MockEventsMetricsBarPreview() {
  const { t, labels } = useMessages();

  const metrics = [
    { label: t(labels.visitors), value: 4120, change: 520, formatValue: formatLongNumber },
    { label: t(labels.visits), value: 5390, change: 680, formatValue: formatLongNumber },
    { label: t(labels.events), value: 18640, change: 2410, formatValue: formatLongNumber },
    { label: t(labels.uniqueEvents), value: 24, change: 3, formatValue: formatLongNumber },
  ];

  return (
    <MetricsBar>
      {metrics.map(metric => (
        <MetricCard key={metric.label} {...metric} showChange />
      ))}
    </MetricsBar>
  );
}

function MockVisitorsChartPreview() {
  const { dateLocale } = useLocale();
  const { data, minDate, maxDate, unit } = useMemo(() => {
    const now = new Date();
    const start = startOfDay(subDays(now, MOCK_PAGEVIEW_SERIES.length - 1));
    const end = startOfDay(now);
    const pageviews = MOCK_PAGEVIEW_SERIES.map((point, index) => ({
      x: formatDate(addDays(start, index), DATE_FORMATS.day, dateLocale),
      y: point.views,
    }));
    const sessions = MOCK_PAGEVIEW_SERIES.map((point, index) => ({
      x: formatDate(addDays(start, index), DATE_FORMATS.day, dateLocale),
      y: point.visitors,
    }));

    return {
      data: { pageviews, sessions },
      minDate: start,
      maxDate: end,
      unit: 'day',
    };
  }, [dateLocale]);

  return (
    <PageviewsChart
      data={data}
      unit={unit}
      minDate={minDate}
      maxDate={maxDate}
      height="320px"
      animationDuration={0}
    />
  );
}

function MockEventsChartPreview() {
  const { locale, dateLocale } = useLocale();
  const { chartData, minDate, maxDate } = useMemo(() => {
    const end = startOfDay(new Date());
    const start = subDays(end, MOCK_EVENT_SERIES[0].values.length - 1);

    const datasets = MOCK_EVENT_SERIES.map((series, index) => {
      const color = colord(CHART_COLORS[index % CHART_COLORS.length]);
      return {
        label: series.name,
        data: series.values.map((y, dayIndex) => ({
          x: formatDate(addDays(start, dayIndex), DATE_FORMATS.day, dateLocale),
          y,
        })),
        lineTension: 0,
        backgroundColor: color.alpha(0.65).toRgbString(),
        borderColor: color.alpha(0.75).toRgbString(),
        borderWidth: 1,
      };
    });

    return {
      chartData: { datasets },
      minDate: start,
      maxDate: end,
    };
  }, [dateLocale]);

  return (
    <BarChart
      chartData={chartData}
      unit="day"
      minDate={minDate}
      maxDate={maxDate}
      stacked
      height="320px"
      animationDuration={0}
      renderXLabel={renderDateLabels('day', locale)}
    />
  );
}

function MockWeeklyTrafficPreview() {
  const { dateLocale, timeFormat } = useLocale();
  const { t, labels } = useMessages();
  const { weekStartsOn } = dateLocale.options;
  const daysOfWeek = Array(7)
    .fill(weekStartsOn)
    .map((d, i) => (d + i) % 7);
  const max = Math.max(...MOCK_WEEKLY_TRAFFIC.flat(), 1);
  const formatHour = (hour: number) =>
    format(addHours(startOfDay(new Date()), hour), timeFormat === TIME_FORMATS.h24 ? 'H' : 'haaa', {
      locale: dateLocale,
    });
  const formatDay = (day: number) => format(getDayOfWeekAsDate(day), 'EEE', { locale: dateLocale });

  return (
    <div className="flex h-full flex-col">
      <div
        className="grid h-10 items-center gap-x-3 border-b border-border bg-muted/50 px-4"
        style={{ gridTemplateColumns: '40px minmax(0, 1fr) 64px' }}
      >
        <Row alignItems="center">
          <Text size="sm" weight="medium" wrap="nowrap">
            {t(labels.day)}
          </Text>
        </Row>
        <div />
        <Row alignItems="center" justifyContent="flex-end">
          <Text size="sm" weight="medium" wrap="nowrap">
            {t(labels.visitors)}
          </Text>
        </Row>
      </div>
      {daysOfWeek.map(day => {
        const hours = MOCK_WEEKLY_TRAFFIC[day];
        const total = hours.reduce((sum, n) => sum + n, 0);

        return (
          <div
            key={day}
            className="grid flex-1 gap-x-3 border-b border-border px-4"
            style={{
              gridTemplateColumns: '40px minmax(0, 1fr) 64px',
              paddingBlock: 12,
              minHeight: 56,
            }}
          >
            <Row alignItems="center">
              <Text color="muted" size="sm" weight="semibold">
                {formatDay(day)}
              </Text>
            </Row>
            <div
              className="grid items-end gap-[2px]"
              style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
            >
              {hours.map((count, hour) => (
                <div
                  key={hour}
                  className="flex h-full items-end overflow-hidden rounded-[2px] bg-primary/10"
                >
                  {count > 0 && (
                    <div
                      className="w-full rounded-[2px] bg-primary opacity-70"
                      style={{ height: `${(count / max) * 100}%`, minHeight: 2 }}
                    />
                  )}
                </div>
              ))}
            </div>
            <Row alignItems="center" justifyContent="flex-end">
              <Text weight="bold" size="sm" className="tabular-nums">
                {formatLongNumber(total)}
              </Text>
            </Row>
          </div>
        );
      })}
      <div
        className="grid gap-x-3 px-4 py-2"
        style={{ gridTemplateColumns: '40px minmax(0, 1fr) 64px' }}
        aria-hidden="true"
      >
        <div />
        <div
          className="grid gap-[2px]"
          style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
        >
          {[
            { hour: 0, gridColumn: '1 / span 6' },
            { hour: 6, gridColumn: '7 / span 6' },
            { hour: 12, gridColumn: '13 / span 6' },
            { hour: 18, gridColumn: '19 / span 3' },
            { hour: 23, gridColumn: '22 / span 3', align: 'right' as const },
          ].map(({ hour, gridColumn, align }) => (
            <Text
              key={hour}
              color="muted"
              size="xs"
              align={align}
              wrap="nowrap"
              className={align === 'right' ? 'justify-self-end' : undefined}
              style={{ gridColumn }}
            >
              {formatHour(hour)}
            </Text>
          ))}
        </div>
        <div />
      </div>
    </div>
  );
}

function MockUTMPreview({
  param = 'utm_source',
  limit = 10,
}: {
  param?: string;
  limit?: number | string;
}) {
  const { t, labels } = useMessages();
  const rowLimit = Math.min(Math.max(Number(limit) || 10, 1), 20);
  const values = UTM_VALUES_BY_PARAM[param] ?? UTM_VALUES_BY_PARAM.utm_source;
  const items = useMemo(
    () =>
      values.slice(0, rowLimit).map((utm, index) => ({
        utm,
        views: METRIC_COUNTS[index] ?? 10,
      })),
    [values, rowLimit],
  );
  const total = items.reduce((sum, item) => sum + item.views, 0) || 1;
  const rows = items.map((item, index) => ({
    id: `${item.utm}-${index}`,
    label: item.utm,
    views: item.views,
    percent: (item.views / total) * 100,
  }));
  const chartData = useMemo(
    () => buildUtmChartData(items, t(labels.other)),
    [items, t, labels.other],
  );
  const dimension = getUtmDimension(param);
  const dimensionLabel = dimension ? t(labels[dimension.labelKey]) : param.replace(/^utm_/, '');

  return (
    <Grid columns={{ base: '1fr', md: '1fr 220px' }} gap="4" alignItems="start">
      <DataTable data={rows} getRowId={row => row.id}>
        <DataColumn id="label" label={dimensionLabel} width="minmax(0, 1fr)">
          {row => <Text truncate>{row.label}</Text>}
        </DataColumn>
        <DataColumn id="percent" align="end" width="minmax(0, 110px)">
          {row => <PercentageProgress value={row.percent} />}
        </DataColumn>
        <DataColumn id="views" label={t(labels.views)} align="end" width="72px">
          {row => (
            <Text weight="bold" className="tabular-nums">
              {formatLongNumber(row.views)}
            </Text>
          )}
        </DataColumn>
      </DataTable>
      <Panel minWidth="0" overflow="hidden" padding="4">
        <PieChart type="doughnut" chartData={chartData} height="210px" animationDuration={0} />
      </Panel>
    </Grid>
  );
}

function MockEventPropertiesPreview({
  eventName,
  propertyName,
  limit = 10,
}: {
  eventName?: string;
  propertyName?: string;
  limit?: number | string;
}) {
  const { t, labels } = useMessages();
  const rowLimit = Math.min(Math.max(Number(limit) || 10, 1), 20);
  const sampleValues = [
    'Pro plan',
    'Starter',
    'Enterprise',
    'Free trial',
    'Team',
    'Annual',
    'Monthly',
    'Business',
    'Growth',
    'Hobby',
    'Agency',
    'Scale',
    'Education',
    'Nonprofit',
    'Custom',
    'Add-on',
    'Usage-based',
    'Legacy',
    'Beta',
    'Partner',
  ];
  const rows = useMemo(
    () => buildMockMetricRows(sampleValues, Math.min(rowLimit, sampleValues.length)),
    [rowLimit],
  );

  const chartData = useMemo(
    () => ({
      labels: rows.map(({ label }) => label),
      datasets: [
        {
          data: rows.map(({ count }) => count),
          backgroundColor: rows.map((_, index) => CHART_COLORS[index % CHART_COLORS.length]),
          borderWidth: 0,
        },
      ],
    }),
    [rows],
  );

  const tableTitle = propertyName
    ? eventName
      ? `${eventName} · ${propertyName}`
      : propertyName
    : t(labels.property);

  return (
    <Grid columns={{ base: '1fr', md: '1fr 220px' }} gap="4" alignItems="start">
      <DataTable data={rows} getRowId={(row, index) => `${row.label}-${index}`}>
        <DataColumn id="label" label={tableTitle} width="minmax(0, 1fr)">
          {row => (
            <Row alignItems="center" minWidth="0">
              <Text truncate>{row.label}</Text>
            </Row>
          )}
        </DataColumn>
        <DataColumn id="percent" align="end" width="minmax(0, 136px)">
          {row => <PercentageProgress value={row.percent} />}
        </DataColumn>
        <DataColumn id="count" label={t(labels.count)} align="end" width="88px">
          {row => (
            <Row
              alignItems="center"
              justifyContent="flex-end"
              border="left"
              borderColor="input"
              paddingLeft="3"
              width="100%"
            >
              <Text weight="bold" className="tabular-nums">
                {formatLongNumber(row.count)}
              </Text>
            </Row>
          )}
        </DataColumn>
      </DataTable>
      <Panel minWidth="0" overflow="hidden" padding="4">
        <PieChart type="doughnut" chartData={chartData} height="210px" animationDuration={0} />
      </Panel>
    </Grid>
  );
}

function MockRevenueChartPreview({ currency = DEFAULT_CURRENCY }: { currency?: string }) {
  const { dateLocale } = useLocale();
  const { data, minDate, maxDate } = useMemo(() => {
    const end = startOfDay(new Date());
    const start = subDays(end, MOCK_REVENUE_SERIES.length - 1);

    return {
      data: MOCK_REVENUE_SERIES.map((y, index) => ({
        x: 'Orders',
        t: formatDate(addDays(start, index), DATE_FORMATS.day, dateLocale),
        y,
        count: Math.round(y / 64),
      })),
      minDate: start,
      maxDate: end,
    };
  }, [dateLocale]);

  return (
    <RevenueChart
      data={data}
      unit="day"
      minDate={minDate}
      maxDate={maxDate}
      currency={currency}
      allowBarDrill={false}
    />
  );
}

function MockComponentBody({
  config,
  entityType,
  reportLabel,
}: {
  config: BoardComponentConfig;
  entityType?: string;
  reportLabel?: string;
}) {
  const { t, labels } = useMessages();
  const { colors } = useThemeColors();
  const props = config.props ?? {};

  switch (config.type) {
    case 'WebsiteMetricsBar':
      return <MockMetricsBarPreview entityType={entityType} />;
    case 'EventsMetricsBar':
      return <MockEventsMetricsBarPreview />;
    case 'WebsiteChart':
      return <MockVisitorsChartPreview />;
    case 'MetricsTable':
      return <MockMetricsTablePreview type={props.type} limit={props.limit} />;
    case 'WorldMap':
      return (
        <Box width="100%" style={{ maxWidth: 680, margin: '0 auto' }}>
          <WorldMap data={MOCK_WORLD_MAP_DATA} />
        </Box>
      );
    case 'WeeklyTraffic':
      return <MockWeeklyTrafficPreview />;
    case 'EventsChart':
      return <MockEventsChartPreview />;
    case 'EventProperties':
      return (
        <MockEventPropertiesPreview
          eventName={props.eventName}
          propertyName={props.propertyName}
          limit={props.limit}
        />
      );
    case 'Goal':
      return (
        <Goal
          id="preview-goal"
          name={reportLabel || 'Signup conversion'}
          type="goal"
          parameters={{ name: 'Signup conversion', type: 'path', value: '/signup' }}
          websiteId=""
          startDate={subDays(new Date(), 30)}
          endDate={new Date()}
          allowEdit={false}
          stats={{ num: 642, total: 2480 }}
        />
      );
    case 'Funnel':
      return (
        <Funnel
          id="preview-funnel"
          name={reportLabel || 'Onboarding funnel'}
          type="funnel"
          parameters={{ strict: false, steps: MOCK_FUNNEL_STATS }}
          websiteId=""
          allowEdit={false}
          stats={MOCK_FUNNEL_STATS}
          times={MOCK_FUNNEL_TIMES}
        />
      );
    case 'UTM':
      return <MockUTMPreview param={props.param} limit={props.limit} />;
    case 'RealtimeActiveUsers':
      return (
        <Column alignItems="center" justifyContent="center" paddingY="8" gap="2">
          <Text size="6xl" weight="bold" className="tabular-nums">
            128
          </Text>
          <Row alignItems="center" gap="2">
            <Box
              width="8px"
              height="8px"
              borderRadius="full"
              style={{ backgroundColor: colors.chart.visitors.borderColor }}
            />
            <Text size="sm" color="muted">
              {t(labels.online)}
            </Text>
          </Row>
        </Column>
      );
    case 'RevenueMetricsBar':
      return (
        <RevenueMetricsBar
          currency={props.currency || DEFAULT_CURRENCY}
          data={{
            sum: 28450,
            count: 412,
            average: 69.05,
            unique_count: 348,
            arpu: 4.82,
            comparison: {
              sum: 24100,
              count: 365,
              average: 66.03,
              unique_count: 310,
              arpu: 4.25,
            },
          }}
        />
      );
    case 'RevenueChart':
      return <MockRevenueChartPreview currency={props.currency || DEFAULT_CURRENCY} />;
    case 'RevenueMetricsTable':
      return (
        <MockMetricsTablePreview
          type={props.type || 'referrer'}
          limit={6}
          metric={t(labels.revenue)}
          formatCount={n => formatLongCurrency(n * 12, props.currency || DEFAULT_CURRENCY)}
        />
      );
    case 'TextBlock':
      return props.text ? (
        <TextBlock text={props.text} />
      ) : (
        <Text color="muted" size="sm">
          Enter text below to preview how it will appear on your board.
        </Text>
      );
    default:
      return (
        <Column alignItems="center" justifyContent="center" paddingY="8">
          <Text color="muted">Preview unavailable</Text>
        </Column>
      );
  }
}

export function BoardComponentPreview({
  config,
  title,
  description,
  entityType,
  reportLabel,
  fallbackTitle,
}: {
  config: BoardComponentConfig;
  title?: string;
  description?: string;
  entityType?: string;
  reportLabel?: string;
  fallbackTitle?: string;
}) {
  const displayTitle = title?.trim() || fallbackTitle;

  return (
    <Column padding="4" gap="2" width="100%" style={{ minWidth: 0 }}>
      <BoardColumnHeader
        title={displayTitle}
        titleColor={title?.trim() ? undefined : 'muted'}
        description={description?.trim() ? description : undefined}
      />
      <Box
        width="100%"
        style={{ minWidth: 0, pointerEvents: config.type === 'WorldMap' ? 'auto' : undefined }}
      >
        <BoardComponentSurface type={config.type}>
          <MockComponentBody config={config} entityType={entityType} reportLabel={reportLabel} />
        </BoardComponentSurface>
      </Box>
    </Column>
  );
}
