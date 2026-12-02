'use client';
import { Button, Column, Dialog, Icon, Row } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { ScrollableDialogContent } from '@/components/common/ScrollableDialogContent';
import { useMessages, useMobile, useNavigation } from '@/components/hooks';
import { X } from '@/components/icons';
import styles from './ReportModal.module.css';

/** The URL parameter that opens a saved goal or funnel over its list. */
export type ReportModalParam = 'goal' | 'funnel';

/**
 * Reads and writes the URL parameter that opens a saved report's detail, so the detail can be
 * linked to and keeps the page's date range and filters.
 */
export function useReportModal(param: ReportModalParam) {
  const { router, query, updateParams } = useNavigation();

  return {
    id: query[param] as string | undefined,
    getHref: (id: string) => updateParams({ [param]: id }),
    close: () => router.replace(updateParams({ [param]: undefined }), { scroll: false }),
  };
}

export function ReportModal({
  open,
  label,
  onClose,
  children,
}: {
  open: boolean;
  label?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { isMobile } = useMobile();

  return (
    <Dialog open={open} onOpenChange={isOpen => !isOpen && onClose()}>
      <ScrollableDialogContent
        className={styles.modal}
        aria-label={label}
        showCloseButton={false}
        style={{ padding: isMobile ? 16 : 32 }}
      >
        {children}
      </ScrollableDialogContent>
    </Dialog>
  );
}

export function ReportModalCloseButton({ onClose }: { onClose: () => void }) {
  const { t, labels } = useMessages();

  return (
    <Button size="sm" variant="ghost" onClick={onClose} aria-label={t(labels.close)}>
      <Icon>
        <X />
      </Icon>
    </Button>
  );
}

/** Shown for a link to a report that was deleted or belongs to another website. */
export function ReportUnavailable({
  title,
  description,
  onClose,
}: {
  title: string;
  description: string;
  onClose: () => void;
}) {
  return (
    <Column gap>
      <Row justifyContent="flex-end">
        <ReportModalCloseButton onClose={onClose} />
      </Row>
      <EmptyPlaceholder title={title} description={description} />
    </Column>
  );
}
