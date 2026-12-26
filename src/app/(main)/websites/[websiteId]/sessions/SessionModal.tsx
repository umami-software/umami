'use client';
import { Dialog, DialogContent } from '@umami/react-zen';
import { SessionProfile } from '@/app/(main)/websites/[websiteId]/sessions/SessionProfile';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { useNavigation, useShare } from '@/components/hooks';
import { allowShareSection } from '@/lib/share-sections';
import styles from './SessionModal.module.css';

export interface SessionModalProps {
  websiteId: string;
  className?: string;
}

export function SessionModal({ websiteId, className }: SessionModalProps) {
  const {
    router,
    query: { session },
    updateParams,
  } = useNavigation();
  const share = useShare();
  const canViewSession = !share || allowShareSection(share, 'sessions');
  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      router.replace(updateParams({ session: undefined }), { scroll: false });
    }
  };

  return (
    <Dialog open={!!session && canViewSession} onOpenChange={handleOpenChange}>
      <DialogContent
        className={className ? `${styles.modal} ${className}` : styles.modal}
        showCloseButton={false}
      >
        <OverlayScrollArea style={{ height: '100%' }}>
          <SessionProfile
            websiteId={websiteId}
            sessionId={session}
            showReplays={!share}
            onClose={() => handleOpenChange(false)}
          />
        </OverlayScrollArea>
      </DialogContent>
    </Dialog>
  );
}
