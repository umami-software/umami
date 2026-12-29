'use client';
import { Column, Field, FieldLabel, Grid, Heading, SearchSelect, Text } from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { ComboBox } from '@/components/common/ComboBox';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { InputsSkeleton, TableSkeleton } from '@/components/common/LoadingSkeletons';
import { Panel } from '@/components/common/Panel';
import { useEventDataPropertiesQuery, useMessages } from '@/components/hooks';
import { PropertyChart } from '@/components/property-data/PropertyChart';
import { PropertyDateChart } from '@/components/property-data/PropertyDateChart';
import { PropertyNumericChart } from '@/components/property-data/PropertyNumericChart';
import { DATA_TYPE } from '@/lib/constants';
import { EventDataPivotTable } from '../event-data/EventDataPivotTable';

const selectValueStyle = {
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap' as const,
};

export function EventProperties({ websiteId }: { websiteId: string }) {
  const [eventName, setEventName] = useState('');
  const [propertyName, setPropertyName] = useState('');
  const { t, labels, messages } = useMessages();

  const { data, isLoading, isFetching, error } = useEventDataPropertiesQuery(websiteId);

  const eventNames = useMemo<string[]>(() => {
    if (!data) return [];
    return [...new Set<string>(data.map((e: { eventName: string }) => e.eventName))];
  }, [data]);

  const properties = useMemo(() => {
    if (!data || !eventName) return [];

    const seen = new Set<string>();

    return data
      .filter((field: { eventName: string }) => field.eventName === eventName)
      .filter((field: { propertyName: string; dataType: number }) => {
        if (seen.has(field.propertyName)) return false;
        seen.add(field.propertyName);

        return true;
      });
  }, [data, eventName]);

  const selectedProperty = useMemo(() => {
    return properties.find(
      (field: { propertyName: string; dataType: number }) => field.propertyName === propertyName,
    );
  }, [properties, propertyName]);

  const handleEventChange = (value: string) => {
    const nextProperties = new Set<string>(
      data
        ?.filter((field: { eventName: string }) => field.eventName === value)
        .map((field: { propertyName: string }) => field.propertyName) ?? [],
    );

    setEventName(value);
    setPropertyName(nextProperties.has(propertyName) ? propertyName : '');
  };

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      minHeight="300px"
      renderEmpty={() => (
        <Panel height="300px">
          <Empty />
        </Panel>
      )}
      renderLoading={() => (
        <Column gap="4">
          <InputsSkeleton count={2} />
          <TableSkeleton columns={3} rows={8} />
        </Column>
      )}
    >
      <Column gap="4" minWidth="0">
        {data && (
          <Grid
            columns={{ base: '1fr', md: 'repeat(auto-fill, minmax(300px, 1fr))' }}
            gap
            width="100%"
            style={{ minWidth: 0 }}
          >
            <Field style={{ minWidth: 0 }}>
              <FieldLabel>{t(labels.event)}</FieldLabel>
              <SearchSelect
                value={eventName || null}
                items={eventNames.map(name => ({ id: name, name }))}
                onValueChange={handleEventChange}
                maxHeight={400}
                searchPlaceholder={t(labels.search)}
                emptyMessage={t(messages.noResultsFound)}
                triggerProps={{
                  style: {
                    width: '100%',
                    justifyContent: 'space-between',
                    minWidth: 0,
                    maxWidth: '100%',
                    overflow: 'hidden',
                  },
                }}
                renderValue={
                  eventName ? (
                    <span style={selectValueStyle}>{eventName}</span>
                  ) : (
                    <Text color="muted" truncate>
                      {t(labels.selectEvent)}
                    </Text>
                  )
                }
              />
            </Field>
            <ComboBox
              label={t(labels.property)}
              items={properties.map((field: { propertyName: string }) => field.propertyName)}
              inputValue={propertyName}
              onInputValueChange={setPropertyName}
              disabled={!eventName}
            />
          </Grid>
        )}
        {eventName && propertyName && (
          <Column key={`${eventName}:${propertyName}`}>
            {(selectedProperty?.dataType === DATA_TYPE.string ||
              selectedProperty?.dataType === DATA_TYPE.boolean) && (
              <PropertyChart
                source="event"
                websiteId={websiteId}
                eventName={eventName}
                propertyName={propertyName}
              />
            )}
            {selectedProperty?.dataType === DATA_TYPE.number && (
              <PropertyNumericChart
                source="event"
                websiteId={websiteId}
                eventName={eventName}
                propertyName={propertyName}
              />
            )}
            {selectedProperty?.dataType === DATA_TYPE.date && (
              <PropertyDateChart
                source="event"
                websiteId={websiteId}
                eventName={eventName}
                propertyName={propertyName}
              />
            )}
            {selectedProperty?.dataType === DATA_TYPE.array && (
              <PropertyChart
                source="event"
                websiteId={websiteId}
                eventName={eventName}
                propertyName={propertyName}
                seriesType="array"
              />
            )}
          </Column>
        )}
        {eventName && (
          <Column gap="3" minWidth="0">
            <Heading size="base">{t(labels.sessions)}</Heading>
            <EventDataPivotTable websiteId={websiteId} eventName={eventName} />
          </Column>
        )}
      </Column>
    </LoadingPanel>
  );
}
