'use client';
import {
  Button,
  Icon,
  Slider,
  Switch,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Replayer } from 'rrweb';
import { Empty } from '@/components/common/Empty';
import { useMessages } from '@/components/hooks';
import {
  AlertCircle,
  CheckCircle2,
  Flag,
  Maximize2,
  Minimize2,
  Pause,
  Play,
} from '@/components/icons';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { formatTime } from '@/lib/format';
import {
  findActiveReplayMarkerId,
  getReplayEventMarkers,
  getReplayPlayerEvents,
  getReplayViewport,
  groupReplayEventMarkers,
  type ReplayEventKind,
  type ReplayEventMarker,
  type ReplayEventMarkerGroup,
} from '@/lib/replay';
import 'rrweb/dist/style.css';
import styles from './ReplayPlayer.module.css';

const DEFAULT_VIEWPORT = { width: 1280, height: 720 };
const SPEED_OPTIONS = ['1', '2', '4', '8'] as const;
type SpeedOption = (typeof SPEED_OPTIONS)[number];

const SPEED_ITEMS = SPEED_OPTIONS.map(value => ({
  value,
  label: `${value}x`,
}));

interface Size {
  width: number;
  height: number;
}

const MARKER_ACTIVE_THRESHOLD_MS = 500;
const MAX_VISIBLE_MARKER_CHIPS = 50;

function renderEventKindIcon(kind: ReplayEventKind) {
  switch (kind) {
    case 'error':
      return <AlertCircle />;
    case 'conversion':
      return <CheckCircle2 />;
    default:
      return <Flag />;
  }
}

function getMarkerKindClassName(kind: ReplayEventKind) {
  switch (kind) {
    case 'error':
      return styles.markerError;
    case 'conversion':
      return styles.markerConversion;
    default:
      return styles.markerEvent;
  }
}

function getMarkerChipKindClassName(kind: ReplayEventKind) {
  switch (kind) {
    case 'error':
      return styles.markerChipError;
    case 'conversion':
      return styles.markerChipConversion;
    default:
      return styles.markerChipEvent;
  }
}

function destroyReplayer(replayer: Replayer | null) {
  if (!replayer) {
    return;
  }

  try {
    replayer.destroy();
  } catch {
    try {
      replayer.pause();
    } catch {
      // Ignore teardown errors if the replayer iframe has already detached.
    }
  }
}

interface ReplayEventMarkerTrackProps {
  markerGroups: ReplayEventMarkerGroup[];
  totalTime: number;
  onSeek: (value: number) => void;
}

