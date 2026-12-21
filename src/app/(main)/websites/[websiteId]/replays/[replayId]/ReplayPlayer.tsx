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
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Replayer } from 'rrweb';
import { Empty } from '@/components/common/Empty';
import { useMessages } from '@/components/hooks';
import { Maximize2, Minimize2, Pause, Play } from '@/components/icons';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { formatTime } from '@/lib/format';
import { getReplayPlayerEvents, getReplayViewport } from '@/lib/replay';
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
            </div>
            <span className={`${styles.time} ${styles.timeEnd}`}>
              {formatTime(totalTime / 1000)}
            </span>
          </div>

          <div className={styles.bar}>
            <div className={styles.group}>
              <Tooltip>
                <TooltipTrigger
                  delay={0}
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
                  delay={0}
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
