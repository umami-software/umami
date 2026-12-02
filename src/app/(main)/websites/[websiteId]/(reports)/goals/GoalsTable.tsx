import {
  DataColumn,
  DataTable,
  type DataTableProps,
  Icon,
  Row,
  Skeleton,
  Text,
} from '@umami/react-zen';
import Link from '@/components/common/Link';
import { PercentageBar } from '@/components/common/PercentageBar';
import { useMessages, useNavigation } from '@/components/hooks';
import { File } from '@/components/icons';
import { Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import { formatPercent } from '../funnels/format';
import { useReportModal } from '../ReportModal';
import { GoalEditButton } from './GoalEditButton';
import { useGoalStats } from './useGoalStats';

export interface GoalsTableProps extends DataTableProps {
  websiteId: string;
  data?: any[];
}

/** Saved goals, one per row. Each row's name opens the goal's detail. */
export function GoalsTable({ websiteId, data = [], ...props }: GoalsTableProps) {
  const { t, labels } = useMessages();
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { getHref } = useReportModal('goal');

  return (
    <DataTable {...props} data={data}>
      <DataColumn id="name" label={t(labels.name)} width="minmax(160px, 1.5fr)">
        {({ id, name }: any) => (
          <Link href={getHref(id)} scroll={false} style={{ minWidth: 0 }}>
            <Text weight="medium" truncate title={name}>
              {name}
            </Text>
          </Link>
        )}
      </DataColumn>
      <DataColumn id="action" label={t(labels.action)} width="minmax(0, 2fr)">
        {({ parameters }: any) => (
          <Row alignItems="center" gap="2" minWidth="0">
            <Icon size="sm" color="muted">
              {parameters?.type === 'path' ? <File /> : <Lightning />}
            </Icon>
            <Text truncate title={parameters?.value}>
              {parameters?.value}
            </Text>
          </Row>
        )}
      </DataColumn>
      <DataColumn id="visitors" label={t(labels.visitors)} align="end" width="140px">
        {({ id }: any) => <GoalVisitors websiteId={websiteId} id={id} />}
      </DataColumn>
      <DataColumn
        id="conversion"
        label={t(labels.conversionRate)}
        align="end"
        width="minmax(200px, 1.5fr)"
      >
        {({ id }: any) => <GoalConversion websiteId={websiteId} id={id} />}
      </DataColumn>
      {!isSharePage && (
        <DataColumn id="actions" align="end" width="56px">
          {({ id, name }: any) => <GoalEditButton websiteId={websiteId} id={id} name={name} />}
        </DataColumn>
      )}
    </DataTable>
  );
}

function GoalVisitors({ websiteId, id }: { websiteId: string; id: string }) {
  const { data, isLoading } = useGoalStats(websiteId, id);

  if (isLoading) {
    return <Skeleton style={{ width: 72, height: 14 }} />;
  }

  return (
    <Text wrap="nowrap" className="tabular-nums" title={`${data?.num ?? 0} / ${data?.total ?? 0}`}>
      {`${formatLongNumber(data?.num ?? 0)} / ${formatLongNumber(data?.total ?? 0)}`}
    </Text>
  );
}

function GoalConversion({ websiteId, id }: { websiteId: string; id: string }) {
  const { data, isLoading } = useGoalStats(websiteId, id);
  const num = Number(data?.num) || 0;
  const total = Number(data?.total) || 0;
  const ratio = total ? num / total : 0;

  if (isLoading) {
    return <Skeleton style={{ width: 160, height: 14 }} />;
  }

  return <PercentageBar value={ratio * 100}>{formatPercent(ratio)}</PercentageBar>;
}
