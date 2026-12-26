'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { LoadingRowsProvider, useGoogleAdsQuery } from '@/components/hooks';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { GoogleAdsGate, GoogleAdsShell, useGoogleAdsDateRange } from '../GoogleAdsShell';
import {
  GOOGLE_ADS_ROW_LIMIT,
  GoogleAdsTable,
  type GoogleAdsTableFilter,
  getDimensionFilterParams,
} from '../GoogleAdsTable';

type CampaignDimension = 'campaign' | 'ad_group' | 'keyword' | 'search_term';

export function GoogleAdsCampaignsPage({ websiteId }: { websiteId: string }) {
  return (
    <GoogleAdsGate>
      <GoogleAdsCampaignsReport websiteId={websiteId} />
    </GoogleAdsGate>
  );
}

function GoogleAdsCampaignsReport({ websiteId }: { websiteId: string }) {
  const t = useTranslations('ads');
  const dateRange = useGoogleAdsDateRange();
  const [dimension, setDimension] = useState<CampaignDimension>('campaign');
  // Set by opening a campaign or ad group; it narrows the levels below it.
  const [filter, setFilter] = useState<GoogleAdsTableFilter | null>(null);

  const { campaignId, adGroupId } = getDimensionFilterParams(dimension, filter);
  const query = useGoogleAdsQuery(
    {
      websiteId,
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      dimension,
      limit: GOOGLE_ADS_ROW_LIMIT,
      campaignId,
      adGroupId,
    },
    { enabled: !dateRange.isRangeTooLong },
  );

  const dimensionItems = [
    { value: 'campaign' as const, label: t('campaigns') },
    { value: 'ad_group' as const, label: t('adGroups') },
    { value: 'keyword' as const, label: t('keywords') },
    { value: 'search_term' as const, label: t('searchTerms') },
  ];

  const handleDrill =
    dimension === 'campaign'
      ? (row: { key: string; name: string }) => {
          setFilter({ type: 'campaign', id: row.key, name: row.name });
          setDimension('ad_group');
        }
      : dimension === 'ad_group'
        ? (row: { key: string; name: string }) => {
            setFilter({ type: 'adGroup', id: row.key, name: row.name });
            setDimension('keyword');
          }
        : undefined;

  return (
    <GoogleAdsShell
      websiteId={websiteId}
      error={query.error}
      isRangeTooLong={dateRange.isRangeTooLong}
    >
      <LoadingRowsProvider>
        <GoogleAdsTable
          key={dimension}
          websiteId={websiteId}
          startDate={dateRange.startDate}
          endDate={dateRange.endDate}
          dimension={dimension}
          filter={filter}
          onClearFilter={() => setFilter(null)}
          onDrill={handleDrill}
          query={query}
          renderControls={() => (
            <SegmentedControl<CampaignDimension>
              value={dimension}
              onChange={setDimension}
              items={dimensionItems}
              aria-label={t('campaigns')}
            />
          )}
        />
      </LoadingRowsProvider>
    </GoogleAdsShell>
  );
}
