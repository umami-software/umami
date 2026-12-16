import { Column, Heading, Row, Text } from '@umami/react-zen';
import { Plus } from 'lucide-react';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useMessages, useNavigation, useWebsiteSharesQuery } from '@/components/hooks';
import { DialogButton } from '@/components/input/DialogButton';
import { ShareEditForm } from './ShareEditForm';
import { SharesTable } from './SharesTable';

export interface WebsiteShareFormProps {
  websiteId: string;
}

export function WebsiteShareForm({ websiteId }: WebsiteShareFormProps) {
  const { t, labels, messages } = useMessages();
  const { pathname } = useNavigation();
  const { data, error, isLoading } = useWebsiteSharesQuery({ websiteId });
  const isAdmin = pathname.startsWith('/admin');

  const shares = data?.data || [];

  return (
    <Column gap="2">
      <Row justifyContent="space-between" alignItems="center" gap="3">
        <Column gap="1">
          <Heading size="base">{t(labels.share)}</Heading>
          {shares.length > 0 && <Text color="muted">{t(messages.shareUrl)}</Text>}
        </Column>
        <DialogButton
          icon={<Plus size={16} />}
          label={t(labels.add)}
          title={t(labels.share)}
          variant="outline"
          width="min(800px, calc(100vw - 32px))"
        >
          {({ close }) => <ShareEditForm websiteId={websiteId} onClose={close} />}
        </DialogButton>
      </Row>
      {error ? (
        <ErrorMessage />
      ) : (
        <SharesTable
          data={shares}
          loading={isLoading}
          loadingRows={3}
          displayMode={isAdmin ? 'table' : undefined}
        />
      )}
    </Column>
  );
}
