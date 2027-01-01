'use client';
import { cn, Dialog, DialogContent } from '@umami/react-zen';
import { useState } from 'react';
import { ReplayPlayback } from '@/app/(main)/websites/[websiteId]/replays/[replayId]/ReplayPlayback';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { useMessages, useNavigation } from '@/components/hooks';
import { buildPath } from '@/lib/url';
import type { ReplaySource } from '@/store/replays';
import styles from './ReplayModal.module.css';

export interface ReplayModalProps {
  websiteId: string;
  className?: string;
  replayId?: string;
  replaySource?: ReplaySource;
}

export function ReplayModal({ websiteId, replayId, replaySource, className }: ReplayModalProps) {
  const { t, labels } = useMessages();
  const {
    router,
    query: { replay },
    searchParams,
    updateParams,
  } = useNavigation();
  const activeReplayId = replayId || replay;
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      setIsFullscreen(false);
      if (replayId) {
        const query = Object.fromEntries(searchParams.entries());
        delete query.replay;

        router.replace(buildPath(`/websites/${websiteId}/replays`, query), { scroll: false });
      } else {
        router.replace(updateParams({ replay: undefined }), { scroll: false });
      }
    }
  };

  return (
    <Dialog open={!!activeReplayId} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn(styles.modal, isFullscreen && styles.fullscreen, className)}
        aria-label={t(labels.replay)}
        showCloseButton={false}
      >
        <OverlayScrollArea style={{ height: '100%' }}>
          {activeReplayId && (
            <ReplayPlayback
              websiteId={websiteId}
              replayId={activeReplayId}
              replaySource={replaySource}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => setIsFullscreen(prev => !prev)}
              onClose={() => handleOpenChange(false)}
            />
          )}
        </OverlayScrollArea>
      </DialogContent>
    </Dialog>
  );
}
