'use client';
import { Column, Heading, Row } from '@umami/react-zen';
import { useMemo } from 'react';
import { firstBy } from 'thenby';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { GridRow, SECTION_GAP } from '@/components/common/GridRow';
import { Panel } from '@/components/common/Panel';
import { useChartType, useMessages, useRealtimeQuery } from '@/components/hooks';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { RealtimeChart } from '@/components/metrics/RealtimeChart';
import { WorldMap } from '@/components/metrics/WorldMap';
import { percentFilter } from '@/lib/filters';
import { RealtimeCountries } from './RealtimeCountries';
import { RealtimeHeader } from './RealtimeHeader';
import { RealtimeLog } from './RealtimeLog';
import { RealtimePaths } from './RealtimePaths';
import { RealtimeReferrers } from './RealtimeReferrers';

export function RealtimePage({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { data, isLoading, error } = useRealtimeQuery(websiteId);
  const [chartType, handleChartTypeChange] = useChartType();

  const countries = useMemo(() => {
    const raw = data?.countries || {};

    return percentFilter(
      Object.keys(raw)
        .map(key => ({ x: key, y: raw[key] }))
        .sort(firstBy('y', -1)),
    );
  }, [data]);

  if (error && !isLoading) {
    return <ErrorMessage />;
  }

  return (
    <Column gap={SECTION_GAP}>
      <Column gap>
        <RealtimeHeader data={data} loading={isLoading} />
        <Panel minHeight="520px">
          <Row justifyContent="end" alignItems="center">
            <ChartTypeToggle value={chartType} onChange={handleChartTypeChange} />
          </Row>
          <RealtimeChart data={data} unit="minute" chartType={chartType} loading={isLoading} />
        </Panel>
      </Column>
      <RealtimeLog data={data} loading={isLoading} />
      <GridRow layout="two" sections>
        <Column gap="2">
          <Heading size="base">{t(labels.pages)}</Heading>
          <RealtimePaths data={data} loading={isLoading} />
        </Column>
        <Column gap="2">
          <Heading size="base">{t(labels.referrers)}</Heading>
          <RealtimeReferrers data={data} loading={isLoading} />
        </Column>
      </GridRow>
      <GridRow layout="two" sections>
        <Column gap="2">
          <Heading size="base">{t(labels.countries)}</Heading>
          <RealtimeCountries data={countries} loading={isLoading} />
        </Column>
        <Column gap="2">
          <Heading size="base">{t(labels.map)}</Heading>
          <Panel paddingX="0" paddingY="0" flexGrow="1">
            <WorldMap data={countries} />
          </Panel>
        </Column>
      </GridRow>
    </Column>
  );
}
