'use client';
import { Button, Column, Loading, SearchInput } from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { DataToolbar } from '@/components/common/DataToolbar';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { Panel } from '@/components/common/Panel';
import { useHeatmapQuery, useMessages, useSubscription, useWebsite } from '@/components/hooks';
import { Flame } from '@/components/icons';
import type { HeatmapMode } from '@/queries/sql';
import { HeatmapModal, HeatmapModeToggle } from './Heatmap';
import { HeatmapsTable } from './HeatmapsTable';

export function HeatmapsPage({ websiteId }: { websiteId: string }) {
  const [mode, setMode] = useState<HeatmapMode>('click');
  const [search, setSearch] = useState('');
  const website = useWebsite();
  const { t, labels, messages } = useMessages();
  const {
    hasFeature,
    cloudMode,
    isLoading: isSubscriptionLoading,
  } = useSubscription(website?.teamId);
  const hasAccess = !cloudMode || hasFeature('replays');
  const { data, error, isLoading, isFetching } = useHeatmapQuery(
    { websiteId, mode },
    { enabled: !isSubscriptionLoading && hasAccess },
  );

  const pages = data?.pages ?? [];
  const filteredPages = useMemo(() => {
    const term = search.trim().toLowerCase();

    if (!term) {
      return pages;
    }

    return pages.filter(page => page.urlPath.toLowerCase().includes(term));
  }, [pages, search]);

  if (isSubscriptionLoading) {
    return <Loading placement="absolute" />;
  }

  if (!hasAccess) {
    return (
      <Column gap="3">
        <Panel>
          <EmptyPlaceholder
            icon={<Flame />}
            title={t(messages.upgradeRequired, { plan: 'Business' })}
            description="View click and scroll heatmaps for your pages."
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

  const isPending = isLoading || isFetching;
  const searchDisabled = !isPending && !search.trim() && pages.length === 0;

  return (
    <Column gap minWidth="0" width="100%">
      <WebsiteControls websiteId={websiteId} />
      <DataToolbar
        search={
          <SearchInput
            value={search}
            onSearch={setSearch}
            delay={0}
            disabled={searchDisabled}
            placeholder={t(labels.search)}
            style={{ width: '100%', maxWidth: 280 }}
          />
        }
      >
        <HeatmapModeToggle value={mode} onChange={setMode} />
      </DataToolbar>
      <HeatmapsTable
        pages={filteredPages}
        mode={mode}
        loading={isLoading || isFetching}
        error={error}
        search={search}
      />
      <HeatmapModal websiteId={websiteId} mode={mode} onModeChange={setMode} />
    </Column>
  );
}
