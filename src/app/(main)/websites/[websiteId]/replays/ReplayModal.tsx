'use client';
import { Column, Dialog } from '@umami/react-zen';
import { useEffect, useState } from 'react';
import { ReplayPlayback } from '@/app/(main)/websites/[websiteId]/replays/[replayId]/ReplayPlayback';
import { ScrollableDialogContent } from '@/components/common/ScrollableDialogContent';
import { useNavigation } from '@/components/hooks';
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
  const {
    router,
    query: { replay },
    searchParams,
    updateParams,
  } = useNavigation();
  const activeReplayId = replayId || replay;
  const [replayOrientation, setReplayOrientation] = useState<'portrait' | 'landscape' | null>(null);

  useEffect(() => {
    if (activeReplayId) {
      setReplayOrientation(null);
    }
  }, [activeReplayId]);

  const modalClassName = [
    styles.modal,
    replayOrientation === 'portrait' && styles.portrait,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      if (replayId) {
        const query = Object.fromEntries(searchParams.entries());
        delete query.replay;

        router.push(buildPath(`/websites/${websiteId}/replays`, query));
      } else {
        router.push(updateParams({ replay: undefined }));
      }
    }
  };

  return (
    <Dialog open={!!activeReplayId} onOpenChange={handleOpenChange}>
      <ScrollableDialogContent
        className={modalClassName}
        style={{ padding: 0 }}
        showCloseButton={false}
      >
        <Column padding="6">
          {activeReplayId && (
            <ReplayPlayback
              websiteId={websiteId}
              replayId={activeReplayId}
              replaySource={replaySource}
              onClose={() => handleOpenChange(false)}
              onReplayStateChange={setReplayOrientation}
            />
          )}
        </Column>
      </ScrollableDialogContent>
    </Dialog>
  );
}
