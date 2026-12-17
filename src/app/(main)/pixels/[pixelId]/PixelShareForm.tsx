import { Column, Heading, Row, Text } from '@umami/react-zen';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useMessages, usePixelSharesQuery } from '@/components/hooks';
import { Plus } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { SimpleShareCreateForm } from '@/components/share/SimpleShareCreateForm';
import { SimpleSharesTable } from '@/components/share/SimpleSharesTable';

export function PixelShareForm({ pixelId }: { pixelId: string }) {
  const { t, labels, messages } = useMessages();
  const { data, error, isLoading } = usePixelSharesQuery({ pixelId });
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
          width="600px"
        >
          {({ close }) => (
            <SimpleShareCreateForm
              createPath={`/pixels/${pixelId}/shares`}
              onSave={close}
              onCancel={close}
            />
          )}
        </DialogButton>
      </Row>
      {error ? (
        <ErrorMessage />
      ) : (
        <SimpleSharesTable data={shares} loading={isLoading} loadingRows={3} />
      )}
    </Column>
  );
}
