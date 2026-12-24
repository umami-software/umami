'use client';
import {
  Badge,
  Button,
  Icon,
  Separator,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { useCallback, useEffect } from 'react';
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
  useShare,
  useWebsiteSessionQuery,
} from '@/components/hooks';
import { ChevronLeft, ChevronRight, List, Tag, Video } from '@/components/icons';
import { useSessions } from '@/store/sessions';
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
  const {
    router,
    query: { session: querySession },
    updateParams,
  } = useNavigation();
  const sessions = useSessions(state => state.sessions);
  const sessionsWebsiteId = useSessions(state => state.websiteId);

  const navigationSessions = sessionsWebsiteId === websiteId ? sessions : [];
  const currentIndex = navigationSessions.findIndex(s => s.id === sessionId);
  const prevSession = currentIndex > 0 ? navigationSessions[currentIndex - 1] : null;
  const nextSession =
    currentIndex !== -1 && currentIndex < navigationSessions.length - 1
      ? navigationSessions[currentIndex + 1]
      : null;
  // Only a session opened from a multi-item list can step to the next one; elsewhere hide arrows.
  const showNavigation = currentIndex !== -1 && navigationSessions.length > 1;

  const navigateToSession = useCallback(
    (id: string) => {
      if (querySession) {
        router.replace(updateParams({ session: id }), { scroll: false });
      } else {
        router.replace(`/websites/${websiteId}/sessions/${id}`, { scroll: false });
      }
    },
    [querySession, router, updateParams, websiteId],
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;

      if (
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.isComposing ||
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [role="listbox"], [role="menu"], [role="slider"]',
        )
      ) {
        return;
      }

      if (e.key === 'ArrowLeft' && prevSession) {
        e.preventDefault();
        navigateToSession(prevSession.id);
      } else if (e.key === 'ArrowRight' && nextSession) {
        e.preventDefault();
        navigateToSession(nextSession.id);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [prevSession, nextSession, navigateToSession]);

  const prevLabel = `${t(labels.previous)} ${t(labels.session).toLowerCase()}`;
  const nextLabel = `${t(labels.next)} ${t(labels.session).toLowerCase()}`;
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
              {(showNavigation || showDeleteButton) && (
                <div className={styles.actions}>
                  {showNavigation && (
                    <>
                      <span className={styles.counter}>
                        {currentIndex + 1} / {navigationSessions.length}
                      </span>
                      <Tooltip>
                        <TooltipTrigger
                          delay={0}
                          render={
                            <Button
                              aria-label={prevLabel}
                              variant="ghost"
                              size="icon-sm"
                              disabled={!prevSession}
                              onClick={() => prevSession && navigateToSession(prevSession.id)}
                            />
                          }
                        >
                          <Icon>
                            <ChevronLeft />
                          </Icon>
                        </TooltipTrigger>
                        <TooltipContent>{prevLabel}</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger
                          delay={0}
                          render={
                            <Button
                              aria-label={nextLabel}
                              variant="ghost"
                              size="icon-sm"
                              disabled={!nextSession}
                              onClick={() => nextSession && navigateToSession(nextSession.id)}
                            />
                          }
                        >
                          <Icon>
                            <ChevronRight />
                          </Icon>
                        </TooltipTrigger>
                        <TooltipContent>{nextLabel}</TooltipContent>
                      </Tooltip>
                      {showDeleteButton && (
                        <Separator orientation="vertical" className={styles.divider} />
                      )}
                    </>
                  )}
                  {showDeleteButton && (
                    <SessionDeleteButton
                      websiteId={websiteId}
                      sessionId={sessionId}
                      onSave={onClose}
                    />
                  )}
                </div>
              )}

              <SessionStats data={data} />

              <Tabs className={styles.tabs}>
                <TabsList>
                  <TabsTab value="activity">
                    <List />
                    {t(labels.activity)}
                    {activityCount !== undefined && (
                      <Badge variant="secondary" className={styles.tabBadge}>
                        {activityCount}
                      </Badge>
                    )}
                  </TabsTab>
                  <TabsTab value="properties">
                    <Tag />
                    {t(labels.properties)}
                    {propertiesCount !== undefined && (
                      <Badge variant="secondary" className={styles.tabBadge}>
                        {propertiesCount}
                      </Badge>
                    )}
                  </TabsTab>
                  {showReplays && (
                    <TabsTab value="replays">
                      <Video />
                      {t(labels.replays)}
                    </TabsTab>
                  )}
                </TabsList>
                <TabsPanel value="activity">
                  <SessionActivity
                    websiteId={websiteId}
                    sessionId={sessionId}
                    startDate={data?.firstAt}
                    endDate={data?.lastAt}
                    distinctId={data?.distinctId}
                  />
                </TabsPanel>
                <TabsPanel value="properties">
                  <SessionData sessionId={sessionId} websiteId={websiteId} />
                </TabsPanel>
                {showReplays && (
                  <TabsPanel
                    value="replays"
                    style={{ width: '100%', minWidth: 0, overflowX: 'hidden' }}
                  >
                    <SessionReplaysDataTable
                      key={sessionId}
                      websiteId={websiteId}
                      sessionId={sessionId}
                    />
                  </TabsPanel>
                )}
              </Tabs>
            </div>
          </OverlayScrollArea>
        </div>
      )}
    </LoadingPanel>
  );
}
