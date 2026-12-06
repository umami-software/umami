import {
  Column,
  DataColumn,
  DataTable,
  type DataTableProps,
  Icon,
  Row,
  Text,
} from '@umami/react-zen';
import { ProgressSkeleton, TextSkeleton } from '@/components/common/LoadingSkeletons';
import { Panel } from '@/components/common/Panel';
import { RateBar } from '@/components/common/PercentageBar';
import { TextLink } from '@/components/common/TextLink';
import {
  type GoalOverviewItem,
  useDateRange,
  useMessages,
  useNavigation,
  useTimezone,
} from '@/components/hooks';
import { Eye } from '@/components/icons';
import { Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import { formatPercent } from '../funnels/format';
import { useReportModal } from '../ReportModal';
import { Goal } from './Goal';
import { GoalEditButton } from './GoalEditButton';

// Placeholder cards while loading: two rows of two cards.
const MAX_LOADING_ROWS = 4;

export interface GoalsTableProps extends DataTableProps {
  websiteId: string;
  data?: GoalOverviewItem[];
}

/**
 * Saved goals, one per row, with the stats the goal list endpoint returns alongside each goal.
 * Each row's name opens the goal's detail. Card view shows each goal as it appears on a board.
 */
export function GoalsTable({ websiteId, data = [], ...props }: GoalsTableProps) {
  const { t, labels } = useMessages();
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { getHref } = useReportModal('goal');
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate },
  } = useDateRange({ timezone });

  return (
    <DataTable
      {...props}
      loadingRows={Math.min(props.loadingRows ?? MAX_LOADING_ROWS, MAX_LOADING_ROWS)}
      data={data}
      renderCard={({ id, name, type, parameters, stats }: GoalOverviewItem) => (
        <Panel className="group transition-colors duration-150 hover:border-foreground/20 has-[:focus-visible]:border-ring">
          <Goal
            id={id}
            name={name}
            type={type}
            parameters={parameters as any}
            websiteId={websiteId}
            startDate={startDate}
            endDate={endDate}
            stats={stats ?? undefined}
            href={getHref(id)}
          />
        </Panel>
      )}
      renderCardSkeleton={() => (
        <Panel>
          <Column gap="6">
            <TextSkeleton title lines={1} />
            <ProgressSkeleton />
          </Column>
        </Panel>
      )}
    >
      <DataColumn id="name" label={t(labels.name)} width="minmax(160px, 1.5fr)">
        {({ id, name }: any) => (
          <TextLink href={getHref(id)} scroll={false} style={{ minWidth: 0 }}>
            <Text weight="medium" truncate title={name}>
              {name}
            </Text>
          </TextLink>
        )}
      </DataColumn>
      <DataColumn id="action" label={t(labels.action)} width="minmax(0, 2fr)">
        {({ parameters }: any) => (
          <Row alignItems="center" gap="2" minWidth="0">
            <Icon size="sm" color="muted">
              {parameters?.type === 'path' ? <Eye /> : <Lightning />}
            </Icon>
            <Text truncate title={parameters?.value}>
              {parameters?.value}
            </Text>
          </Row>
        )}
      </DataColumn>
      <DataColumn id="visitors" label={t(labels.visitors)} align="end" width="140px">
        {({ stats }: GoalOverviewItem) => <GoalVisitors stats={stats} />}
      </DataColumn>
      <DataColumn
        id="conversion"
        label={t(labels.conversionRate)}
        align="end"
        width="minmax(200px, 1.5fr)"
      >
        {({ stats }: GoalOverviewItem) => <GoalConversion stats={stats} />}
      </DataColumn>
      {!isSharePage && (
        <DataColumn id="actions" align="end" width="56px">
          {({ id, name }: any) => <GoalEditButton websiteId={websiteId} id={id} name={name} />}
        </DataColumn>
      )}
    </DataTable>
  );
}

function GoalVisitors({ stats }: { stats: GoalOverviewItem['stats'] }) {
  if (!stats) {
    return <Text color="muted">-</Text>;
  }

  const num = Number(stats.num) || 0;
  const total = Number(stats.total) || 0;

  return (
    <Text wrap="nowrap" className="tabular-nums" title={`${num} / ${total}`}>
      {`${formatLongNumber(num)} / ${formatLongNumber(total)}`}
    </Text>
  );
}

function GoalConversion({ stats }: { stats: GoalOverviewItem['stats'] }) {
  if (!stats) {
    return <Text color="muted">-</Text>;
  }

  const num = Number(stats.num) || 0;
  const total = Number(stats.total) || 0;
  const ratio = total ? num / total : 0;

  return <RateBar value={ratio * 100}>{formatPercent(ratio)}</RateBar>;
}
