import { Column, Heading, Row, Text } from '@umami/react-zen';
import { Plus } from 'lucide-react';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { TableSkeleton } from '@/components/common/LoadingSkeletons';
import { useMessages, useWebsiteSharesQuery } from '@/components/hooks';
import { DialogButton } from '@/components/input/DialogButton';
import { ShareEditForm } from './ShareEditForm';
import { SharesTable } from './SharesTable';

export interface WebsiteShareFormProps {
  websiteId: string;
}

export function WebsiteShareForm({ websiteId }: WebsiteShareFormProps) {
  const { t, labels, messages } = useMessages();
  const { data, error, isLoading } = useWebsiteSharesQuery({ websiteId });

  const shares = data?.data || [];
  const hasShares = shares.length > 0;

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      renderLoading={() => <TableSkeleton title rows={4} />}
    >
      <Column gap="4">
        <Row justifyContent="space-between" alignItems="center">
          <Heading>{t(labels.share)}</Heading>
          <DialogButton
            icon={<Plus size={16} />}
            label={t(labels.add)}
            title={t(labels.share)}
            variant="default"
            width="min(800px, calc(100vw - 32px))"
          >
            {({ close }) => <ShareEditForm websiteId={websiteId} onClose={close} />}
          </DialogButton>
        </Row>
        {hasShares ? (
          <>
            <Text>{t(messages.shareUrl)}</Text>

            <SharesTable data={shares} />
          </>
        ) : (
          <Empty />
        )}
      </Column>
    </LoadingPanel>
  );
}
