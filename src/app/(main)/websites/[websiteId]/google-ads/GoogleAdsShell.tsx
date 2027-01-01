'use client';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Column, Loading } from '@umami/react-zen';
import { differenceInCalendarDays, format } from 'date-fns';
import { useTranslations } from 'next-intl';
import { Fragment, type ReactNode, useEffect, useMemo } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { SECTION_GAP } from '@/components/common/GridRow';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { BlockSkeleton } from '@/components/common/LoadingSkeletons';
import { Panel } from '@/components/common/Panel';
import {
  type GoogleAdsData,
  type GoogleAdsQueryError,
  type GoogleAdsRow,
  useChartType,
  useDateRange,
  useGoogleAdsQuery,
  useLocale,
  useMessages,
  useNavigation,
  useSubscription,
  useTimezone,
  useWebsite,
} from '@/components/hooks';
import { Megaphone } from '@/components/icons';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { MetricsChartPanel } from '@/components/metrics/MetricsChartPanel';
import { AdsConnectionSelect } from './AdsConnectionSelect';
import {
  formatMetric,
  GOOGLE_ADS_METRICS,
  type GoogleAdsMetric,
  isLowerBetter,
  NO_VALUE,
  sumRows,
} from './format';
import { GoogleAdsChart } from './GoogleAdsChart';

const INTEGRATIONS_URL = `${process.env.cloudUrl || ''}/settings/integrations`;

// Cloud rejects longer ranges. Narrowing the range here instead would show a lower total
// spend under a date filter that still says "All time".
const MAX_RANGE_DAYS = 731;

const TOOLTIPS: Partial<Record<GoogleAdsMetric, 'conversionsTooltip' | 'roasTooltip'>> = {
  conversions: 'conversionsTooltip',
  roas: 'roasTooltip',
};

type SetupProblem = 'notConnected' | 'accountNotSet' | 'reconnect' | 'accountAccess';

/**
 * Setup problems the customer fixes in Cloud settings, not by retrying. Anything else falls
 * through to the regular error display.
 */
function getSetupProblem(error?: GoogleAdsQueryError | null): SetupProblem | null {
  switch (error?.code) {
    case 'not_connected':
      return 'notConnected';
    case 'account_not_set':
    case 'manager_account':
      return 'accountNotSet';
    case 'authentication':
      return 'reconnect';
    case 'permission':
      return 'accountAccess';
    default:
      return null;
  }
}

export function useGoogleAdsDateRange() {
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate: rangeStart, endDate: rangeEnd, unit },
    dateCompare,
    hasComparison,
    isAllTime,
  } = useDateRange({ timezone });

  // Google reports whole days, so the page works in calendar days. useDateRange returns new
  // Date objects on every render (and relative ranges move with the clock), so keying the
  // dates on the day keeps the chart from redrawing on unrelated re-renders, such as the
  // subscription refetch that runs when the window regains focus.
  const startDay = format(rangeStart, 'yyyy-MM-dd');
  const endDay = format(rangeEnd, 'yyyy-MM-dd');
  const startDate = useMemo(() => new Date(`${startDay}T00:00:00`), [startDay]);
  const endDate = useMemo(() => new Date(`${endDay}T23:59:59.999`), [endDay]);
  const isRangeTooLong = differenceInCalendarDays(endDate, startDate) > MAX_RANGE_DAYS;
  const canCompare = !isRangeTooLong && !isAllTime && hasComparison;

  return { startDate, endDate, unit, dateCompare, isRangeTooLong, canCompare };
}

