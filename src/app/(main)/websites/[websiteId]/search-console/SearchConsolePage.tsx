'use client';
import {
  Button,
  Column,
  Heading,
  ListItem,
  Loading,
  Select,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from '@umami/react-zen';
import { format } from 'date-fns';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { GridRow } from '@/components/common/GridRow';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { Panel } from '@/components/common/Panel';
import {
  type SearchConsoleError,
  useApi,
  useDateRange,
  useMessages,
  useSearchConsoleQuery,
  useSubscription,
  useTimezone,
  useWebsite,
} from '@/components/hooks';
import { Search } from '@/components/icons';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { formatLongNumber } from '@/lib/format';
import { GscConnectButton } from './GscConnectButton';
import { SearchConsoleChart } from './SearchConsoleChart';
import { SearchConsoleTable } from './SearchConsoleTable';

const INTEGRATIONS_URL = `${process.env.cloudUrl || ''}/settings/integrations`;

export function SearchConsolePage({ websiteId }: { websiteId: string }) {
  const website = useWebsite();
  const { hasFeature, cloudMode, isLoading } = useSubscription(website?.teamId);
  const isAllowed = !cloudMode || hasFeature('searchConsole');

  if (isLoading) {
    return <Loading placement="absolute" />;
  }

  if (!isAllowed) {
    return <UpgradePlaceholder />;
  }

  if (!cloudMode) {
    return <SearchConsoleSetup websiteId={websiteId} />;
  }

  return <SearchConsoleReport websiteId={websiteId} cloudMode />;
}

function SearchConsoleSetup({ websiteId }: { websiteId: string }) {
  const t = useTranslations('searchConsole');
  const { get, post, useQuery, useMutation } = useApi();
  const [selectedProperty, setSelectedProperty] = useState('');
  const [changingProperty, setChangingProperty] = useState(false);
  const { data, isLoading, error, refetch } = useQuery<{
    googleEmail: string;
    properties: { siteUrl: string; permissionLevel: string }[];
    selectedProperty: string | null;
  }>({
    queryKey: ['search-console:properties', websiteId],
    queryFn: () => get(`/websites/${websiteId}/search-console/properties`),
    enabled: !!websiteId,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (data) {
      setSelectedProperty(data.selectedProperty || '');
    }
  }, [data]);

  const {
    mutate: saveProperty,
    isPending: isSaving,
    error: saveError,
  } = useMutation({
    mutationFn: () =>
      post(`/websites/${websiteId}/search-console/properties`, {
        propertyUrl: selectedProperty,
      }),
    onSuccess: async () => {
      await refetch();
      setChangingProperty(false);
    },
  });

  const selectedIsValid = !!data?.properties.some(
    property => property.siteUrl === selectedProperty,
  );

  if (data?.selectedProperty && !changingProperty) {
    return (
      <Column gap>
        <SearchConsoleReport websiteId={websiteId} cloudMode={false} />
        <Panel>
          <Column gap>
            <p>Connected Search Console property: {data.selectedProperty}</p>
            <Button variant="secondary" onPress={() => setChangingProperty(true)}>
              Change Search Console property
            </Button>
          </Column>
        </Panel>
      </Column>
    );
  }

  return (
    <Column gap>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />
      <Panel>
        {isLoading ? (
          <Loading placement="absolute" />
        ) : data ? (
          <Column gap>
            <Heading size="2xl">Google Search Console connected</Heading>
            <p>Connected Google account: {data.googleEmail}</p>
            {data.properties.length ? (
              <>
                <p>Select the Search Console property that belongs to this Umami website.</p>
                <Select
                  label="Search Console property"
                  placeholder="Select a property"
                  value={selectedProperty || null}
                  onChange={value => setSelectedProperty(value as string)}
                >
                  {data.properties.map(property => (
                    <ListItem key={property.siteUrl} id={property.siteUrl}>
                      {property.siteUrl} ·{' '}
                      {property.permissionLevel.replaceAll('_', ' ').toLowerCase()}
                    </ListItem>
                  ))}
                </Select>
                <div>
                  <Button
                    variant="primary"
                    isDisabled={
                      !selectedIsValid || isSaving || selectedProperty === data.selectedProperty
                    }
                    onPress={() => saveProperty()}
                  >
                    {isSaving ? 'Saving…' : 'Save property'}
                  </Button>
                  {saveError && <p role="alert">{saveError.message}</p>}
                </div>
                {data.selectedProperty && (
                  <p>Currently linked property: {data.selectedProperty}</p>
                )}
              </>
            ) : (
              <p>
                This Google account does not currently have access to any Search Console
                properties. Add or grant access to a property in Google Search Console, then
                reload this page.
              </p>
            )}
          </Column>
        ) : (
          <EmptyPlaceholder
            icon={<Search />}
            title={error ? 'Unable to load Search Console properties' : t('notConnected')}
            description={error?.message || t('notConnectedDescription')}
          >
            <GscConnectButton websiteId={websiteId} />
          </EmptyPlaceholder>
        )}
      </Panel>
    </Column>
  );
}

function UpgradePlaceholder() {
  const t = useTranslations('searchConsole');
  const { t: tm, labels, messages } = useMessages();

  return (
    <Panel>
      <EmptyPlaceholder
        icon={<Search />}
        title={tm(messages.upgradeRequired, { plan: 'Pro' })}
        description={t('description')}
      >
        <Button
          variant="primary"
          onPress={() => window.open(`${process.env.cloudUrl}/settings/billing`, '_blank')}
        >
          {tm(labels.upgrade)}
        </Button>
      </EmptyPlaceholder>
    </Panel>
  );
}

function SearchConsoleReport({
  websiteId,
  cloudMode,
}: {
  websiteId: string;
  cloudMode: boolean;
}) {
  const t = useTranslations('searchConsole');
  const { t: tm, labels } = useMessages();
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate: rangeStart, endDate: rangeEnd, unit },
  } = useDateRange({ timezone });

  // Google reports whole days, so the page works in calendar days. useDateRange returns new
  // Date objects on every render (and relative ranges move with the clock), so keying the
  // dates on the day keeps the chart from redrawing on unrelated re-renders, such as the
  // subscription refetch that runs when the window regains focus.
  const startDay = format(rangeStart, 'yyyy-MM-dd');
  const endDay = format(rangeEnd, 'yyyy-MM-dd');
  const startDate = useMemo(() => new Date(`${startDay}T00:00:00`), [startDay]);
  const endDate = useMemo(() => new Date(`${endDay}T23:59:59.999`), [endDay]);

  // One row per day drives both the totals and the chart.
  const daily = useSearchConsoleQuery({
    websiteId,
    startDate,
    endDate,
    dimension: 'date',
    limit: 1000,
    cloudMode,
  });

  const setupProblem = getSetupProblem(daily.error);
  // Cloud enforces the plan too; it wins if the dashboard's view of the plan is stale.
  const placeholder =
    daily.error?.code === 'subscription_required' ? (
      <UpgradePlaceholder />
    ) : (
      setupProblem &&
        (cloudMode ? (
          <SearchConsolePlaceholder problem={setupProblem} />
        ) : (
          <Panel>
            <EmptyPlaceholder
              icon={<Search />}
              title={
                setupProblem === 'reconnect'
                  ? 'Reconnect Google Search Console'
                  : setupProblem === 'propertyNotSet'
                    ? 'Select a Search Console property'
                    : 'Connect Google Search Console'
              }
              description={
                setupProblem === 'reconnect'
                  ? 'The Google authorization is no longer valid. Reconnect your Google account to continue.'
                  : 'Complete the Search Console connection for this website to view search performance.'
              }
            >
              <GscConnectButton websiteId={websiteId} />
            </EmptyPlaceholder>
          </Panel>
        ))
    );

  return (
    <Column gap>
      <WebsiteControls websiteId={websiteId} allowFilter={false} />
      {placeholder || (
        <>
          <LoadingPanel
            data={daily.data}
            isLoading={daily.isLoading}
            error={daily.error}
            minHeight="120px"
          >
            {daily.data && <SearchConsoleMetrics rows={daily.data.rows} />}
          </LoadingPanel>
          <Panel>
            <LoadingPanel
              data={daily.data}
              isLoading={daily.isLoading}
              error={daily.error}
              minHeight="400px"
            >
              {daily.data && (
                <SearchConsoleChart
                  rows={daily.data.rows}
                  minDate={startDate}
                  maxDate={endDate}
                  unit={unit}
                />
              )}
            </LoadingPanel>
          </Panel>
          <GridRow layout="two">
            <Panel>
              <Tabs>
                <Heading size="2xl">{t('searches')}</Heading>
                <TabList>
                  <Tab id="query">{t('queries')}</Tab>
                  <Tab id="page">{t('pages')}</Tab>
                </TabList>
                <TabPanel id="query">
                  <SearchConsoleTable
                    websiteId={websiteId}
                    startDate={startDate}
                    endDate={endDate}
                    dimension="query"
                    cloudMode={cloudMode}
                  />
                </TabPanel>
                <TabPanel id="page">
                  <SearchConsoleTable
                    websiteId={websiteId}
                    startDate={startDate}
                    endDate={endDate}
                    dimension="page"
                    cloudMode={cloudMode}
                  />
                </TabPanel>
              </Tabs>
            </Panel>
            <Panel>
              <Tabs>
                <Heading size="2xl">{tm(labels.audience)}</Heading>
                <TabList>
                  <Tab id="country">{t('countries')}</Tab>
                  <Tab id="device">{t('devices')}</Tab>
                </TabList>
                <TabPanel id="country">
                  <SearchConsoleTable
                    websiteId={websiteId}
                    startDate={startDate}
                    endDate={endDate}
                    dimension="country"
                    cloudMode={cloudMode}
                  />
                </TabPanel>
                <TabPanel id="device">
                  <SearchConsoleTable
                    websiteId={websiteId}
                    startDate={startDate}
                    endDate={endDate}
                    dimension="device"
                    cloudMode={cloudMode}
                  />
                </TabPanel>
              </Tabs>
            </Panel>
          </GridRow>
        </>
      )}
    </Column>
  );
}

