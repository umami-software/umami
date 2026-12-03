import { Badge, Column, Grid, Row, Text } from '@umami/react-zen';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { FunnelStepsSkeleton } from '@/components/common/LoadingSkeletons';
import {
  useFunnelQuery,
  useFunnelTimesQuery,
  useMessages,
  useNavigation,
} from '@/components/hooks';
import { FunnelEditButton } from './FunnelEditButton';
import { FunnelSteps } from './FunnelSteps';

interface FunnelProps {
  id: string;
  name: string;
  type: string;
  parameters: Record<string, any>;
  websiteId: string;
  allowEdit?: boolean;
  /** Where the funnel's name links to. Without it, the name is plain text. */
  href?: string;
}

export function Funnel({ id, name, parameters, websiteId, allowEdit = true, href }: FunnelProps) {
  const { t, labels } = useMessages();
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { data, error, isLoading } = useFunnelQuery({
    websiteId,
    id,
    ...parameters,
  });
  const { data: times } = useFunnelTimesQuery({ websiteId, id });

  return (
    <Grid gap>
      <Grid columns="1fr auto" gap>
        <Column gap>
          <Row alignItems="center" gap minWidth="0">
            {href ? (
              <Link href={href} scroll={false} style={{ minWidth: 0 }}>
                <Text size="lg" weight="bold" truncate title={name}>
                  {name}
                </Text>
              </Link>
            ) : (
              <Text size="lg" weight="bold">
                {name}
              </Text>
            )}
            {parameters?.strict && <Badge variant="outline">{t(labels.strictOrder)}</Badge>}
          </Row>
        </Column>
        <Row alignItems="center" gap="1">
          {allowEdit && !isSharePage && (
            <FunnelEditButton websiteId={websiteId} id={id} name={name} />
          )}
        </Row>
      </Grid>
      <LoadingPanel
        data={data}
        isLoading={isLoading}
        error={error}
        renderLoading={() => <FunnelStepsSkeleton steps={parameters?.steps?.length || 3} />}
      >
        {data && <FunnelSteps data={data} stepTimes={times?.steps} />}
      </LoadingPanel>
    </Grid>
  );
}
