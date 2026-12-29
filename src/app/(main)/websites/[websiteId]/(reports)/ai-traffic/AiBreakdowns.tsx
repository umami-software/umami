import { Column, cn, DataColumn, DataTable, Heading, Icon, Row, Text } from '@umami/react-zen';
import type {
  AiTrafficReport,
  AiTrafficRow,
} from '@/app/api/websites/[websiteId]/ai-traffic/schema';
import { GridRow } from '@/components/common/GridRow';
import { PercentageProgress } from '@/components/common/PercentageBar';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useMessages, useMobile } from '@/components/hooks';
import { ArrowRight } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { formatLongNumber } from '@/lib/format';

const LIMIT = 10;

export function AiBreakdowns({ report }: { report: AiTrafficReport }) {
  const { t, labels } = useMessages();
  const metrics = {
    total: report.summary.visits,
    showConversions: report.summary.conversions !== undefined,
  };

  return (
    <>
      <GridRow layout="two">
        <Breakdown
          title={t('aiTraffic.providers')}
          label={t('aiTraffic.provider')}
          rows={report.providers}
          showIcon
          {...metrics}
        />
        <Breakdown
          title={t('aiTraffic.pages')}
          label={t(labels.path)}
          rows={report.pages}
          truncated={report.truncated}
          {...metrics}
        />
      </GridRow>
      <GridRow layout="two">
        <Breakdown
          title={t(labels.channels)}
          label={t(labels.channel)}
          rows={report.channels}
          translate
          {...metrics}
        />
        <Breakdown
          title={t('aiTraffic.methods')}
          label={t('aiTraffic.evidence')}
          rows={report.methods}
          translate
          {...metrics}
        />
      </GridRow>
    </>
  );
}

function Breakdown({
  title,
  label,
  rows,
  total,
  showConversions,
  showIcon,
  translate,
  truncated,
}: {
  title: string;
  label: string;
  rows: AiTrafficRow[];
  total: number;
  showConversions: boolean;
  showIcon?: boolean;
  translate?: boolean;
  truncated?: boolean;
}) {
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();
  const more = rows.length > LIMIT;

  const table = (expanded: boolean) => (
    <DataTable
      data={expanded ? rows : rows.slice(0, LIMIT)}
      getRowId={(row: AiTrafficRow) => row.name}
      className={cn(
        'flex-1 content-start',
        more && !expanded && 'rounded-b-none',
        // On a phone the columns narrow to fit the screen instead of scrolling sideways.
        showConversions && !isPhone && 'min-w-[440px]',
      )}
    >
      <DataColumn id="name" label={label} width="minmax(0, 1fr)">
        {(row: AiTrafficRow) => {
          const name = translate ? t(`aiTraffic.${row.name}`) : row.name;
          return (
            <Row alignItems="center" gap="3" minWidth="0">
              {showIcon && <TypeIcon type="ai" value={row.name} />}
              <Text truncate title={name}>
                {name}
              </Text>
            </Row>
          );
        }}
      </DataColumn>
      <DataColumn id="share" width={isPhone ? 'auto' : 'minmax(0, 136px)'} align="end">
        {(row: AiTrafficRow) => (
          <PercentageProgress value={(row.visits / total) * 100} showBar={!isPhone} />
        )}
      </DataColumn>
      <DataColumn
        id="visits"
        label={t(labels.visits)}
        width={isPhone ? '72px' : '88px'}
        align="end"
      >
        {(row: AiTrafficRow) => (
          <Row
            alignItems="center"
            justifyContent="flex-end"
            border="left"
            borderColor="input"
            paddingLeft="3"
            width="100%"
          >
            <Text weight="bold" className="tabular-nums" title={String(row.visits)}>
              {formatLongNumber(row.visits)}
            </Text>
          </Row>
        )}
      </DataColumn>
      {showConversions && (
        <DataColumn id="conversions" label={t(labels.conversions)} width="110px" align="end">
          {(row: AiTrafficRow) => formatLongNumber(row.conversions)}
        </DataColumn>
      )}
    </DataTable>
  );

  return (
    <Column minWidth="0" gap="2">
      <Heading size="base">{title}</Heading>
      <Column
        flexGrow="1"
        className="[&>[data-slot=table-container]]:flex [&>[data-slot=table-container]]:flex-1 [&>[data-slot=table-container]]:flex-col"
      >
        {table(false)}
        {more && (
          <Row
            data-slot="data-table-footer"
            justifyContent="flex-end"
            paddingX="2"
            paddingY="1"
            className="rounded-b-lg border border-t-0 border-default bg-card"
          >
            <DialogButton
              variant="ghost"
              size="sm"
              width="800px"
              title={title}
              label={
                <Row alignItems="center" gap="2">
                  <Text>{t(labels.more)}</Text>
                  <Icon>
                    <ArrowRight />
                  </Icon>
                </Row>
              }
            >
              {() => (
                <Column gap>
                  {truncated && <Text color="muted">{t('aiTraffic.limit')}</Text>}
                  {table(true)}
                </Column>
              )}
            </DialogButton>
          </Row>
        )}
      </Column>
    </Column>
  );
}