function SearchConsoleMetrics({
  rows,
}: {
  rows: { clicks: number; impressions: number; position: number }[];
}) {
  const t = useTranslations('searchConsole');
  const clicks = rows.reduce((sum, row) => sum + row.clicks, 0);
  const impressions = rows.reduce((sum, row) => sum + row.impressions, 0);
  // Google's average position is weighted by impressions.
  const position = impressions
    ? rows.reduce((sum, row) => sum + row.position * row.impressions, 0) / impressions
    : 0;
  const ctr = impressions ? clicks / impressions : 0;

  return (
    <MetricsBar>
      <MetricCard value={clicks} label={t('clicks')} formatValue={formatLongNumber} />
      <MetricCard value={impressions} label={t('impressions')} formatValue={formatLongNumber} />
      <MetricCard
        value={ctr}
        label={t('ctr')}
        formatValue={(n: number) => `${(n * 100).toFixed(1)}%`}
      />
      <MetricCard
        value={position}
        label={t('averagePosition')}
        formatValue={(n: number) => (n ? n.toFixed(1) : '-')}
      />
    </MetricsBar>
  );
}

type SetupProblem = 'notConnected' | 'propertyNotSet' | 'reconnect';

/**
 * Setup problems the customer fixes in Cloud settings, not by retrying. Anything else falls
 * through to the regular error display.
 */
function getSetupProblem(error?: SearchConsoleError | null): SetupProblem | null {
  switch (error?.code) {
    case 'not_connected':
      return 'notConnected';
    case 'property_not_set':
      return 'propertyNotSet';
    case 'authentication':
      return 'reconnect';
    default:
      return null;
  }
}

function SearchConsolePlaceholder({ problem }: { problem: SetupProblem }) {
  const t = useTranslations('searchConsole');

  return (
    <Panel>
      <EmptyPlaceholder
        icon={<Search />}
        title={t(problem)}
        description={t(`${problem}Description`)}
      >
        <Button variant="primary" onPress={() => window.open(INTEGRATIONS_URL, '_blank')}>
          {t('manageIntegrations')}
        </Button>
      </EmptyPlaceholder>
    </Panel>
  );
}
