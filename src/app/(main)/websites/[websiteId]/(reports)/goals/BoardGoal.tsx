import { Column, Text } from '@umami/react-zen';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { ProgressSkeleton, TextSkeleton } from '@/components/common/LoadingSkeletons';
import { useDateRange, useTimezone } from '@/components/hooks';
import { useGoalDefinitionQuery } from '@/components/hooks/queries/useSavedDefinitionsQuery';
import { Link2Off } from '@/components/icons';
import { Goal } from './Goal';

export function BoardGoal({
  websiteId,
  reportId,
  isPreview,
}: {
  websiteId: string;
  reportId?: string;
  isPreview?: boolean;
}) {
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate },
  } = useDateRange({ timezone });
  const { data, isLoading, error, isFetching } = useGoalDefinitionQuery(websiteId, reportId || '');

  if (!reportId) {
    return (
      <EmptyPlaceholder
        {...(isPreview
          ? {
              title: 'Select a goal',
              description: 'Choose a saved goal to preview.',
            }
          : {
              icon: <Link2Off />,
              title: 'Reconnect goal',
              description: 'Choose a goal for this website.',
            })}
      />
    );
  }

  // A saved goal belongs to one website, so the API returns 404 once the board switches to another.
  if ((error as { status?: number } | null)?.status === 404) {
    return (
      <EmptyPlaceholder
        title="Goal unavailable"
        description="This saved goal is no longer available for the selected website."
      />
    );
  }

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      renderLoading={() => (
        <Column gap="6">
          <TextSkeleton title lines={1} />
          <ProgressSkeleton />
        </Column>
      )}
    >
      {data ? (
        <Goal
          id={data.id}
          name={data.name}
          type={data.type}
          parameters={data.parameters}
          websiteId={websiteId}
          startDate={startDate}
          endDate={endDate}
          allowEdit={false}
        />
      ) : (
        <Text color="muted">Goal unavailable</Text>
      )}
    </LoadingPanel>
  );
}