export function useGoogleAdsDailyQuery(
  websiteId: string,
  {
    startDate,
    endDate,
    dateCompare,
    isRangeTooLong,
    canCompare,
  }: ReturnType<typeof useGoogleAdsDateRange>,
) {
  // One row per day drives both the totals and the charts.
  const daily = useGoogleAdsQuery(
    {
      websiteId,
      startDate,
      endDate,
      dimension: 'date',
      limit: 1000,
    },
    { enabled: !isRangeTooLong },
  );

  // The comparison period only feeds the change shown on each card. If it fails, the cards
  // simply show no change.
  const previous = useGoogleAdsQuery(
    {
      websiteId,
      startDate: dateCompare.startDate,
      endDate: dateCompare.endDate,
      dimension: 'date',
      limit: 1000,
    },
    { enabled: canCompare },
  );

  const previousRows = canCompare ? previous.data?.rows : undefined;
  const currency = daily.data?.currencyCode ?? null;

  return { daily, previous, previousRows, currency };
}

/**
 * Checks the website's subscription and resets report state when the selected ad account changes.
 */
export function GoogleAdsGate({ children }: { children: ReactNode }) {
  const website = useWebsite();
  const {
    query: { connection },
  } = useNavigation();
  const { hasFeature, cloudMode, isLoading } = useSubscription(website?.teamId);
  const isAllowed = !cloudMode || hasFeature('googleAds');

  if (isLoading) {
    return <Loading placement="absolute" />;
  }

  if (!isAllowed) {
    return <UpgradePlaceholder />;
  }

  // Filters, tabs and table state belong to one ad account; switching starts afresh.
  return <Fragment key={connection ?? ''}>{children}</Fragment>;
}

/**
 * Shared frame for every Ads subpage: controls, ad account picker, setup/range placeholders,
 * primary content grouped tightly under the controls, and titled sections separated by SECTION_GAP.
 */
export function GoogleAdsShell({
  websiteId,
  error,
  isRangeTooLong,
  children,
  sections,
}: {
  websiteId: string;
  error?: GoogleAdsQueryError | null;
  isRangeTooLong?: boolean;
  children: ReactNode;
  sections?: ReactNode;
}) {
  const t = useTranslations('ads');
  const queryClient = useQueryClient();
  const {
    router,
    query: { connection },
    updateParams,
  } = useNavigation();

  // The chosen account was disconnected since the account list was read: report on the
  // default instead, and re-read the list so the dropdown drops it too.
  const isChosenGone = !!connection && error?.code === 'not_connected';
  useEffect(() => {
    if (isChosenGone) {
      queryClient.invalidateQueries({ queryKey: ['ads-connections', { websiteId }] });
      router.replace(updateParams({ connection: undefined }));
    }
  }, [isChosenGone]);

  const setupProblem = getSetupProblem(error);
  let placeholder: ReactNode = null;

  if (isChosenGone) {
    placeholder = <Loading placement="absolute" />;
  } else if (isRangeTooLong) {
    placeholder = (
      <Panel>
        <EmptyPlaceholder
          icon={<Megaphone />}
          title={t('rangeTooLong')}
          description={t('rangeTooLongDescription')}
        />
      </Panel>
    );
  } else if (error?.code === 'subscription_required') {
    // Cloud enforces the plan too; it wins if the dashboard's view of the plan is stale.
    placeholder = <UpgradePlaceholder />;
  } else if (setupProblem) {
    placeholder = <GoogleAdsPlaceholder problem={setupProblem} />;
  }

  return (
    <Column gap={SECTION_GAP}>
      <Column gap>
        <WebsiteControls websiteId={websiteId} allowFilter={false} />
        <AdsConnectionSelect websiteId={websiteId} />
        {placeholder || children}
      </Column>
      {!placeholder && sections}
    </Column>
  );
}

