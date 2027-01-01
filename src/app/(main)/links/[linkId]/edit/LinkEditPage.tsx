'use client';
import { Column, Heading } from '@umami/react-zen';
import { LinkShareForm } from '@/app/(main)/links/[linkId]/LinkShareForm';
import { LinkEditForm } from '@/app/(main)/links/LinkEditForm';
import { LinkProvider } from '@/app/(main)/links/LinkProvider';
import { SECTION_GAP } from '@/components/common/GridRow';
import { PageHeader } from '@/components/common/PageHeader';
import { useLink, useMessages, useNavigation } from '@/components/hooks';
import { Link as LinkIcon } from '@/components/icons';

export function LinkEditPage({ linkId }: { linkId: string }) {
  const { t, labels } = useMessages();

  return (
    <LinkProvider linkId={linkId}>
      <Column margin="2" width="100%" maxWidth="960px" style={{ marginInline: 'auto' }}>
        <LinkEditHeader />
        <Column gap={SECTION_GAP}>
          <Column gap="2">
            <Heading size="base">{t(labels.details)}</Heading>
            <LinkEditForm linkId={linkId} />
          </Column>
          <LinkShareForm linkId={linkId} />
        </Column>
      </Column>
    </LinkProvider>
  );
}

function LinkEditHeader() {
  const link = useLink();
  const { renderUrl } = useNavigation();

  return (
    <PageHeader
      title={link.name}
      description={link.url}
      icon={<LinkIcon />}
      titleHref={link.id ? renderUrl(`/links/${link.id}`, false) : undefined}
    />
  );
}
