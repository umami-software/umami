import { Column, Grid, Icon, Row, Text } from '@umami/react-zen';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { ProgressSkeleton } from '@/components/common/LoadingSkeletons';
import { useGoalQuery, useMessages, useMobile, useNavigation } from '@/components/hooks';
import { ChevronRight, Eye } from '@/components/icons';
import { Lightning, Target } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import { FunnelStepBar } from '../funnels/FunnelSteps';
import { formatPercent } from '../funnels/format';
import { GoalEditButton } from './GoalEditButton';

export interface GoalProps {
  id: string;
  name: string;
  type: string;
  parameters: {
    name: string;
    type: string;
    value: string;
  };
  websiteId: string;
  startDate: Date;
  endDate: Date;
  allowEdit?: boolean;
  /** Stats already loaded by the caller. Without them, the goal fetches its own. */
  stats?: GoalData;
  /** Where the goal's name links to. Without it, the name is plain text. */
  href?: string;
}

export type GoalData = { num: number; total: number };

export function Goal({
  id,
  name,
  parameters,
  websiteId,
  startDate,
  endDate,
  allowEdit = true,
  stats,
  href,
}: GoalProps) {
  const { t, labels } = useMessages();
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { isMobile } = useMobile();
  const query = useGoalQuery(
    {
      websiteId,
      id,
      startDate,
      endDate,
      ...parameters,
    },
    { enabled: !!websiteId && !stats },
  );
  const { data, error, isLoading, isFetching } = stats
    ? { data: stats, error: null, isLoading: false, isFetching: false }
    : query;
  const isPage = parameters?.type === 'path';
  const num = Number(data?.num) || 0;
  const total = Number(data?.total) || 0;
  const ratio = total ? num / total : 0;

  return (
    <Column gap flexGrow={1}>
      {/* Centred, so the title lines up with the 36px edit button beside it. */}
      <Grid columns="1fr auto" alignItems="center" gap>
        <Column gap>
          <Row alignItems="center" gap minWidth="0">
            <Icon>
              <Target />
            </Icon>
            {href ? (
              <Link
                href={href}
                scroll={false}
                className="flex min-w-0 items-center gap-1 outline-none after:absolute after:inset-0 after:rounded-[inherit]"
              >
                <Text size="base" weight="bold" truncate title={name} className="min-w-0">
                  {name}
                </Text>
                <Icon
                  size="sm"
                  color="muted"
                  className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
                >
                  <ChevronRight />
                </Icon>
              </Link>
            ) : (
              <Text size="base" weight="bold">
                {name}
              </Text>
            )}
          </Row>
        </Column>
        <Row alignItems="center" gap="1" className="relative z-10">
          {allowEdit && !isSharePage && (
            <GoalEditButton websiteId={websiteId} id={id} name={name} />
          )}
        </Row>
      </Grid>
      <LoadingPanel
        data={data}
        isLoading={isLoading}
        isFetching={isFetching}
        error={error}
        renderLoading={() => <ProgressSkeleton />}
      >
        {/* Laid out like a funnel step, so goal and funnel cards read the same. */}
        <Column gap="3">
          <Row justifyContent="space-between" alignItems="flex-start" gap="4">
            <Column gap="1" minWidth="0">
              <Text size="xs" color="muted">
                {t(isPage ? labels.viewedPage : labels.triggeredEvent)}
              </Text>
              <Row alignItems="center" gap="2" minWidth="0">
                <Icon size="sm" color="muted">
                  {isPage ? <Eye /> : <Lightning />}
                </Icon>
                <Text size="sm" weight="semibold" truncate title={parameters.value}>
                  {parameters.value}
                </Text>
              </Row>
            </Column>
            <Column alignItems="end" flexShrink="0">
              <Text weight="bold" size={isMobile ? 'xl' : '2xl'}>
                {formatPercent(ratio)}
              </Text>
              <Text color="muted" title={`${num} / ${total}`} transform="lowercase">
                {`${formatLongNumber(num)} / ${formatLongNumber(total)} ${t(labels.visitors)}`}
              </Text>
            </Column>
          </Row>
          <FunnelStepBar width={ratio} previousWidth={0} hasVisitors={num > 0} />
        </Column>
      </LoadingPanel>
    </Column>
  );
}
