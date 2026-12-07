'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ToggleTabs } from '@/components/common/ToggleTabs';
import { useMessages } from '@/components/hooks';
import type { GoogleAdsMetric } from './format';
import {
  GoogleAdsChartPanel,
  GoogleAdsGate,
  GoogleAdsMetricCards,
  GoogleAdsShell,
  useGoogleAdsDailyQuery,
  useGoogleAdsDateRange,
} from './GoogleAdsShell';
import { GoogleAdsTable } from './GoogleAdsTable';

const PERFORMANCE_METRICS: GoogleAdsMetric[] = ['cost', 'clicks', 'impressions', 'ctr', 'cpc'];

export function GoogleAdsPage({ websiteId }: { websiteId: string }) {
  return (
    <GoogleAdsGate>
      <GoogleAdsOverviewReport websiteId={websiteId} />
    </GoogleAdsGate>
  );
}

function GoogleAdsOverviewReport({ websiteId }: { websiteId: string }) {
  const t = useTranslations('ads');
  const { t: tm, labels } = useMessages();
  const dateRange = useGoogleAdsDateRange();
  const { daily, previousRows, currency } = useGoogleAdsDailyQuery(websiteId, dateRange);
  const [metric, setMetric] = useState<GoogleAdsMetric>('cost');

  return (
    <GoogleAdsShell
      websiteId={websiteId}
      error={daily.error}
      isRangeTooLong={dateRange.isRangeTooLong}
      sections={
        <ToggleTabs
          title={tm(labels.breakdown)}
          items={[
            {
              id: 'landing_page',
              label: t('landingPages'),
              content: (
                <GoogleAdsTable
                  websiteId={websiteId}
                  startDate={dateRange.startDate}
                  endDate={dateRange.endDate}
                  dimension="landing_page"
                />
              ),
            },
            {
              id: 'device',
              label: t('devices'),
              content: (
                <GoogleAdsTable
                  websiteId={websiteId}
                  startDate={dateRange.startDate}
                  endDate={dateRange.endDate}
                  dimension="device"
                  allowSearch={false}
                />
              ),
            },
            {
              id: 'network',
              label: t('networks'),
              content: (
                <GoogleAdsTable
                  websiteId={websiteId}
                  startDate={dateRange.startDate}
                  endDate={dateRange.endDate}
                  dimension="network"
                  allowSearch={false}
                />
              ),
            },
          ]}
        />
      }
    >
      <GoogleAdsChartPanel
        metrics={
          <GoogleAdsMetricCards
            metrics={PERFORMANCE_METRICS}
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
        isLoading={daily.isLoading}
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
