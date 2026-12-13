'use client';
import { Column, Heading } from '@umami/react-zen';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useGoogleAdsQuery } from '@/components/hooks';
import type { GoogleAdsMetric } from '../format';
import { GoogleAdsConversionsTable } from '../GoogleAdsConversionsTable';
import {
  GoogleAdsChartPanel,
  GoogleAdsGate,
  GoogleAdsMetricCards,
  GoogleAdsShell,
  useGoogleAdsDailyQuery,
  useGoogleAdsDateRange,
} from '../GoogleAdsShell';

const CONVERSION_METRICS: GoogleAdsMetric[] = [
  'conversions',
  'conversionsValue',
  'costPerConversion',
  'conversionRate',
  'roas',
];

const BREAKDOWN_METRICS = new Set<GoogleAdsMetric>(['conversions', 'conversionsValue']);

export function GoogleAdsConversionsPage({ websiteId }: { websiteId: string }) {
  return (
    <GoogleAdsGate>
      <GoogleAdsConversionsReport websiteId={websiteId} />
    </GoogleAdsGate>
  );
}

function GoogleAdsConversionsReport({ websiteId }: { websiteId: string }) {
  const t = useTranslations('ads');
  const dateRange = useGoogleAdsDateRange();
  const { daily, previousRows, currency } = useGoogleAdsDailyQuery(websiteId, dateRange);
  const conversionActionDaily = useGoogleAdsQuery(
    {
      websiteId,
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      dimension: 'conversion_action_date',
      limit: 1000,
    },
    { enabled: !dateRange.isRangeTooLong },
  );
  const [metric, setMetric] = useState<GoogleAdsMetric>('conversions');
  const isBreakdownMetric = BREAKDOWN_METRICS.has(metric);

  return (
    <GoogleAdsShell
      websiteId={websiteId}
      error={daily.error}
      isRangeTooLong={dateRange.isRangeTooLong}
      sections={
        <Column gap="2">
          <Heading size="base">{t('conversionActions')}</Heading>
          <GoogleAdsConversionsTable
            websiteId={websiteId}
            startDate={dateRange.startDate}
            endDate={dateRange.endDate}
          />
        </Column>
      }
    >
      <GoogleAdsChartPanel
        metrics={
          <GoogleAdsMetricCards
            metrics={CONVERSION_METRICS}
            rows={daily.data?.rows}
            previousRows={previousRows}
            currency={currency}
            selected={metric}
            onSelect={setMetric}
            isLoading={daily.isLoading}
            error={daily.error}
            showComparison={dateRange.canCompare}
          />
        }
        data={daily.data}
        seriesRows={isBreakdownMetric ? conversionActionDaily.data?.rows : undefined}
        isLoading={daily.isLoading || (isBreakdownMetric && conversionActionDaily.isLoading)}
        error={daily.error}
        metric={metric}
        currency={currency}
        minDate={dateRange.startDate}
        maxDate={dateRange.endDate}
        unit={dateRange.unit}
      />
    </GoogleAdsShell>
  );
}
