'use client';
import { Badge, Tabs, TabsContent, TabsList, TabsTrigger } from '@umami/react-zen';
import { CopyButton } from '@/components/common/CopyButton';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import {
  useConfig,
  useFormat,
  useMessages,
  useMobile,
  useSessionDataQuery,
  useShare,
  useWebsiteSessionQuery,
} from '@/components/hooks';
import { List, Tag, Video } from '@/components/icons';
import { SessionActivity } from './SessionActivity';
import { SessionAvatar } from './SessionAvatar';
import { SessionData } from './SessionData';
import { SessionDeleteButton } from './SessionDeleteButton';
import { SessionInfo } from './SessionInfo';
import styles from './SessionProfile.module.css';
import { SessionProfileSkeleton } from './SessionProfileSkeleton';
import { SessionReplaysDataTable } from './SessionReplaysDataTable';
import { SessionStats } from './SessionStats';

export function SessionProfile({
  websiteId,
  sessionId,
  showReplays = true,
  onClose,
}: {
  websiteId: string;
  sessionId: string;
  showReplays?: boolean;
  onClose?: () => void;
}) {
  const { data, isLoading, error } = useWebsiteSessionQuery(websiteId, sessionId);
  const { data: propertiesData } = useSessionDataQuery(websiteId, sessionId);
  const config = useConfig();
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  const { isMobile } = useMobile();
  const share = useShare();
  const showDeleteButton = Boolean(!share && config?.sessionDeletionEnabled && data?.canDelete);

  const locationSummary = [data?.city, data?.country ? formatValue(data.country, 'country') : '']
    .filter(Boolean)
    .join(', ');

  const summaryParts = [
    locationSummary,
    data?.browser ? formatValue(data.browser, 'browser') : '',
    data?.os ? formatValue(data.os, 'os') : '',
  ].filter(Boolean);

  const activityCount =
    data && (data.views !== undefined || data.events !== undefined)
      ? Number(data.views ?? 0) + Number(data.events ?? 0)
      : undefined;

  const propertiesCount = Array.isArray(propertiesData) ? propertiesData.length : undefined;

  if (isLoading) {
    return <SessionProfileSkeleton />;
  }

  return (
    <LoadingPanel data={data} error={error}>
      {data && (
        <div className={styles.profile}>
          <OverlayScrollArea className={styles.sidebar}>
            <aside className={styles.sidebarContent}>
              <div className={styles.identity}>
                <SessionAvatar seed={data.id} size={isMobile ? 72 : 96} />
                <div className={styles.identityText}>
                  <div className={styles.titleRow}>
                    <span className={styles.sessionIdPrimary} title={data.id}>
                      {data.id}
                    </span>
                    <CopyButton value={data.id} label={t(labels.copy)} />
                  </div>

                  {summaryParts.length > 0 && (
                    <div className={styles.summary} title={summaryParts.join(' · ')}>
                      {summaryParts.join(' · ')}
                    </div>
                  )}
                </div>
              </div>

              <SessionInfo data={data} layout="sidebar" />
            </aside>
          </OverlayScrollArea>

          <OverlayScrollArea className={styles.main}>
            <div className={styles.mainContent}>
              {showDeleteButton && (
                <div className={styles.actions}>
                  <SessionDeleteButton
                    websiteId={websiteId}
                    sessionId={sessionId}
                    onSave={onClose}
                  />
                </div>
              )}

              <SessionStats data={data} />

              <Tabs className={styles.tabs}>
                <TabsList>
                  <TabsTrigger value="activity">
                    <List />
                    {t(labels.activity)}
                    {activityCount !== undefined && (
                      <Badge variant="secondary" className={styles.tabBadge}>
                        {activityCount}
                      </Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="properties">
                    <Tag />
                    {t(labels.properties)}
                    {propertiesCount !== undefined && (
                      <Badge variant="secondary" className={styles.tabBadge}>
                        {propertiesCount}
                      </Badge>
                    )}
                  </TabsTrigger>
                  {showReplays && (
                    <TabsTrigger value="replays">
                      <Video />
                      {t(labels.replays)}
                    </TabsTrigger>
                  )}
                </TabsList>
                <TabsContent value="activity">
                  <SessionActivity
                    websiteId={websiteId}
                    sessionId={sessionId}
                    startDate={data?.firstAt}
                    endDate={data?.lastAt}
                    distinctId={data?.distinctId}
                  />
                </TabsContent>
                <TabsContent value="properties">
                  <SessionData sessionId={sessionId} websiteId={websiteId} />
                </TabsContent>
                {showReplays && (
                  <TabsContent
                    value="replays"
                    style={{ width: '100%', minWidth: 0, overflowX: 'hidden' }}
                  >
                    <SessionReplaysDataTable
                      key={sessionId}
                      websiteId={websiteId}
                      sessionId={sessionId}
                    />
                  </TabsContent>
                )}
              </Tabs>
            </div>
          </OverlayScrollArea>
        </div>
      )}
    </LoadingPanel>
  );
}
