import { Button, Row } from '@umami/react-zen';
import { PageHeader } from '@/components/common/PageHeader';
import { useBoard, useMessages, useNavigation } from '@/components/hooks';

export function DashboardEditHeader() {
  const { saveBoard, isPending } = useBoard();
  const { t, labels } = useMessages();
  const { router, renderUrl } = useNavigation();

  const handleSave = async () => {
    await saveBoard();
    router.push(renderUrl('/dashboard', false));
  };

  return (
    <PageHeader title={t(labels.dashboard)}>
      <Row gap="3">
        <Button variant="ghost" onClick={() => router.push(renderUrl('/dashboard', false))}>
          {t(labels.cancel)}
        </Button>
        <Button onClick={handleSave} loading={isPending}>
          {t(labels.save)}
        </Button>
      </Row>
    </PageHeader>
  );
}
