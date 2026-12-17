import { Column, Text } from '@umami/react-zen';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { FunnelStepsSkeleton, TextSkeleton } from '@/components/common/LoadingSkeletons';
import { useFunnelDefinitionQuery } from '@/components/hooks/queries/useSavedDefinitionsQuery';
import { Link2Off } from '@/components/icons';
import { Funnel } from './Funnel';

export function BoardFunnel({
  websiteId,
  reportId,
  isPreview,
}: {
  websiteId: string;
  reportId?: string;
  isPreview?: boolean;
}) {
  const { data, isLoading, error, isFetching } = useFunnelDefinitionQuery(
    websiteId,
    reportId || '',
  );

  if (!reportId) {
    return (
      <EmptyPlaceholder
        {...(isPreview
          ? {
              title: 'Select a funnel',
              description: 'Choose a saved funnel to preview.',
            }
          : {
              icon: <Link2Off />,
              title: 'Reconnect funnel',
              description: 'Choose a funnel for this website.',
            })}
      />
    );
  }

  // A saved funnel belongs to one website, so the API returns 404 once the board switches to another.
  if ((error as { status?: number } | null)?.status === 404) {
    return (
      <EmptyPlaceholder
        title="Funnel unavailable"
        description="This saved funnel is no longer available for the selected website."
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
          <FunnelStepsSkeleton />
        </Column>
      )}
    >
      {data ? (
        <Funnel
          id={data.id}
          name={data.name}
          type={data.type}
          parameters={data.parameters}
          websiteId={websiteId}
          allowEdit={false}
        />
      ) : (
        <Text color="muted">Funnel unavailable</Text>
      )}
    </LoadingPanel>
  );
}
