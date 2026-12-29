'use client';
import { Button, Column, Dialog, Heading, Icon, Row } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { ScrollableDialogContent } from '@/components/common/ScrollableDialogContent';
import { useMessages, useMobile, useNavigation } from '@/components/hooks';
import { X } from '@/components/icons';
import styles from './ReportModal.module.css';

/** The URL parameter that opens a saved goal, funnel, or heatmap over its list. */
export type ReportModalParam = 'goal' | 'funnel' | 'heatmap';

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
  icon,
  title,
  subtitle,
  actions,
  onClose,
  children,
}: {
  open: boolean;
  label?: string;
  /** The report type's icon, the same one the nav shows, beside the title. */
  icon?: ReactNode;
  /** The report's name, in the shaded header. */
  title?: ReactNode;
  /** A line under the title, such as what a goal counts. */
  subtitle?: ReactNode;
  /** Buttons before the close button, such as edit and delete. */
  actions?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const { isMobile } = useMobile();
  const padding = isMobile ? 16 : 32;

  return (
    <Dialog open={open} onOpenChange={isOpen => !isOpen && onClose()}>
      <ScrollableDialogContent
        className={styles.modal}
        aria-label={label}
        showCloseButton={false}
        style={{ padding }}
        header={
          <Row
            className="border-b bg-secondary/50"
            justifyContent="space-between"
            alignItems="flex-start"
            gap
            style={{ paddingInline: padding, paddingBlock: isMobile ? 12 : 20, flexShrink: 0 }}
          >
            <Column gap="1" minWidth="0">
              <Row alignItems="center" gap="3" minWidth="0">
                {icon && (
                  <Icon size={isMobile ? 'lg' : 'xl'} color="muted">
                    {icon}
                  </Icon>
                )}
                {typeof title === 'string' ? (
                  <Heading size={isMobile ? 'xl' : '2xl'} truncate title={title}>
                    {title}
                  </Heading>
                ) : (
                  title
                )}
              </Row>
              {subtitle}
            </Column>
            <Row alignItems="center" gap="1" flexShrink="0">
              {actions}
              <ReportModalCloseButton onClose={onClose} />
            </Row>
          </Row>
        }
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
export function ReportUnavailable({ title, description }: { title: string; description: string }) {
  return <EmptyPlaceholder title={title} description={description} />;
}
