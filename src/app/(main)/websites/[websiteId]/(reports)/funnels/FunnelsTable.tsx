import {
  Badge,
  Column,
  DataColumn,
  DataTable,
  type DataTableProps,
  Icon,
  Row,
  Text,
} from '@umami/react-zen';
import cardStyles from '@/app/(main)/websites/LinkedCard.module.css';
import { FunnelStepsSkeleton, TextSkeleton } from '@/components/common/LoadingSkeletons';
import { Panel } from '@/components/common/Panel';
import { RateBar } from '@/components/common/PercentageBar';
import { TextLink } from '@/components/common/TextLink';
import { type FunnelOverviewItem, useMessages, useShare } from '@/components/hooks';
import { ArrowRight, Eye } from '@/components/icons';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import { Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import { useReportModal } from '../ReportModal';
import { Funnel } from './Funnel';
import { FunnelEditButton } from './FunnelEditButton';
import { formatPercent } from './format';

// At most four placeholder rows or cards while loading.
const MAX_LOADING_ROWS = 4;

export interface FunnelsTableProps extends DataTableProps {
  websiteId: string;
  data?: FunnelOverviewItem[];
}

/**
 * Saved funnels, one per row, with the stats the funnel list endpoint returns alongside each
 * funnel. Each row's name opens the funnel's detail. Card view shows each funnel as it appears on
 * a board.
 */
export function FunnelsTable({ websiteId, data = [], ...props }: FunnelsTableProps) {
  const { t, labels } = useMessages();
  const share = useShare();
  const { getHref } = useReportModal('funnel');

  return (
    <DataTable
      {...props}
      loadingRows={Math.min(props.loadingRows ?? MAX_LOADING_ROWS, MAX_LOADING_ROWS)}
      data={data}
      renderCard={({ id, name, type, parameters, stats, times }: FunnelOverviewItem) => (
        <Panel className={cardStyles.card}>
          <Funnel
            id={id}
            name={name}
            type={type}
            parameters={parameters}
            websiteId={websiteId}
            href={getHref(id)}
            stats={stats ?? undefined}
            times={times ?? undefined}
          />
        </Panel>
      )}
      renderCardSkeleton={() => (
        <Panel>
          <Column gap="6">
            <TextSkeleton title lines={1} />
            <FunnelStepsSkeleton />
          </Column>
        </Panel>
      )}
    >
      <DataColumn id="name" label={t(labels.name)} width="minmax(160px, 1.5fr)">
        {({ id, name, parameters }: any) => (
          <Row alignItems="center" gap="2" minWidth="0">
            <TextLink href={getHref(id)} scroll={false} style={{ minWidth: 0 }}>
              <Text weight="medium" truncate title={name}>
                {name}
              </Text>
            </TextLink>
            {parameters?.strict && <Badge variant="outline">{t(labels.strictOrder)}</Badge>}
          </Row>
        )}
      </DataColumn>
      <DataColumn id="steps" label={t(labels.steps)} width="minmax(0, 2fr)">
        {({ parameters }: any) => <FunnelStepsSummary steps={parameters?.steps ?? []} />}
      </DataColumn>
      <DataColumn id="visitors" label={t(labels.visitors)} align="end" width="140px">
        {({ stats }: FunnelOverviewItem) => <FunnelVisitors stats={stats} />}
      </DataColumn>
      <DataColumn
        id="conversion"
        label={t(labels.conversionRate)}
        align="end"
        width="minmax(200px, 1.5fr)"
      >
        {({ stats }: FunnelOverviewItem) => <FunnelConversion stats={stats} />}
      </DataColumn>
      {!share && (
        <DataColumn id="actions" align="end" width="56px">
          {({ id, name }: any) => <FunnelEditButton websiteId={websiteId} id={id} name={name} />}
        </DataColumn>
      )}
    </DataTable>
  );
}

type FunnelStep = { type: string; value: string };

/**
 * The step count in a circle, then the first and last steps as shaded pills joined by an arrow:
 * those are what a funnel is named after. The full path is in the title.
 */
function FunnelStepsSummary({ steps }: { steps: FunnelStep[] }) {
  if (!steps.length) {
    return null;
  }

  const first = steps[0];
  const last = steps[steps.length - 1];

  return (
    <Row alignItems="center" gap="2" minWidth="0" title={steps.map(step => step.value).join(' → ')}>
      <Row
        border
        backgroundColor="secondary"
        borderRadius="full"
        width="24px"
        height="24px"
        justifyContent="center"
        alignItems="center"
        flexShrink="0"
      >
        <Text size="sm" weight="bold" className={tableStyles.number}>
          {steps.length}
        </Text>
      </Row>
      <FunnelStepPill step={first} />
      {steps.length > 1 && (
        <>
          <Icon size="sm" color="muted" style={{ flexShrink: 0 }}>
            <ArrowRight />
          </Icon>
          <FunnelStepPill step={last} />
        </>
      )}
    </Row>
  );
}

function FunnelStepPill({ step }: { step: FunnelStep }) {
  return (
    <Row
      backgroundColor="secondary"
      borderRadius="full"
      alignItems="center"
      gap="1"
      paddingX="2"
      paddingY="1"
      minWidth="0"
    >
      <Icon size="sm" color="muted" style={{ flexShrink: 0 }}>
        {step.type === 'path' ? <Eye /> : <Lightning />}
      </Icon>
      <Text size="sm" truncate>
        {step.value}
      </Text>
    </Row>
  );
}

function getFunnelTotals(stats: NonNullable<FunnelOverviewItem['stats']>) {
  const first = Number(stats[0]?.visitors) || 0;
  const last = Number(stats[stats.length - 1]?.visitors) || 0;

  return { first, last };
}

function FunnelVisitors({ stats }: { stats: FunnelOverviewItem['stats'] }) {
  if (!stats) {
    return <Text color="muted">-</Text>;
  }

  const { first, last } = getFunnelTotals(stats);

  return (
    <Text wrap="nowrap" className={tableStyles.number} title={`${last} / ${first}`}>
      {`${formatLongNumber(last)} / ${formatLongNumber(first)}`}
    </Text>
  );
}

function FunnelConversion({ stats }: { stats: FunnelOverviewItem['stats'] }) {
  if (!stats) {
    return <Text color="muted">-</Text>;
  }

  const { first, last } = getFunnelTotals(stats);
  const ratio = first ? last / first : 0;

  return <RateBar value={ratio * 100}>{formatPercent(ratio)}</RateBar>;
}
