'use client';
import { LoadingButton } from '@umami/react-zen';
import { useApi } from '@/components/hooks/useApi';
import { useMessages } from '@/components/hooks/useMessages';

export function GscConnectButton({ websiteId }: { websiteId: string }) {
  const { post, useMutation } = useApi();
  const { t } = useMessages();

  const { mutate, isPending, error } = useMutation({
    mutationFn: () => post(`/websites/${websiteId}/search-console/connect`),
    onSuccess: result => {
      if (result?.authorizationUrl) {
        window.location.assign(result.authorizationUrl);
      }
    },
  });

  return (
    <div>
      <LoadingButton variant="primary" isLoading={isPending} onPress={() => mutate()}>
        {t('searchConsole.notConnected')}
      </LoadingButton>
      {error && <p role="alert">{error.message}</p>}
    </div>
  );
}
