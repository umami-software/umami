'use client';
import { Badge, Tabs, TabsContent, TabsList, TabsTrigger } from '@umami/react-zen';
import { Avatar } from '@/components/common/Avatar';
import { CopyButton } from '@/components/common/CopyButton';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import {
  useConfig,
  useFormat,
  useMessages,
  useMobile,
  useNavigation,
  useSessionDataQuery,
  useWebsiteSessionQuery,
} from '@/components/hooks';
import { List, Tag, Video } from '@/components/icons';
import { SessionActivity } from './SessionActivity';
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
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const showDeleteButton = Boolean(
    !isSharePage && config?.sessionDeletionEnabled && data?.canDelete,
  );

  const singleDistinctId = data?.distinctIds?.length > 1 ? '' : data?.distinctId?.trim() || '';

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
                <Avatar seed={data?.id} size={isMobile ? 72 : 96} />
                <div className={styles.identityText}>
                  {singleDistinctId ? (
                    <>
                      <div className={styles.distinctTitle} title={singleDistinctId}>
                        {singleDistinctId}
                      </div>
                      <div className={styles.titleRow}>
                        <span className={styles.sessionIdSecondary} title={data.id}>
                          {data.id}
                        </span>
                        <CopyButton value={data.id} label={t(labels.copy)} />
                      </div>
                    </>
                  ) : (
                    <div className={styles.titleRow}>
                      <span className={styles.sessionIdPrimary} title={data.id}>
                        {data.id}
                      </span>
                      <CopyButton value={data.id} label={t(labels.copy)} />
                    </div>
                  )}

                  {summaryParts.length > 0 && (
                    <div className={styles.summary} title={summaryParts.join(' · ')}>
                      {summaryParts.join(' · ')}
                    </div>
                  )}
                </div>
              </div>

              <SessionInfo data={data} layout="sidebar" showDistinctId={!singleDistinctId} />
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
                    <span className={styles.tabLabel}>
                      <List />
                      <span>{t(labels.activity)}</span>
                      {activityCount !== undefined && (
                        <Badge variant="secondary" className={styles.tabBadge}>
                          {activityCount}
                        </Badge>
                      )}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger value="properties">
                    <span className={styles.tabLabel}>
                      <Tag />
                      <span>{t(labels.properties)}</span>
                      {propertiesCount !== undefined && (
                        <Badge variant="secondary" className={styles.tabBadge}>
                          {propertiesCount}
                        </Badge>
                      )}
                    </span>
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
                    <SessionReplaysDataTable websiteId={websiteId} sessionId={sessionId} />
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
