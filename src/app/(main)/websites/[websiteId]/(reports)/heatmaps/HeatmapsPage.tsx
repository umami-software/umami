'use client';
import { Button, Column, Loading, Row, SearchField } from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { Panel } from '@/components/common/Panel';
import {
  useHeatmapQuery,
  useMessages,
  useMobile,
  useSubscription,
  useWebsite,
} from '@/components/hooks';
import { Flame } from '@/components/icons';
import type { HeatmapMode } from '@/queries/sql';
import { HeatmapModal, HeatmapModeToggle } from './Heatmap';
import { HeatmapsTable } from './HeatmapsTable';

export function HeatmapsPage({ websiteId }: { websiteId: string }) {
  const [mode, setMode] = useState<HeatmapMode>('click');
  const [search, setSearch] = useState('');
  const { isPhone } = useMobile();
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

  const searchField = (
    <SearchField
      value={search}
      onSearch={setSearch}
      delay={0}
      placeholder={t(labels.search)}
      className="w-full max-w-[280px]"
    />
  );

  const modeToggle = <HeatmapModeToggle value={mode} onChange={setMode} />;

  return (
    <Column gap minWidth="0" width="100%">
      <WebsiteControls websiteId={websiteId} />
      {isPhone ? (
        <Column gap="3">
          <Row>{searchField}</Row>
          <Row justifyContent="flex-end">{modeToggle}</Row>
        </Column>
      ) : (
        <Row alignItems="center" justifyContent="space-between" gap="4">
          {searchField}
          {modeToggle}
        </Row>
      )}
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
