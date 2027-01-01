import { Alert, AlertTitle, Button, Column, Row } from '@umami/react-zen';
import { useCallback, useEffect, useState } from 'react';
import { useMessages } from '@/components/hooks';
import { REPO_URL, VERSION_CHECK } from '@/lib/constants';
import { setUserConfig } from '@/store/user-config';
import { checkVersion, useVersion } from '@/store/version';

export function UpdateNotice({ user, config }) {
  const { t, labels, messages } = useMessages();
  const { latest, checked, hasUpdate, releaseUrl } = useVersion();
  const [dismissed, setDismissed] = useState(checked);

  const allowUpdate =
    process.env.NODE_ENV === 'production' &&
    user?.isAdmin &&
    !config?.updatesDisabled &&
    !config?.privateMode &&
    !process.env.cloudMode &&
    !dismissed;

  const updateCheck = useCallback(() => {
    setUserConfig(VERSION_CHECK, { version: latest, time: Date.now() });
  }, [latest]);

  function handleViewClick() {
    updateCheck();
    setDismissed(true);
    open(releaseUrl || REPO_URL, '_blank');
  }

  function handleDismissClick() {
    updateCheck();
    setDismissed(true);
  }

  useEffect(() => {
    if (allowUpdate) {
      checkVersion();
    }
  }, [allowUpdate]);

  if (!allowUpdate || !hasUpdate) {
    return null;
  }

  return (
    <Column
      justifyContent="center"
      alignItems="center"
      position="fixed"
      top="10px"
      width="100%"
      zIndex={40}
      pointerEvents="none"
    >
      <Row width="600px" pointerEvents="auto">
        <Alert
          style={{
            padding: 'var(--space-4) var(--space-5)',
            boxShadow: 'var(--shadow-lg)',
            width: '100%',
          }}
        >
          <AlertTitle>{t(messages.newVersionAvailable, { version: `v${latest}` })}</AlertTitle>
          <Row gap="3" paddingTop="2">
            <Button onClick={handleViewClick}>{t(labels.viewDetails)}</Button>
            <Button variant="outline" onClick={handleDismissClick}>
              {t(labels.dismiss)}
            </Button>
          </Row>
        </Alert>
      </Row>
    </Column>
  );
}
