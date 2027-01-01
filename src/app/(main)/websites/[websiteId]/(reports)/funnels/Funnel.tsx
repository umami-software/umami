import { Badge, Column, Grid, Icon, Row, Text } from '@umami/react-zen';
import cardStyles from '@/app/(main)/websites/LinkedCard.module.css';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { FunnelStepsSkeleton } from '@/components/common/LoadingSkeletons';
import { useFunnelQuery, useFunnelTimesQuery, useMessages, useShare } from '@/components/hooks';
import { ChevronRight } from '@/components/icons';
import { Funnel as FunnelIcon } from '@/components/svg';
import type { FunnelResult, FunnelTimesData } from '@/queries/sql/funnels/getFunnel';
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
  /** Stats already loaded by the caller. Without them, the funnel fetches its own. */
  stats?: FunnelResult[];
  /** Step times already loaded by the caller. Without them, the funnel fetches its own. */
  times?: FunnelTimesData;
}

export function Funnel({
  id,
  name,
  parameters,
  websiteId,
  allowEdit = true,
  href,
  stats,
  times: preloadedTimes,
}: FunnelProps) {
  const { t, labels } = useMessages();
  const share = useShare();
  const query = useFunnelQuery(
    {
      websiteId,
      id,
      ...parameters,
    },
    { enabled: !!websiteId && !stats },
  );
  const { data: fetchedTimes } = useFunnelTimesQuery(
    { websiteId, id },
    { enabled: !!websiteId && !preloadedTimes },
  );
  const { data, error, isLoading } = stats ? { data: stats, error: null, isLoading: false } : query;
  const times = preloadedTimes ?? fetchedTimes;

  return (
    <Column gap flexGrow={1}>
      {/* Centred, so the title lines up with the 36px edit button beside it. */}
      <Grid columns="1fr auto" alignItems="center" gap>
        <Column gap>
          <Row alignItems="center" gap minWidth="0">
            <Icon>
              <FunnelIcon />
            </Icon>
            {href ? (
              <Link href={href} scroll={false} className={cardStyles.title}>
                <Text size="base" weight="bold" truncate title={name} style={{ minWidth: 0 }}>
                  {name}
                </Text>
                <Icon size="sm" color="muted" className={cardStyles.arrow}>
                  <ChevronRight />
                </Icon>
              </Link>
            ) : (
              <Text size="base" weight="bold">
                {name}
              </Text>
            )}
            {parameters?.strict && <Badge variant="outline">{t(labels.strictOrder)}</Badge>}
          </Row>
        </Column>
        <Row alignItems="center" gap="1" position="relative" zIndex={10}>
          {allowEdit && !share && <FunnelEditButton websiteId={websiteId} id={id} name={name} />}
        </Row>
      </Grid>
      <LoadingPanel
        data={data}
        isLoading={isLoading}
        error={error}
        renderLoading={() => <FunnelStepsSkeleton steps={parameters?.steps?.length || 4} />}
      >
        {data && <FunnelSteps data={data} stepTimes={times?.steps} />}
      </LoadingPanel>
    </Column>
  );
}
