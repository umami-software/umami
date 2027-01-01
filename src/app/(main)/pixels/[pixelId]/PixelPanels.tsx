import { Column, Grid, Heading, Row } from '@umami/react-zen';
import { GridRow, SECTION_GAP } from '@/components/common/GridRow';
import { Panel } from '@/components/common/Panel';
import { ToggleTabs } from '@/components/common/ToggleTabs';
import { useMessages } from '@/components/hooks';
import { MetricsTable } from '@/components/metrics/MetricsTable';
import { WorldMap } from '@/components/metrics/WorldMap';

export function PixelPanels({ pixelId }: { pixelId: string }) {
  const { t, labels } = useMessages();
  const tableProps = {
    websiteId: pixelId,
    limit: 10,
    allowDownload: false,
    showMore: true,
    metric: t(labels.visitors),
  };
  const rowProps = { minHeight: 570 };

  return (
    <Grid gap={SECTION_GAP}>
      <GridRow layout="two" {...rowProps}>
        <Column>
          <ToggleTabs
            title={t(labels.sources)}
            items={[
              {
                id: 'referrer',
                label: t(labels.referrers),
                content: <MetricsTable type="referrer" title={t(labels.domain)} {...tableProps} />,
              },
              {
                id: 'channel',
                label: t(labels.channels),
                content: <MetricsTable type="channel" title={t(labels.type)} {...tableProps} />,
              },
            ]}
          />
        </Column>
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
      </GridRow>
      <GridRow layout="two" {...rowProps}>
        <Column gap="2">
          {/* As tall as the Location heading's toggle, so the map and the location card line up. */}
          <Row alignItems="center" style={{ minHeight: 32 }}>
            <Heading size="base">{t(labels.map)}</Heading>
          </Row>
          <Panel paddingX="0" paddingY="0" flexGrow="1">
            <WorldMap websiteId={pixelId} />
          </Panel>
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
    </Grid>
  );
}
