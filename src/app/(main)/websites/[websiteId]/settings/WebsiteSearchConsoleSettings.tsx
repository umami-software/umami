'use client';

import { Button, Column, Heading, ListItem, Loading, Row, Select, Text } from '@umami/react-zen';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { useApi, useSubscription } from '@/components/hooks';
import { Search } from '@/components/icons';
import { GscConnectButton } from '../search-console/GscConnectButton';

interface SearchConsoleConnection {
  connected: boolean;
  googleEmail: string | null;
  propertyUrl: string | null;
}

interface SearchConsoleProperties {
  googleEmail: string;
  properties: {
    siteUrl: string;
    permissionLevel: string;
  }[];
  selectedProperty: string | null;
}

export function WebsiteSearchConsoleSettings({ websiteId }: { websiteId: string }) {
  const { cloudMode } = useSubscription();

  if (cloudMode) return null;

  return <SelfHostedSearchConsoleSettings websiteId={websiteId} />;
}

function SelfHostedSearchConsoleSettings({ websiteId }: { websiteId: string }) {
  const { get, post, del, useQuery, useMutation } = useApi();
  const queryClient = useQueryClient();
  const t = useTranslations('searchConsole');

  const [selectedProperty, setSelectedProperty] = useState('');
  const [isDisconnected, setIsDisconnected] = useState(false);

  const connectionQuery = useQuery<SearchConsoleConnection>({
    queryKey: ['search-console:connection', websiteId],
    queryFn: () => get(`/websites/${websiteId}/search-console/connection`),
    enabled: !!websiteId,
    staleTime: 30_000,
  });

  const propertiesQuery = useQuery<SearchConsoleProperties>({
    queryKey: ['search-console:properties', websiteId],
    queryFn: () => get(`/websites/${websiteId}/search-console/properties`),
    enabled: !!websiteId && !!connectionQuery.data?.connected,
    staleTime: 30_000,
    retry: false,
  });

  const data = propertiesQuery.data;
  const connection = connectionQuery.data;

  useEffect(() => {
    if (data) setSelectedProperty(data.selectedProperty || '');
  }, [data]);

  const invalidateSearchConsole = async () => {
    await queryClient.cancelQueries({
      queryKey: ['search-console'],
    });

    queryClient.removeQueries({
      queryKey: ['search-console'],
    });

    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ['search-console:properties', websiteId],
      }),
      queryClient.invalidateQueries({
        queryKey: ['search-console:connection', websiteId],
      }),
    ]);
  };

  const {
    mutate: saveProperty,
    isPending: isSaving,
    error: saveError,
  } = useMutation({
    mutationFn: () =>
      post(`/websites/${websiteId}/search-console/properties`, {
        propertyUrl: selectedProperty,
      }),
    onSuccess: invalidateSearchConsole,
  });

  const {
    mutate: removeProperty,
    isPending: isRemovingProperty,
    error: removePropertyError,
  } = useMutation({
    mutationFn: () => del(`/websites/${websiteId}/search-console/properties`),
    onSuccess: async () => {
      setSelectedProperty('');
      await invalidateSearchConsole();
    },
  });

  const {
    mutate: disconnectAccount,
    isPending: isDisconnecting,
    error: disconnectError,
  } = useMutation({
    mutationFn: () => del(`/websites/${websiteId}/search-console/disconnect`),
    onSuccess: async () => {
      setIsDisconnected(true);
      setSelectedProperty('');
      await invalidateSearchConsole();
    },
  });

  const selectedIsValid = !!data?.properties.some(
    property => property.siteUrl === selectedProperty,
  );

  const handleRemoveProperty = () => {
    if (
      window.confirm(
        t('removePropertyConfirm', {
          property: data?.selectedProperty || '',
        }),
      )
    ) {
      removeProperty();
    }
  };

  const handleDisconnect = () => {
    if (
      window.confirm(
        t('disconnectConfirm', {
          email: connection?.googleEmail || t('genericGoogleAccount'),
        }),
      )
    ) {
      disconnectAccount();
    }
  };

  if (connectionQuery.isLoading) {
    return <Loading placement="inline" />;
  }

  if (isDisconnected || !connection?.connected) {
    return (
      <Column gap="3">
        <Column gap="1">
          <Heading size="lg">{t('settingsTitle')}</Heading>
          <Text>{t('connectDescription')}</Text>
        </Column>
        <EmptyPlaceholder
          icon={<Search />}
          title={t('notConnected')}
          description={
            connectionQuery.error?.message ||
            t('notConnectedDescription')
          }
        >
          <GscConnectButton websiteId={websiteId} />
        </EmptyPlaceholder>
      </Column>
    );
  }

  const busy = isRemovingProperty || isSaving || isDisconnecting;

  return (
    <Column gap="3">
      <Column gap="1">
        <Heading size="lg">{t('settingsTitle')}</Heading>
        <Text>{t('settingsDescription')}</Text>
      </Column>

      <Column gap="1">
        <Text color="secondary">{t('connectedAccount')}</Text>
        <Text>{connection.googleEmail || t('accountConnected')}</Text>
      </Column>

      {propertiesQuery.isLoading ? (
        <Loading placement="inline" />
      ) : propertiesQuery.error ? (
        <Text color="secondary">{t('propertiesLoadError')}</Text>
      ) : data && data.properties.length > 0 ? (
        <>
          <Column gap="1">
            <Text>{t('property')}</Text>
            <Select
              placeholder={t('selectProperty')}
              value={selectedProperty || null}
              onChange={value => setSelectedProperty(value as string)}
            >
              {data.properties.map(property => (
                <ListItem key={property.siteUrl} id={property.siteUrl}>
                  {property.siteUrl} ·{' '}
                  {property.permissionLevel.replaceAll('_', ' ').toLowerCase()}
                </ListItem>
              ))}
            </Select>
          </Column>

          {saveError && <p role="alert">{saveError.message}</p>}
          {removePropertyError && <p role="alert">{removePropertyError.message}</p>}

          <Row justifyContent="flex-end" alignItems="center" gap="2">
            {data.selectedProperty && (
              <Button
                variant="outline"
                isDisabled={busy}
                onPress={handleRemoveProperty}
              >
                {isRemovingProperty ? t('removingProperty') : t('removeProperty')}
              </Button>
            )}

            <Button
              variant="primary"
              isDisabled={
                !selectedIsValid ||
                busy ||
                selectedProperty === data.selectedProperty
              }
              onPress={() => saveProperty()}
            >
              {isSaving ? t('savingProperty') : t('saveProperty')}
            </Button>
          </Row>
        </>
      ) : data ? (
        <Text>{t('noProperties')}</Text>
      ) : null}

      {disconnectError && <p role="alert">{disconnectError.message}</p>}

      <Column gap="2">
        <Heading size="lg">{t('disconnectAccount')}</Heading>
        <Text color="secondary">{t('disconnectDescription')}</Text>

        <Row justifyContent="flex-end">
          <Button
            variant="outline"
            isDisabled={busy}
            onPress={handleDisconnect}
          >
            {isDisconnecting ? t('disconnecting') : t('disconnect')}
          </Button>
        </Row>
      </Column>
    </Column>
  );
}
