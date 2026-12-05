import { Badge, Column, Grid, Icon, Row, Text } from '@umami/react-zen';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { FunnelStepsSkeleton } from '@/components/common/LoadingSkeletons';
import {
  useFunnelQuery,
  useFunnelTimesQuery,
  useMessages,
  useNavigation,
} from '@/components/hooks';
import { Funnel as FunnelIcon } from '@/components/svg';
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
            <Icon>
              <FunnelIcon />
            </Icon>
            {href ? (
              <Link href={href} scroll={false} style={{ minWidth: 0 }}>
                <Text size="base" weight="bold" truncate title={name}>
                  {name}
                </Text>
              </Link>
            ) : (
              <Text size="base" weight="bold">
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
