'use client';
import { Column, Heading } from '@umami/react-zen';
import { PixelShareForm } from '@/app/(main)/pixels/[pixelId]/PixelShareForm';
import { PixelEditForm } from '@/app/(main)/pixels/PixelEditForm';
import { PixelProvider } from '@/app/(main)/pixels/PixelProvider';
import { SECTION_GAP } from '@/components/common/GridRow';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { PageHeader } from '@/components/common/PageHeader';
import { useMessages, useNavigation, usePixel } from '@/components/hooks';
import { ArrowLeft, Grid2x2 } from '@/components/icons';

export function PixelEditPage({ pixelId }: { pixelId: string }) {
  const { t, labels } = useMessages();

  return (
    <PixelProvider pixelId={pixelId}>
      <Column margin="2" width="100%" maxWidth="960px" style={{ marginInline: 'auto' }}>
        <PixelEditHeader />
        <Column gap={SECTION_GAP}>
          <Column gap="2">
            <Heading size="base">{t(labels.details)}</Heading>
            <PixelEditForm pixelId={pixelId} />
          </Column>
          <PixelShareForm pixelId={pixelId} />
        </Column>
      </Column>
    </PixelProvider>
  );
}

function PixelEditHeader() {
  const pixel = usePixel();
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();

  return (
    <>
      <Column marginTop="6">
        <Link href={renderUrl(`/pixels/${pixel.id}`)}>
          <IconLabel icon={<ArrowLeft />} label={t(labels.pixel)} />
        </Link>
      </Column>
      <PageHeader title={pixel.name} icon={<Grid2x2 />} />
    </>
  );
}
