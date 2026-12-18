'use client';

import { Button, Column, Heading, ListItem, Loading, Row, Select, Text } from '@umami/react-zen';
import { useEffect, useState } from 'react';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { useApi } from '@/components/hooks/useApi';
import { Search } from '@/components/icons';
import { GscConnectButton } from '../search-console/GscConnectButton';

interface SearchConsoleProperties {
  googleEmail: string;
  properties: {
    siteUrl: string;
    permissionLevel: string;
  }[];
  selectedProperty: string | null;
}

export function WebsiteSearchConsoleSettings({ websiteId }: { websiteId: string }) {
  const { get, post, del, useQuery, useMutation } = useApi();

  const [selectedProperty, setSelectedProperty] = useState('');
  const [isDisconnected, setIsDisconnected] = useState(false);

  const { data, isLoading, error, refetch } = useQuery<SearchConsoleProperties>({
    queryKey: ['search-console:properties', websiteId],
    queryFn: () => get(`/websites/${websiteId}/search-console/properties`),
    enabled: !!websiteId,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (data) {
      setSelectedProperty(data.selectedProperty || '');
    }
  }, [data]);

  const {
    mutate: saveProperty,
    isPending: isSaving,
    error: saveError,
  } = useMutation({
    mutationFn: () =>
      post(`/websites/${websiteId}/search-console/properties`, {
        propertyUrl: selectedProperty,
      }),
    onSuccess: async () => {
      await refetch();
    },
  });

  const {
    mutate: removeProperty,
    isPending: isRemovingProperty,
    error: removePropertyError,
  } = useMutation({
    mutationFn: () => del(`/websites/${websiteId}/search-console/properties`),
    onSuccess: async () => {
      setSelectedProperty('');
      await refetch();
    },
  });

  const {
    mutate: disconnectAccount,
    isPending: isDisconnecting,
    error: disconnectError,
  } = useMutation({
    mutationFn: () => del(`/websites/${websiteId}/search-console/disconnect`),
    onSuccess: () => {
      setIsDisconnected(true);
      setSelectedProperty('');
    },
  });

  const selectedIsValid = !!data?.properties.some(
    property => property.siteUrl === selectedProperty,
  );

  const handleRemoveProperty = () => {
    if (
      window.confirm(
        `Remove the Search Console property "${data?.selectedProperty}" from this Umami website? Your Google account will remain connected.`,
      )
    ) {
      removeProperty();
    }
  };

  const handleDisconnect = () => {
    if (
      window.confirm(
        `Disconnect ${data?.googleEmail} from Umami? This will remove its Search Console connection and property mappings from every website using this shared connection. Your Google account and Google Search Console properties will not be deleted.`,
      )
    ) {
      disconnectAccount();
    }
  };

  if (isLoading) {
    return <Loading placement="inline" />;
  }

  if (isDisconnected || !data) {
    return (
      <Column gap="3">
        <Column gap="1">
          <Heading size="lg">Google Search Console</Heading>
          <Text>
            Connect your Google account to access Search Console performance data for this website.
          </Text>
        </Column>

        <EmptyPlaceholder
          icon={<Search />}
          title="Google Search Console is not connected"
          description={
            error?.message || 'Connect your Google account to select a Search Console property.'
          }
        >
          <GscConnectButton websiteId={websiteId} />
        </EmptyPlaceholder>
      </Column>
    );
  }

  return (
    <Column gap="3">
      <Column gap="1">
        <Heading size="lg">Google Search Console</Heading>
        <Text>
          Manage the Google account and Search Console property connected to this website.
        </Text>
      </Column>

      <Column gap="1">
        <Text color="secondary">Connected Google account</Text>
        <Text>{data.googleEmail}</Text>
      </Column>

      {data.properties.length > 0 ? (
        <>
          <Column gap="1">
            <Text>Search Console property</Text>

            <Select
              placeholder="Select a property"
              value={selectedProperty || null}
              onChange={value => setSelectedProperty(value as string)}
            >
              {data.properties.map(property => (
                <ListItem key={property.siteUrl} id={property.siteUrl}>
                  {property.siteUrl} · {property.permissionLevel.replaceAll('_', ' ').toLowerCase()}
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
                isDisabled={isRemovingProperty || isSaving || isDisconnecting}
                onPress={handleRemoveProperty}
              >
                {isRemovingProperty ? 'Removing…' : 'Remove property'}
              </Button>
            )}

            <Button
              variant="primary"
              isDisabled={
                !selectedIsValid ||
                isSaving ||
                isRemovingProperty ||
                isDisconnecting ||
                selectedProperty === data.selectedProperty
              }
              onPress={() => saveProperty()}
            >
              {isSaving ? 'Saving…' : 'Save property'}
            </Button>
          </Row>
        </>
      ) : (
        <Text>
          This Google account does not currently have access to any Search Console properties. Grant
          access in Google Search Console and reload this page.
        </Text>
      )}

      {disconnectError && <p role="alert">{disconnectError.message}</p>}

      <Column gap="2">
        <Heading size="lg">Disconnect Google account</Heading>
        <Text color="secondary">
          This removes the stored Google connection and all property mappings associated with it,
          including mappings used by other websites. It does not delete your Google account or
          Search Console properties.
        </Text>

        <Row justifyContent="flex-end">
          <Button
            variant="outline"
            isDisabled={isDisconnecting || isRemovingProperty || isSaving}
            onPress={handleDisconnect}
          >
            {isDisconnecting ? 'Disconnecting…' : 'Disconnect account'}
          </Button>
        </Row>
      </Column>
    </Column>
  );
}
