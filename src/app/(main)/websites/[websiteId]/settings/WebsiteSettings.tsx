import { Card, CardContent, Column, Heading } from '@umami/react-zen';
import { SECTION_GAP } from '@/components/common/GridRow';
import { useMessages } from '@/components/hooks';
import { WebsiteData } from './WebsiteData';
import { WebsiteEditForm } from './WebsiteEditForm';
import { WebsiteReplaySettings } from './WebsiteReplaySettings';
import { WebsiteShareForm } from './WebsiteShareForm';
import { WebsiteTrackingCode } from './WebsiteTrackingCode';

export function WebsiteSettings({ websiteId }: { websiteId: string; openExternal?: boolean }) {
  const { t, labels } = useMessages();

  return (
    <Column gap={SECTION_GAP}>
      <Column gap="2">
        <Heading size="base">{t(labels.details)}</Heading>
        <WebsiteEditForm websiteId={websiteId} />
      </Column>
      <Column gap="2">
        <Heading size="base">{t(labels.trackingCode)}</Heading>
        <Card>
          <CardContent>
            <WebsiteTrackingCode websiteId={websiteId} showHeader={false} />
          </CardContent>
        </Card>
      </Column>
      <Column gap="2">
        <Heading size="base">{`${t(labels.replays)} & ${t(labels.heatmaps)}`}</Heading>
        <WebsiteReplaySettings websiteId={websiteId} />
      </Column>
      <WebsiteShareForm websiteId={websiteId} />
      <Column gap="2">
        <Heading size="base">{t(labels.manage)}</Heading>
        <WebsiteData websiteId={websiteId} />
      </Column>
    </Column>
  );
}
