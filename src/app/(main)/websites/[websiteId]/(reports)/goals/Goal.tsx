import { Column, Grid, Icon, Progress, Row, Text } from '@umami/react-zen';
import Link from '@/components/common/Link';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { ProgressSkeleton } from '@/components/common/LoadingSkeletons';
import { useGoalQuery, useMessages, useNavigation } from '@/components/hooks';
import { File, User } from '@/components/icons';
import { Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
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

  return (
    <Grid gap>
      <Grid columns="1fr auto" gap>
        <Column gap>
          <Row>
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
          </Row>
        </Column>
        <Row alignItems="center" gap="1">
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
        <Row alignItems="center" justifyContent="space-between" gap>
          <Text color="muted">{t(isPage ? labels.viewedPage : labels.triggeredEvent)}</Text>
          <Text color="muted">{t(labels.conversionRate)}</Text>
        </Row>
        <Row alignItems="center" justifyContent="space-between" gap>
          <Row alignItems="center" gap>
            <Icon>{parameters.type === 'path' ? <File /> : <Lightning />}</Icon>
            <Text>{parameters.value}</Text>
          </Row>
          <Row alignItems="center" gap>
            <Icon>
              <User />
            </Icon>
            <Text title={`${data?.num} / ${data?.total}`}>{`${formatLongNumber(
              data?.num,
            )} / ${formatLongNumber(data?.total)}`}</Text>
          </Row>
        </Row>
        <Row alignItems="center" gap="6">
          <Progress
            value={data?.num || 0}
            min={0}
            max={data?.total || 1}
            style={{ width: '100%' }}
          />
          <Text weight="bold" size="4xl">
            {formatPercent(data?.total ? +data.num / +data.total : 0)}
          </Text>
        </Row>
      </LoadingPanel>
    </Grid>
  );
}
