'use client';
import {
  Button,
  Heading,
  Icon,
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
  Separator,
  Skeleton,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { SessionAvatar } from '@/app/(main)/websites/[websiteId]/sessions/SessionAvatar';
import { SessionInfo } from '@/app/(main)/websites/[websiteId]/sessions/SessionInfo';
import infoStyles from '@/app/(main)/websites/[websiteId]/sessions/SessionInfo.module.css';
import { CopyButton } from '@/components/common/CopyButton';
import { DateDistance } from '@/components/common/DateDistance';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import Link from '@/components/common/Link';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import {
  useConfig,
  useFormat,
  useMessages,
  useMobile,
  useNavigation,
  useReplayQuery,
  useReplaySavedQuery,
  useUpdateQuery,
  useWebsiteSessionQuery,
} from '@/components/hooks';
import { touch } from '@/components/hooks/useModified';
import { Bookmark, ChevronLeft, ChevronRight, Maximize, Minimize, X } from '@/components/icons';
import { formatTime } from '@/lib/format';
import { type ReplaySource, useReplays } from '@/store/replays';
import { ReplayDeleteButton } from './ReplayDeleteButton';
import styles from './ReplayPlayback.module.css';
import { ReplayPlayer } from './ReplayPlayer';
import { ReplaySaveForm } from './ReplaySaveForm';

const SIDEBAR_BONE = 'bg-foreground/10';
const SKELETON_SECTIONS = [
  { rows: 3, labelWidth: '72px' },
  { rows: 1, labelWidth: '56px' },
  { rows: 5, labelWidth: '64px' },
];

function getReplayDurationMs(replay: any): number {
  if (replay?.startedAt && replay?.endedAt) {
    const diff = new Date(replay.endedAt).getTime() - new Date(replay.startedAt).getTime();

    if (Number.isFinite(diff) && diff > 0) {
      return diff;
    }
  }

  const events = replay?.events;

  if (!Array.isArray(events) || events.length < 2) {
    return 0;
  }

  let first: number | null = null;
  let last: number | null = null;

  for (const event of events) {
    const ts = Number(event?.timestamp);

    if (Number.isFinite(ts)) {
      if (first === null) {
        first = ts;
      }
      last = ts;
    }
  }

  return first !== null && last !== null && last > first ? last - first : 0;
}

function SidebarSkeleton({ avatarSize }: { avatarSize: number }) {
  return (
    <aside className={styles.sidebarContent} aria-busy="true">
      <div className={styles.identity}>
        <Skeleton
          className={SIDEBAR_BONE}
          style={{ width: avatarSize, height: avatarSize, borderRadius: '9999px' }}
        />
        <div className={styles.identityText} style={{ gap: '8px' }}>
          <Skeleton className={SIDEBAR_BONE} style={{ width: '200px', height: '16px' }} />
          <Skeleton className={SIDEBAR_BONE} style={{ width: '160px', height: '14px' }} />
        </div>
      </div>

      <div className={infoStyles.sidebar}>
        {SKELETON_SECTIONS.map(({ rows, labelWidth }, sectionIndex) => (
          <div key={sectionIndex} className={infoStyles.section}>
            <Skeleton className={SIDEBAR_BONE} style={{ width: '76px', height: '16px' }} />
            <div className={infoStyles.rows}>
              {Array.from({ length: rows }, (_, rowIndex) => (
                <div key={rowIndex} className={infoStyles.row}>
                  <Skeleton
                    className={SIDEBAR_BONE}
                    style={{ width: labelWidth, height: '14px' }}
                  />
                  <Skeleton className={SIDEBAR_BONE} style={{ width: '88px', height: '14px' }} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

function PlayerSkeleton() {
  return (
    <div className={styles.body} aria-busy="true">
      <div className={styles.skeletonStage}>
        <Skeleton
          style={{ width: '100%', maxWidth: '720px', height: '100%', maxHeight: '420px' }}
        />
      </div>
      <div className={styles.skeletonControls}>
        <Skeleton style={{ width: '100%', height: '6px', borderRadius: '9999px' }} />
        <div className={styles.skeletonBar}>
          <div className={styles.skeletonGroup}>
            <Skeleton style={{ width: '32px', height: '32px', borderRadius: '8px' }} />
            <Skeleton style={{ width: '140px', height: '32px', borderRadius: '8px' }} />
          </div>
          <div className={styles.skeletonGroup}>
            <Skeleton style={{ width: '110px', height: '24px', borderRadius: '9999px' }} />
            <Skeleton style={{ width: '32px', height: '32px', borderRadius: '8px' }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export interface ReplayPlaybackProps {
  websiteId: string;
  replayId: string;
  showSessionInfo?: boolean;
  replaySource?: ReplaySource;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onClose?: () => void;
}

export function ReplayPlayback({
  websiteId,
  replayId,
  showSessionInfo = true,
  replaySource,
  isFullscreen = false,
  onToggleFullscreen,
  onClose,
}: ReplayPlaybackProps) {
  const { data: replay, isLoading, error } = useReplayQuery(websiteId, replayId);
  const { data: replaySaved } = useReplaySavedQuery(websiteId, replayId);
  const { data: session, isLoading: sessionLoading } = useWebsiteSessionQuery(
    websiteId,
    replay?.sessionId,
  );
  const { t, labels, messages } = useMessages();
  const { formatValue } = useFormat();
  const { isMobile } = useMobile();
  const {
    router,
    pathname,
    query: { replay: queryReplay },
    updateParams,
    renderUrl,
  } = useNavigation();
  const config = useConfig();
  const [savedState, setSavedState] = useState<{ replayId: string; isSaved: boolean } | null>(null);
  const [showSave, setShowSave] = useState(false);
  const { mutate } = useUpdateQuery(`/websites/${websiteId}/replays/saved/${replayId}`);
  const replays = useReplays(state => state.replays);
  const replayWebsiteId = useReplays(state => state.websiteId);
  const storedReplaySource = useReplays(state => state.source);
  const getReplayId = (r: any) => r.visitId || r.id;

  const navigationReplays =
    replayWebsiteId === websiteId && storedReplaySource === replaySource ? replays : [];
  const currentIndex = navigationReplays.findIndex(r => getReplayId(r) === replayId);
  const prevReplay = currentIndex > 0 ? navigationReplays[currentIndex - 1] : null;
  const nextReplay =
    currentIndex !== -1 && currentIndex < navigationReplays.length - 1
      ? navigationReplays[currentIndex + 1]
      : null;

  const navigateToReplay = useCallback(
    (id: string) => {
      setShowSave(false);
      router.replace(updateParams({ replay: id }), { scroll: false });
    },
    [router, updateParams],
  );

  const showDeleteButton = Boolean(
    !pathname.includes('/share/') && config?.sessionDeletionEnabled && session?.canDelete,
  );

  const saved =
    savedState?.replayId === replayId ? savedState.isSaved : (replaySaved?.isSaved ?? false);

  const durationMs = useMemo(() => getReplayDurationMs(replay), [replay]);
  const avatarSize = isMobile ? 64 : 80;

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

      if (e.key === 'ArrowLeft' && prevReplay) {
        e.preventDefault();
        navigateToReplay(getReplayId(prevReplay));
      } else if (e.key === 'ArrowRight' && nextReplay) {
        e.preventDefault();
        navigateToReplay(getReplayId(nextReplay));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [prevReplay, nextReplay, navigateToReplay]);

  const handleDelete = () => {
    if (onClose) {
      onClose();
    } else {
      router.push(renderUrl(`/websites/${websiteId}/replays`));
    }
  };

  const handleUnsave = () => {
    setSavedState({ replayId, isSaved: false });
    mutate({ isSaved: false }, { onSuccess: () => touch('replays') });
  };

  const sessionHref = replay?.sessionId
    ? queryReplay
      ? updateParams({ replay: undefined, session: replay.sessionId })
      : `/websites/${websiteId}/sessions/${replay.sessionId}`
    : '';

  const locationSummary = [
    session?.city,
    session?.country ? formatValue(session.country, 'country') : '',
  ]
    .filter(Boolean)
    .join(', ');

  const summaryParts = [
    locationSummary,
    session?.browser ? formatValue(session.browser, 'browser') : '',
    session?.os ? formatValue(session.os, 'os') : '',
  ].filter(Boolean);

  const metaItems = replay
    ? [
        <span key="actions">
          {replay.eventCount} {t(labels.actions).toLowerCase()}
        </span>,
        ...(durationMs > 0 ? [<span key="duration">{formatTime(durationMs / 1000)}</span>] : []),
        ...(replay.startedAt
          ? [<DateDistance key="started" date={new Date(replay.startedAt)} />]
          : []),
      ]
    : [];

  const prevLabel = `${t(labels.previous)} ${t(labels.replay).toLowerCase()}`;
  const nextLabel = `${t(labels.next)} ${t(labels.replay).toLowerCase()}`;
  // Only a replay opened from a multi-item list can step to the next one; elsewhere hide arrows.
  const showNavigation = currentIndex !== -1 && navigationReplays.length > 1;
  const showSidebar = showSessionInfo && (isLoading || sessionLoading || Boolean(session));

  return (
    <div
      className={`${styles.layout} ${showSidebar ? styles.withSidebar : ''} ${showSessionInfo ? '' : styles.inline}`}
    >
      {showSidebar && (
        <OverlayScrollArea className={styles.sidebar}>
          {isLoading || (sessionLoading && !session) ? (
            <SidebarSkeleton avatarSize={avatarSize} />
          ) : (
            session && (
              <aside className={styles.sidebarContent}>
                <div className={styles.identity}>
                  <Link href={sessionHref} aria-label={t(labels.viewSession)}>
                    <SessionAvatar seed={session.id} size={avatarSize} />
                  </Link>
                  <div className={styles.identityText}>
                    <div className={styles.titleRow}>
                      <Link href={sessionHref} className={styles.sessionLink} title={session.id}>
                        {session.id}
                      </Link>
                      <CopyButton value={session.id} label={t(labels.copy)} />
                    </div>
                    {summaryParts.length > 0 && (
                      <div className={styles.summary} title={summaryParts.join(' · ')}>
                        {summaryParts.join(' · ')}
                      </div>
                    )}
                  </div>
                </div>

                <SessionInfo data={session} layout="sidebar" />
              </aside>
            )
          )}
        </OverlayScrollArea>
      )}

      <div className={styles.main}>
        <header className={styles.header}>
          <div className={styles.headerText}>
            <Heading size={isMobile ? 'lg' : 'xl'} truncate>
              {t(labels.replay)}
            </Heading>
            {isLoading ? (
              <Skeleton style={{ width: '160px', height: '14px', marginTop: '4px' }} />
            ) : (
              metaItems.length > 0 && (
                <div className={styles.meta}>
                  {metaItems.map((item, index) => (
                    <Fragment key={index}>
                      {index > 0 && (
                        <span className={styles.dot} aria-hidden="true">
                          ·
                        </span>
                      )}
                      {item}
                    </Fragment>
                  ))}
                </div>
              )
            )}
          </div>

          <div className={styles.actions}>
            {showNavigation && (
              <>
                <span className={styles.counter}>
                  {currentIndex + 1} / {navigationReplays.length}
                </span>
                <Tooltip>
                  <TooltipTrigger
                    delay={0}
                    render={
                      <Button
                        aria-label={prevLabel}
                        variant="ghost"
                        size="icon-sm"
                        disabled={!prevReplay}
                        onClick={() => prevReplay && navigateToReplay(getReplayId(prevReplay))}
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
                        disabled={!nextReplay}
                        onClick={() => nextReplay && navigateToReplay(getReplayId(nextReplay))}
                      />
                    }
                  >
                    <Icon>
                      <ChevronRight />
                    </Icon>
                  </TooltipTrigger>
                  <TooltipContent>{nextLabel}</TooltipContent>
                </Tooltip>
                <Separator orientation="vertical" className={styles.divider} />
              </>
            )}

            {replay &&
              (saved ? (
                <Tooltip>
                  <TooltipTrigger
                    delay={0}
                    render={
                      <Button
                        onClick={handleUnsave}
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t(labels.unsaveReplay)}
                      />
                    }
                  >
                    <Icon>
                      <Bookmark fill="currentColor" />
                    </Icon>
                  </TooltipTrigger>
                  <TooltipContent>{t(labels.unsaveReplay)}</TooltipContent>
                </Tooltip>
              ) : (
                <Popover open={showSave} onOpenChange={setShowSave}>
                  <Tooltip>
                    <TooltipTrigger
                      delay={0}
                      render={
                        <PopoverTrigger
                          render={
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={t(labels.saveReplay)}
                            />
                          }
                        />
                      }
                    >
                      <Icon>
                        <Bookmark fill="none" />
                      </Icon>
                    </TooltipTrigger>
                    <TooltipContent>{t(labels.saveReplay)}</TooltipContent>
                  </Tooltip>
                  <PopoverContent side="bottom" align="end" style={{ width: '300px' }}>
                    <PopoverHeader>
                      <PopoverTitle>{t(labels.saveReplay)}</PopoverTitle>
                    </PopoverHeader>
                    <ReplaySaveForm
                      websiteId={websiteId}
                      replayId={replayId}
                      onSave={() => {
                        setSavedState({ replayId, isSaved: true });
                        touch('replays');
                      }}
                      onClose={() => setShowSave(false)}
                    />
                  </PopoverContent>
                </Popover>
              ))}

            {replay && showDeleteButton && (
              <ReplayDeleteButton
                websiteId={websiteId}
                replayId={replayId}
                onDelete={handleDelete}
              />
            )}

            {onToggleFullscreen && (
              <Tooltip>
                <TooltipTrigger
                  delay={0}
                  render={
                    <Button
                      onClick={onToggleFullscreen}
                      variant="ghost"
                      size="icon-sm"
                      aria-label={isFullscreen ? t(labels.minimize) : t(labels.maximize)}
                    />
                  }
                >
                  <Icon>{isFullscreen ? <Minimize /> : <Maximize />}</Icon>
                </TooltipTrigger>
                <TooltipContent>
                  {isFullscreen ? t(labels.minimize) : t(labels.maximize)}
                </TooltipContent>
              </Tooltip>
            )}

            {onClose && (
              <Tooltip>
                <TooltipTrigger
                  delay={0}
                  render={
                    <Button
                      onClick={onClose}
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t(labels.close)}
                    />
                  }
                >
                  <Icon>
                    <X />
                  </Icon>
                </TooltipTrigger>
                <TooltipContent>{t(labels.close)}</TooltipContent>
              </Tooltip>
            )}
          </div>
        </header>

        {isLoading ? (
          <PlayerSkeleton />
        ) : error ? (
          <div className={styles.emptyWrap}>
            <ErrorMessage />
          </div>
        ) : replay ? (
          <div className={styles.body}>
            <ReplayPlayer events={replay.events} fillHeight={showSessionInfo} />
          </div>
        ) : (
          <div className={styles.emptyWrap}>
            <Empty message={t(messages.replayUnavailable)} />
          </div>
        )}
      </div>
    </div>
  );
}