/** Totals for the range, each a button that puts its metric on the chart below. */
export function GoogleAdsMetricCards({
  metrics,
  rows,
  previousRows,
  currency,
  selected,
  onSelect,
  isLoading,
  error,
  showComparison = false,
}: {
  metrics: GoogleAdsMetric[];
  rows?: GoogleAdsRow[];
  /** The comparison period's rows, when there is one to compare with. */
  previousRows?: GoogleAdsRow[];
  currency: string | null;
  selected: GoogleAdsMetric;
  onSelect: (metric: GoogleAdsMetric) => void;
  isLoading?: boolean;
  error?: GoogleAdsQueryError | null;
  showComparison?: boolean;
}) {
  const t = useTranslations('ads');
  const { locale } = useLocale();

  if (error && !isLoading) {
    return <ErrorMessage />;
  }

  const totals = rows ? sumRows(rows) : null;
  const previousTotals = previousRows ? sumRows(previousRows) : null;

  return (
    <MetricsBar aria-busy={isLoading}>
      {metrics.map(metric => {
        const { label, get } = GOOGLE_ADS_METRICS[metric];
        const value = totals ? get(totals) : null;
        const previous = previousTotals ? get(previousTotals) : null;
        // A change needs a value on both sides; a missing ratio is not a zero.
        const hasChange = value !== null && previous !== null;
        const tooltip = TOOLTIPS[metric];

        return (
          <MetricCard
            key={metric}
            label={t(label)}
            tooltip={tooltip && t(tooltip)}
            value={value ?? 0}
            formatValue={
              value === null
                ? () => NO_VALUE
                : (n: number) => formatMetric(metric, n, currency, locale)
            }
            change={hasChange ? value - previous : 0}
            showChange={isLoading ? showComparison : hasChange}
            reverseColors={isLowerBetter(metric)}
            loading={isLoading}
            onClick={() => onSelect(metric)}
            selected={metric === selected}
          />
        );
      })}
    </MetricsBar>
  );
}

/** The metric cards (passed as `metrics`) and the chart of the selected metric, in one panel. */
export function GoogleAdsChartPanel({
  metrics,
  data,
  seriesRows,
  isLoading,
  error,
  metric,
  currency,
  minDate,
  maxDate,
  unit,
}: {
  metrics?: ReactNode;
  data?: GoogleAdsData;
  seriesRows?: GoogleAdsRow[];
  isLoading: boolean;
  error?: GoogleAdsQueryError | null;
  metric: GoogleAdsMetric;
  currency: string | null;
  minDate: Date;
  maxDate: Date;
  unit: string;
}) {
  const [chartType, handleChartTypeChange] = useChartType();

  return (
    <MetricsChartPanel
      metrics={metrics}
      controls={<ChartTypeToggle value={chartType} onChange={handleChartTypeChange} />}
    >
      <LoadingPanel
        data={data}
        isLoading={isLoading}
        error={error}
        minHeight="400px"
        renderLoading={() => <BlockSkeleton height={400} />}
      >
        {data && (
          <GoogleAdsChart
            rows={data.rows}
            seriesRows={seriesRows}
            metric={metric}
            currency={currency}
            minDate={minDate}
            maxDate={maxDate}
            unit={unit}
            chartType={chartType}
          />
        )}
      </LoadingPanel>
    </MetricsChartPanel>
  );
}

function UpgradePlaceholder() {
  const t = useTranslations('ads');
  const { t: tm, labels, messages } = useMessages();

  return (
    <Panel>
      <EmptyPlaceholder
        icon={<Megaphone />}
        title={tm(messages.upgradeRequired, { plan: 'Pro' })}
        description={t('description')}
      >
        <Button onClick={() => window.open(`${process.env.cloudUrl}/settings/billing`, '_blank')}>
          {tm(labels.upgrade)}
        </Button>
      </EmptyPlaceholder>
    </Panel>
  );
}

function GoogleAdsPlaceholder({ problem }: { problem: SetupProblem }) {
  const t = useTranslations('ads');

  return (
    <Panel>
      <EmptyPlaceholder
        icon={<Megaphone />}
        title={t(problem)}
        description={t(`${problem}Description`)}
      >
        <Button onClick={() => window.open(INTEGRATIONS_URL, '_blank')}>
          {t('manageIntegrations')}
        </Button>
      </EmptyPlaceholder>
    </Panel>
  );
}
