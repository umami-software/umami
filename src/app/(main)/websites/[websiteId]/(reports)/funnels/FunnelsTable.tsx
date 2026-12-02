import {
  Badge,
  DataColumn,
  DataTable,
  type DataTableProps,
  Row,
  Skeleton,
  Text,
} from '@umami/react-zen';
import Link from '@/components/common/Link';
import { PercentageBar } from '@/components/common/PercentageBar';
import { useMessages, useNavigation } from '@/components/hooks';
import { formatLongNumber } from '@/lib/format';
import { useReportModal } from '../ReportModal';
import { FunnelEditButton } from './FunnelEditButton';
import { useFunnelStats } from './FunnelExpandedView';
import { formatPercent } from './format';

export interface FunnelsTableProps extends DataTableProps {
  websiteId: string;
  data?: any[];
}

/** Saved funnels, one per row. Each row's name opens the funnel's detail. */
export function FunnelsTable({ websiteId, data = [], ...props }: FunnelsTableProps) {
  const { t, labels } = useMessages();
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { getHref } = useReportModal('funnel');

  return (
    <DataTable {...props} data={data}>
      <DataColumn id="name" label={t(labels.name)} width="minmax(160px, 1.5fr)">
        {({ id, name, parameters }: any) => (
          <Row alignItems="center" gap="2" minWidth="0">
            <Link href={getHref(id)} scroll={false} style={{ minWidth: 0 }}>
              <Text weight="medium" truncate title={name}>
                {name}
              </Text>
            </Link>
            {parameters?.strict && <Badge variant="outline">{t(labels.strictOrder)}</Badge>}
          </Row>
        )}
      </DataColumn>
      <DataColumn id="steps" label={t(labels.steps)} width="minmax(0, 2fr)">
        {({ parameters }: any) => <FunnelStepsSummary steps={parameters?.steps ?? []} />}
      </DataColumn>
      <DataColumn id="visitors" label={t(labels.visitors)} align="end" width="140px">
        {({ id }: any) => <FunnelVisitors websiteId={websiteId} id={id} />}
      </DataColumn>
      <DataColumn
        id="conversion"
        label={t(labels.conversionRate)}
        align="end"
        width="minmax(200px, 1.5fr)"
      >
        {({ id }: any) => <FunnelConversion websiteId={websiteId} id={id} />}
      </DataColumn>
      {!isSharePage && (
        <DataColumn id="actions" align="end" width="56px">
          {({ id, name }: any) => <FunnelEditButton websiteId={websiteId} id={id} name={name} />}
        </DataColumn>
      )}
    </DataTable>
  );
}

/** The step count, then the first and last steps, which are what a funnel is named after. */
function FunnelStepsSummary({ steps }: { steps: { type: string; value: string }[] }) {
  const values = steps.map(step => step.value);
  const path = values.length > 1 ? `${values[0]} → ${values[values.length - 1]}` : values[0];

  return (
    <Row alignItems="center" gap="2" minWidth="0">
      <Text color="muted" wrap="nowrap" className="tabular-nums">
        {steps.length}
      </Text>
      <Text truncate title={values.join(' → ')}>
        {path}
      </Text>
    </Row>
  );
}

function useFunnelTotals(websiteId: string, id: string) {
  const { data, isLoading } = useFunnelStats(websiteId, id);
  const first = data?.[0]?.visitors || 0;
  const last = data?.[data.length - 1]?.visitors || 0;

  return { first, last, isLoading };
}

function FunnelVisitors({ websiteId, id }: { websiteId: string; id: string }) {
  const { first, last, isLoading } = useFunnelTotals(websiteId, id);

  if (isLoading) {
    return <Skeleton style={{ width: 72, height: 14 }} />;
  }

  return (
    <Text wrap="nowrap" className="tabular-nums" title={`${last} / ${first}`}>
      {`${formatLongNumber(last)} / ${formatLongNumber(first)}`}
    </Text>
  );
}

function FunnelConversion({ websiteId, id }: { websiteId: string; id: string }) {
  const { first, last, isLoading } = useFunnelTotals(websiteId, id);
  const ratio = first ? last / first : 0;

  if (isLoading) {
    return <Skeleton style={{ width: 160, height: 14 }} />;
  }

  return <PercentageBar value={ratio * 100}>{formatPercent(ratio)}</PercentageBar>;
}
