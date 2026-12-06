import { Column, Grid, Heading, Row } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { GridRow, SECTION_GAP } from '@/components/common/GridRow';
import { Panel } from '@/components/common/Panel';
import { ToggleTabs } from '@/components/common/ToggleTabs';
import { useMessages } from '@/components/hooks';
import { MetricsTable } from '@/components/metrics/MetricsTable';
import { WeeklyTrafficChart } from '@/components/metrics/WeeklyTrafficChart';
import { WorldMap } from '@/components/metrics/WorldMap';

export function WebsitePanels({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const tableProps = {
    websiteId,
    limit: 10,
    allowDownload: false,
    showMore: true,
    metric: t(labels.visitors),
  };

  return (
    <Grid gap={SECTION_GAP}>
      <GridRow layout="two" sections>
        <Column>
          <ToggleTabs
            title={t(labels.pages)}
            items={[
              {
                id: 'path',
                label: t(labels.path),
                content: <MetricsTable type="path" title={t(labels.path)} {...tableProps} />,
              },
              {
                id: 'fullPath',
                label: t(labels.url),
                content: <MetricsTable type="fullPath" title={t(labels.url)} {...tableProps} />,
              },
              {
                id: 'entry',
                label: t(labels.entry),
                content: <MetricsTable type="entry" title={t(labels.path)} {...tableProps} />,
              },
              {
                id: 'exit',
                label: t(labels.exit),
                content: <MetricsTable type="exit" title={t(labels.path)} {...tableProps} />,
              },
            ]}
          />
        </Column>
        <Column>
          <ToggleTabs
            title={t(labels.sources)}
            items={[
              {
                id: 'referrer',
                label: t(labels.referrers),
                content: (
                  <MetricsTable type="referrer" title={t(labels.referrer)} {...tableProps} />
                ),
              },
              {
                id: 'channel',
                label: t(labels.channels),
                content: <MetricsTable type="channel" title={t(labels.channel)} {...tableProps} />,
              },
            ]}
          />
        </Column>
      </GridRow>

      <GridRow layout="two" sections>
        <Column>
          <ToggleTabs
            title={t(labels.environment)}
            items={[
              {
                id: 'browser',
                label: t(labels.browsers),
                content: <MetricsTable type="browser" title={t(labels.browser)} {...tableProps} />,
              },
              {
                id: 'os',
                label: t(labels.os),
                content: <MetricsTable type="os" title={t(labels.os)} {...tableProps} />,
              },
              {
                id: 'device',
                label: t(labels.devices),
                content: <MetricsTable type="device" title={t(labels.device)} {...tableProps} />,
              },
            ]}
          />
        </Column>

        <Column>
          <ToggleTabs
            title={t(labels.location)}
            items={[
              {
                id: 'country',
                label: t(labels.countries),
                content: <MetricsTable type="country" title={t(labels.country)} {...tableProps} />,
              },
              {
                id: 'region',
                label: t(labels.regions),
                content: <MetricsTable type="region" title={t(labels.region)} {...tableProps} />,
              },
              {
                id: 'city',
                label: t(labels.cities),
                content: <MetricsTable type="city" title={t(labels.city)} {...tableProps} />,
              },
            ]}
          />
        </Column>
      </GridRow>

      <GridRow layout="two" sections>
        <Column gap="2">
          {/* As tall as the Traffic heading's toggle, so the map and the traffic card line up. */}
          <Row alignItems="center" style={{ minHeight: 32 }}>
            <Heading size="base">{t(labels.map)}</Heading>
          </Row>
          <Panel paddingX="0" paddingY="0" flexGrow="1">
            <WorldMap websiteId={websiteId} />
          </Panel>
        </Column>

        {/* Stretches to the height of the map beside it. */}
        <Column>
          <ToggleTabs
            title={t(labels.traffic)}
            style={{ height: '100%' }}
            items={[
              {
                id: 'visitors',
                label: t(labels.visitors),
                content: (
                  <TrafficContainer>
                    <WeeklyTrafficChart websiteId={websiteId} type="visitors" />
                  </TrafficContainer>
                ),
              },
              {
                id: 'views',
                label: t(labels.views),
                content: (
                  <TrafficContainer>
                    <WeeklyTrafficChart websiteId={websiteId} type="views" />
                  </TrafficContainer>
                ),
              },
            ]}
          />
        </Column>
      </GridRow>
    </Grid>
  );
}

// Same frame as the metric tables (DataTable), so the panels in a row line up.
function TrafficContainer({ children }: { children: ReactNode }) {
  return (
    <Column height="100%" className="overflow-hidden rounded-lg border border-border bg-card">
      {children}
    </Column>
  );
}
