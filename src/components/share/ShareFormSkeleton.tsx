import { Column, DialogFooter, Row, Skeleton } from '@umami/react-zen';
import type { ReactNode } from 'react';

export interface ShareFormSkeletonProps {
  fields?: number;
  showEntitySelect?: boolean;
  showCancel?: boolean;
  children?: ReactNode;
  'data-test'?: string;
}

export function ShareFormSkeleton({
  fields = 2,
  showEntitySelect = false,
  showCancel = true,
  children,
  'data-test': dataTest = 'share-form-skeleton',
}: ShareFormSkeletonProps) {
  return (
    <Column aria-busy="true" data-test={dataTest} gap="6">
      {Array.from({ length: fields }, (_, index) => (
        <Column key={index} gap="2">
          <Skeleton style={{ width: index === 0 ? 72 : 56, height: 14 }} />
          <Skeleton style={{ width: '100%', height: 36 }} />
        </Column>
      ))}
      {showEntitySelect && (
        <Column gap="2">
          <Skeleton style={{ width: 64, height: 14 }} />
          <Skeleton style={{ width: 240, maxWidth: '100%', height: 36 }} />
        </Column>
      )}
      <Column gap="4">
        <Row alignItems="center" justifyContent="space-between" gap="4" wrap="wrap">
          <Column gap="1" minWidth="180px" flexGrow={1} flexBasis="0">
            <Skeleton style={{ width: 52, height: 14 }} />
            <Skeleton style={{ width: 'min(220px, 100%)', height: 14 }} />
          </Column>
          <Skeleton style={{ width: 216, height: 32, borderRadius: 8 }} />
        </Row>
        <Row alignItems="center" justifyContent="space-between" gap="4">
          <Column gap="1" minWidth="0" flexGrow={1} flexBasis="0">
            <Skeleton style={{ width: 48, height: 14 }} />
            <Skeleton style={{ width: 'min(260px, 100%)', height: 14 }} />
          </Column>
          <Skeleton style={{ width: 36, height: 20, borderRadius: 9999, flexShrink: 0 }} />
        </Row>
      </Column>
      {children}
      <DialogFooter>
        {showCancel && <Skeleton style={{ width: 76, height: 36 }} />}
        <Skeleton style={{ width: 68, height: 36 }} />
      </DialogFooter>
    </Column>
  );
}
