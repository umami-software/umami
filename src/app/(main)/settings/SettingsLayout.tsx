'use client';
import { Column } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { PageBody } from '@/components/common/PageBody';

export function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <Column margin="2" width="100%">
      <PageBody maxWidth="960px">{children}</PageBody>
    </Column>
  );
}
