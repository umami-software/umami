'use client';
import { Column, Field, FieldLabel, Grid, Heading, SearchSelect, Text } from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { ComboBox } from '@/components/common/ComboBox';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { InputsSkeleton, TableSkeleton } from '@/components/common/LoadingSkeletons';
import { Panel } from '@/components/common/Panel';
import {
  useEventDataPropertiesQuery,
  useMessages,
  usePropertyFieldsQuery,
} from '@/components/hooks';
import { PropertyChart } from '@/components/property-data/PropertyChart';
import { PropertyDateChart } from '@/components/property-data/PropertyDateChart';
import { PropertyNumericChart } from '@/components/property-data/PropertyNumericChart';
import { DATA_TYPE } from '@/lib/constants';
import type { PropertyMetric } from '@/lib/types';
import { EventDataPivotTable } from '../event-data/EventDataPivotTable';
import { BoardEventProperties } from './BoardEventProperties';

const PAGE_VIEWS = 'pageview';

const selectValueStyle = {
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap' as const,
};

export function EventProperties({ websiteId }: { websiteId: string }) {
  const [eventId, setEventId] = useState('');
  const [propertyName, setPropertyName] = useState('');
  const { t, labels, messages } = useMessages();

  const events = useEventDataPropertiesQuery(websiteId);
  const isPageView = eventId === PAGE_VIEWS;
  const noEvents = events.data?.length === 0;
  const pageViews = usePropertyFieldsQuery('pageview', websiteId, undefined, {
    enabled: Boolean(websiteId) && (isPageView || noEvents),
  });
  const pageViewLabel = t(labels.pageViews);
  const eventLabel = t(labels.event);

  const items = useMemo(() => {
    const byName = new Map<string, PropertyMetric[]>();

    for (const field of events.data ?? []) {
      if (!field.eventName) continue;

      const fields = byName.get(field.eventName) ?? [];
      fields.push(field);
      byName.set(field.eventName, fields);
    }

    const showEventType = byName.has(pageViewLabel);
    const options = Array.from(byName, ([eventName, fields]) => ({
      id: `event:${eventName}`,
      name: showEventType ? `${eventName} (${eventLabel})` : eventName,
      eventName,
      fields,
    }));

    options.unshift({
      id: PAGE_VIEWS,
      name: pageViewLabel,
      eventName: '',
      fields: pageViews.data ?? [],
    });

    return options;
  }, [events.data, pageViews.data, pageViewLabel, eventLabel]);

  const selectedEvent = items.find(item => item.id === eventId);
  const eventName = selectedEvent?.eventName;
  const properties = selectedEvent?.fields ?? [];
  const selectedFields = properties.filter(field => field.propertyName === propertyName);
  const [selectedProperty] = selectedFields;
  const noPageViewData = !properties.length || (propertyName && !selectedProperty);

  const handleEventChange = (value: string) => {
    const nextEvent = items.find(item => item.id === value);

    setEventId(value);
    if (
      isPageView !== (value === PAGE_VIEWS) ||
      !nextEvent?.fields.some(field => field.propertyName === propertyName)
    ) {
      setPropertyName('');
    }
  };

  return (
    <LoadingPanel
      isEmpty={noEvents && !pageViews.data?.length}
      isLoading={events.isLoading || (noEvents && pageViews.isLoading)}
      isFetching={events.isFetching || (noEvents && pageViews.isFetching)}
      error={events.error || (noEvents && pageViews.error)}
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
        {events.data && (
          <Grid
            columns={{ base: '1fr', md: 'repeat(auto-fill, minmax(300px, 1fr))' }}
            gap
            width="100%"
            style={{ minWidth: 0 }}
          >
            <Field style={{ minWidth: 0 }}>
              <FieldLabel>{t(labels.event)}</FieldLabel>
              <SearchSelect
                value={selectedEvent?.id ?? null}
                items={items}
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
                  selectedEvent ? (
                    <span style={selectValueStyle}>{selectedEvent.name}</span>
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
              items={[...new Set(properties.map(field => field.propertyName))]}
              inputValue={selectedEvent ? propertyName : ''}
              isLoading={isPageView && pageViews.isLoading}
              onInputValueChange={setPropertyName}
              disabled={!selectedEvent}
            />
          </Grid>
        )}
        {isPageView && pageViews.error && <ErrorMessage />}
        {isPageView && !pageViews.error && !pageViews.isLoading && noPageViewData && <Empty />}
        {isPageView && !pageViews.error && selectedProperty && (
          <BoardEventProperties
            key={propertyName}
            websiteId={websiteId}
            pageViews
            propertyName={propertyName}
            dataType={selectedFields.length === 1 ? selectedProperty.dataType : undefined}
          />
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