const ReplayEventMarkerTrack = memo(function ReplayEventMarkerTrack({
  markerGroups,
  totalTime,
  onSeek,
}: ReplayEventMarkerTrackProps) {
  if (totalTime <= 0 || markerGroups.length === 0) {
    return null;
  }

  return (
    <div className={styles.markerTrack}>
      {markerGroups.map(group => {
        const position = (Math.min(Math.max(group.offsetMs, 0), totalTime) / totalTime) * 100;
        const formattedTime = formatTime(group.offsetMs / 1000);
        const extraCount = group.events.length - 1;
        const ariaLabel =
          extraCount > 0
            ? `${group.primary.label} at ${formattedTime} (+${extraCount})`
            : `${group.primary.label} at ${formattedTime}`;

        return (
          <Tooltip key={group.id}>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  className={`${styles.marker} ${getMarkerKindClassName(group.primary.kind)}`}
                  style={{ left: `${position}%` }}
                  aria-label={ariaLabel}
                  onClick={() => onSeek(group.offsetMs)}
                />
              }
            />
            <TooltipContent>
              <div className={styles.markerTooltip}>
                <span>{group.primary.label}</span>
                <span className={styles.markerTooltipTime}>
                  {formattedTime}
                  {extraCount > 0 ? ` (+${extraCount})` : ''}
                </span>
              </div>
            </TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
});

interface ReplayEventMarkerListProps {
  markers: ReplayEventMarker[];
  activeMarkerId: string | null;
  onSeek: (value: number) => void;
}

const ReplayEventMarkerList = memo(function ReplayEventMarkerList({
  markers,
  activeMarkerId,
  onSeek,
}: ReplayEventMarkerListProps) {
  const { t, labels } = useMessages();
  const [showAll, setShowAll] = useState(false);

  if (markers.length === 0) {
    return null;
  }

  const hasMore = markers.length > MAX_VISIBLE_MARKER_CHIPS;
  const visibleMarkers = showAll || !hasMore ? markers : markers.slice(0, MAX_VISIBLE_MARKER_CHIPS);

  return (
    <div className={styles.markerList}>
      {visibleMarkers.map(marker => {
        const isActive = activeMarkerId === marker.id;
        const formattedTime = formatTime(marker.offsetMs / 1000);

        return (
          <button
            key={marker.id}
            type="button"
            className={`${styles.markerChip} ${getMarkerChipKindClassName(marker.kind)} ${isActive ? styles.markerChipActive : ''}`}
            aria-current={isActive ? 'true' : undefined}
            onClick={() => onSeek(marker.offsetMs)}
          >
            <Icon size="xs">{renderEventKindIcon(marker.kind)}</Icon>
            <span className={styles.markerChipLabel}>{marker.label}</span>
            <span className={styles.markerChipTime}>{formattedTime}</span>
          </button>
        );
      })}
      {hasMore && (
        <button
          type="button"
          className={styles.markerMoreButton}
          onClick={() => setShowAll(prev => !prev)}
        >
          {showAll ? t(labels.showFewer) : `${t(labels.showAll)} (${markers.length})`}
        </button>
      )}
    </div>
  );
});

export interface ReplayPlayerProps {
  events: any[];
  fillHeight?: boolean;
}

export function ReplayPlayer({ events, fillHeight = true }: ReplayPlayerProps) {
  const { t, labels, messages } = useMessages();
  const skipId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const replayerRef = useRef<Replayer | null>(null);
  const rafRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const isPlayingRef = useRef(false);
  const currentTimeRef = useRef(0);
  const totalTimeRef = useRef(0);
  const speedRef = useRef<number>(1);
  const skipInactiveRef = useRef(true);
  const scaleRef = useRef(1);

  const [playerError, setPlayerError] = useState(false);
  const [stageSize, setStageSize] = useState<Size>({ width: 0, height: 0 });
  const [frameSize, setFrameSize] = useState<Size | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalTime, setTotalTime] = useState(0);
  const [speed, setSpeed] = useState<SpeedOption>('1');
  const [skipInactive, setSkipInactive] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const replayEvents = useMemo(() => getReplayPlayerEvents(events), [events]);
  const replayViewport = useMemo(() => getReplayViewport(replayEvents), [replayEvents]);
  const eventMarkers = useMemo(() => getReplayEventMarkers(replayEvents), [replayEvents]);
  const markerGroups = useMemo(
    () => groupReplayEventMarkers(eventMarkers, totalTime),
    [eventMarkers, totalTime],
  );
  const activeMarkerId = useMemo(
    () => findActiveReplayMarkerId(eventMarkers, currentTime, MARKER_ACTIVE_THRESHOLD_MS),
    [currentTime, eventMarkers],
  );
  const canReplay = replayEvents.length >= 2;
  const showUnavailable = !events?.length || !canReplay || playerError;

  const sourceSize = frameSize ?? replayViewport ?? DEFAULT_VIEWPORT;
  const hasStageSize = stageSize.width > 0 && stageSize.height > 0;
  const scale = hasStageSize
    ? Math.min(stageSize.width / sourceSize.width, stageSize.height / sourceSize.height, 1)
    : 1;
  const fittedWidth = Math.max(1, Math.round(sourceSize.width * scale));
  const fittedHeight = Math.max(1, Math.round(sourceSize.height * scale));

  const stopTimer = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();

    const tick = () => {
      const replayer = replayerRef.current;

      if (!replayer) {
        return;
      }

      const nextTime = Math.max(0, Math.min(replayer.getCurrentTime(), totalTimeRef.current));

      currentTimeRef.current = nextTime;
      setCurrentTime(nextTime);

      if (replayer.isPlaying() && !replayer.isStalled() && nextTime < totalTimeRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [stopTimer]);

  const applyScale = useCallback((replayer: Replayer | null, nextScale: number) => {
    if (replayer?.wrapper) {
      replayer.wrapper.style.transform = `scale(${nextScale}) translate(-50%, -50%)`;
    }
  }, []);

  // Measure the available inner stage dimensions (excluding padding).
  useEffect(() => {
    const stage = stageRef.current;

    if (!stage) {
      return;
    }

    const updateSize = () => {
      const computed = getComputedStyle(stage);
      const padX = parseFloat(computed.paddingLeft) + parseFloat(computed.paddingRight);
      const padY = parseFloat(computed.paddingTop) + parseFloat(computed.paddingBottom);
      const width = Math.max(0, Math.floor(stage.clientWidth - padX));
      const height = Math.max(0, Math.floor(stage.clientHeight - padY));

      setStageSize(prev =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    };

    updateSize();

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;

    observer?.observe(stage);
    window.addEventListener('resize', updateSize);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  // Sync fullscreen state.
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Initialize and tear down Replayer only when events change.
  useEffect(() => {
    let cancelled = false;
    const mount = mountRef.current;

    stopTimer();
    setPlayerError(false);
    setFrameSize(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setTotalTime(0);
    finishedRef.current = false;
    isPlayingRef.current = false;
    currentTimeRef.current = 0;
    totalTimeRef.current = 0;

    if (replayerRef.current) {
      destroyReplayer(replayerRef.current);
      replayerRef.current = null;
    }

    mount?.replaceChildren();

    if (!mount || !canReplay) {
      return;
    }

    import('rrweb')
      .then(({ Replayer: RRWebReplayer }) => {
        if (cancelled) {
          return;
        }

        mount.replaceChildren();

        try {
          const replayer = new RRWebReplayer(replayEvents, {
            root: mount,
            speed: speedRef.current,
            skipInactive: skipInactiveRef.current,
            useVirtualDom: false,
            showWarning: false,
          });

          if (cancelled) {
            destroyReplayer(replayer);
            return;
          }

          const syncMeta = () => {
            const meta = replayer.getMetaData();
            const duration = Math.max(0, meta?.totalTime ?? 0);

            totalTimeRef.current = duration;
            setTotalTime(duration);
          };

          syncMeta();

          replayer.on('resize', (dimension: unknown) => {
            const { width, height } = (dimension ?? {}) as Partial<Size>;

            if (width && height && width > 0 && height > 0) {
              setFrameSize({ width, height });
            }
          });

          replayer.on('state-change', () => {
            const playing = replayer.isPlaying();
            const advancing = playing && !replayer.isStalled();

            isPlayingRef.current = playing;
            setIsPlaying(playing);

            if (advancing) {
              startTimer();
            } else {
              stopTimer();
            }
          });

          replayer.on('finish', () => {
            finishedRef.current = true;
            isPlayingRef.current = false;
            currentTimeRef.current = totalTimeRef.current;
            setIsPlaying(false);
            setCurrentTime(totalTimeRef.current);
            stopTimer();
          });

          replayer.on('events-updated', syncMeta);

          replayerRef.current = replayer;
          replayer.pause(0);
          applyScale(replayer, scaleRef.current);
        } catch {
          mount.replaceChildren();

          if (!cancelled) {
            setPlayerError(true);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPlayerError(true);
        }
      });

    return () => {
      cancelled = true;
      stopTimer();

      if (replayerRef.current) {
        destroyReplayer(replayerRef.current);
        replayerRef.current = null;
      }

      mount.replaceChildren();
    };
  }, [applyScale, canReplay, replayEvents, startTimer, stopTimer]);

  // Keep the replayer wrapper scaled to the fitted viewport without rebuilding it.
  useEffect(() => {
    scaleRef.current = scale;
    applyScale(replayerRef.current, scale);
  }, [applyScale, scale, sourceSize.width, sourceSize.height, totalTime]);

  const handleTogglePlay = useCallback(() => {
    const replayer = replayerRef.current;

    if (!replayer || showUnavailable) {
      return;
    }

    if (isPlayingRef.current) {
      replayer.pause();
    } else if (finishedRef.current) {
      finishedRef.current = false;
      currentTimeRef.current = 0;
      setCurrentTime(0);
      replayer.play(0);
    } else {
      replayer.play(currentTimeRef.current);
    }
  }, [showUnavailable]);

  const handleSeek = useCallback((value: number | readonly number[]) => {
    const replayer = replayerRef.current;

    if (!replayer) {
      return;
    }

    const raw = Array.isArray(value) ? value[0] : value;
    const clamped = Math.max(0, Math.min(raw, totalTimeRef.current));

    finishedRef.current = clamped >= totalTimeRef.current && totalTimeRef.current > 0;
    currentTimeRef.current = clamped;
    setCurrentTime(clamped);

    if (isPlayingRef.current) {
      replayer.play(clamped);
    } else {
      replayer.pause(clamped);
    }
  }, []);

  const handleSpeedChange = useCallback((next: SpeedOption) => {
    const numericSpeed = Number(next);

    speedRef.current = numericSpeed;
    setSpeed(next);

    const replayer = replayerRef.current;

    if (!replayer) {
      return;
    }

    const wasPlaying = isPlayingRef.current;

    if (wasPlaying) {
      replayer.pause();
    }

    replayer.setConfig({ speed: numericSpeed });

    if (wasPlaying) {
      replayer.play(currentTimeRef.current);
    }
  }, []);

  const handleSkipInactiveChange = useCallback((checked: boolean) => {
    skipInactiveRef.current = checked;
    setSkipInactive(checked);
    replayerRef.current?.setConfig({ skipInactive: checked });
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    if (document.fullscreenElement === container) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      container.requestFullscreen?.().catch(() => {});
    }
  }, []);

  // Space toggles play/pause when focus is not inside an interactive control.
  useEffect(() => {
    if (showUnavailable) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;

      if (
        e.key !== ' ' ||
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.isComposing ||
        target?.closest(
          'input, textarea, select, button, a, [contenteditable="true"], [role="button"], [role="link"], [role="listbox"], [role="menu"], [role="slider"], [role="switch"]',
        )
      ) {
        return;
      }

      e.preventDefault();
      handleTogglePlay();
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleTogglePlay, showUnavailable]);

  const playLabel = isPlaying ? t(labels.pause) : t(labels.play);
  const fullscreenLabel = isFullscreen ? t(labels.exitFullscreen) : t(labels.fullscreen);

  return (
    <div
      ref={containerRef}
      className={`${styles.player} ${fillHeight ? styles.fill : styles.inline}`}
    >
      <div ref={stageRef} className={styles.stage}>
        {showUnavailable ? (
          <Empty message={t(messages.replayUnavailable)} />
        ) : (
          <div
            className={styles.viewport}
            onClick={handleTogglePlay}
            style={{
              width: fittedWidth,
              height: fittedHeight,
              visibility: hasStageSize ? 'visible' : 'hidden',
            }}
          >
            <div ref={mountRef} className={styles.mount} />
          </div>
        )}
      </div>

      {!showUnavailable && (
        <div className={styles.controls}>
          <div className={styles.timeline}>
            <span className={styles.time}>{formatTime(currentTime / 1000)}</span>
            <div className={styles.sliderWrap}>
              <Slider
                aria-label={t(labels.replay)}
                min={0}
                max={Math.max(totalTime, 1)}
                step={100}
                value={[Math.min(currentTime, Math.max(totalTime, 0))]}
                disabled={totalTime <= 0}
                onValueChange={handleSeek}
              />
              <ReplayEventMarkerTrack
                markerGroups={markerGroups}
                totalTime={totalTime}
                onSeek={handleSeek}
              />
            </div>
            <span className={`${styles.time} ${styles.timeEnd}`}>
              {formatTime(totalTime / 1000)}
            </span>
          </div>

          <ReplayEventMarkerList
            markers={eventMarkers}
            activeMarkerId={activeMarkerId}
            onSeek={handleSeek}
          />

          <div className={styles.bar}>
            <div className={styles.group}>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={playLabel}
                      onClick={handleTogglePlay}
                    />
                  }
                >
                  <Icon>{isPlaying ? <Pause /> : <Play />}</Icon>
                </TooltipTrigger>
                <TooltipContent>{playLabel}</TooltipContent>
              </Tooltip>

              <SegmentedControl<SpeedOption>
                size="sm"
                aria-label={t(labels.playbackSpeed)}
                items={SPEED_ITEMS}
                value={speed}
                onChange={handleSpeedChange}
              />
            </div>

            <div className={styles.group}>
              <div className={styles.skipToggle}>
                <Switch
                  id={skipId}
                  checked={skipInactive}
                  onCheckedChange={handleSkipInactiveChange}
                />
                <label htmlFor={skipId} className={styles.skipLabel}>
                  {t(labels.skipInactive)}
                </label>
              </div>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={fullscreenLabel}
                      onClick={handleToggleFullscreen}
                    />
                  }
                >
                  <Icon>{isFullscreen ? <Minimize2 /> : <Maximize2 />}</Icon>
                </TooltipTrigger>
                <TooltipContent>{fullscreenLabel}</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
