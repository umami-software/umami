'use client';
import { Button, Column, Loading } from '@umami/react-zen';
import { useState } from 'react';
import { SessionModal } from '@/app/(main)/websites/[websiteId]/sessions/SessionModal';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { Panel } from '@/components/common/Panel';
import { useMessages, useSubscription, useWebsite } from '@/components/hooks';
import { Video } from '@/components/icons';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { getItem, setItem } from '@/lib/storage';
import type { ReplaySource } from '@/store/replays';
import { ReplayModal } from './ReplayModal';
import { ReplaysDataTable } from './ReplaysDataTable';
import { SavedReplaysDataTable } from './SavedReplaysDataTable';

const KEY_NAME = 'umami.replays.tab';

export function ReplaysPage({ websiteId }: { websiteId: string }) {
  const [tab, setTab] = useState<ReplaySource>(() =>
    getItem(KEY_NAME) === 'saved' ? 'saved' : 'replays',
  );
  const website = useWebsite();
  const { t, labels, messages } = useMessages();
  const { hasFeature, cloudMode, isLoading } = useSubscription(website?.teamId);

  const handleSelect = (source: ReplaySource) => {
    setItem(KEY_NAME, source);
    setTab(source);
  };

  const renderSourceFilter = () => (
    <SegmentedControl<ReplaySource>
      value={tab}
      onChange={handleSelect}
      items={[
        { value: 'replays', label: t(labels.replays) },
        { value: 'saved', label: t(labels.saved) },
      ]}
    />
  );

  if (isLoading) {
    return <Loading placement="absolute" />;
  }

  if (cloudMode && !hasFeature('replays')) {
    return (
      <Column gap="3">
        <Panel>
          <EmptyPlaceholder
            icon={<Video />}
            title={t(messages.upgradeRequired, { plan: 'Business' })}
            description="Watch real user sessions to see exactly how visitors interact with your site."
          >
            <Button
              onClick={() => window.open(`${process.env.cloudUrl}/settings/billing`, '_blank')}
            >
              {t(labels.upgrade)}
            </Button>
          </EmptyPlaceholder>
        </Panel>
      </Column>
    );
  }

  return (
    <Column gap="3">
      <WebsiteControls websiteId={websiteId} />
      {tab === 'saved' ? (
        <SavedReplaysDataTable websiteId={websiteId} renderFilters={renderSourceFilter} />
      ) : (
        <ReplaysDataTable websiteId={websiteId} renderFilters={renderSourceFilter} />
      )}
      <SessionModal websiteId={websiteId} />
      <ReplayModal websiteId={websiteId} replaySource={tab} />
    </Column>
  );
}
