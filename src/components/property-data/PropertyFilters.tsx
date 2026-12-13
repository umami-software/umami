'use client';
import { Column, Grid, Row, Skeleton } from '@umami/react-zen';
import { format } from 'date-fns';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { ListSkeleton } from '@/components/common/LoadingSkeletons';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { useMessages, useMobile, usePropertyFieldsQuery } from '@/components/hooks';
import type { PropertyDataSource } from '@/components/hooks/queries/usePropertyFieldsQuery';
import { FilterFieldNav } from '@/components/input/FilterFieldNav';
import { DATA_TYPE, OPERATORS } from '@/lib/constants';
import type { PropertyFilter } from '@/lib/types';
import { PropertyFilterRecord } from './PropertyFilterRecord';

export function PropertyFilters({
  source,
  websiteId,
  eventName,
  fields: providedFields,
  value: valueProp,
  onChange,
}: {
  source: PropertyDataSource;
  websiteId: string;
  eventName?: string;
  fields?: Array<{ propertyName: string; dataType: number }>;
  value?: PropertyFilter[] | null;
  onChange: (filters: PropertyFilter[]) => void;
}) {
  // Segments saved before session property filters existed have no value for this field.
  const value = valueProp ?? [];
  const { t, messages } = useMessages();
  const { isMobile, isPhone } = useMobile();
  const {
    data: queriedFields,
    isLoading,
    isFetching,
  } = usePropertyFieldsQuery(source, websiteId, eventName, {
    enabled: !providedFields,
  });
  // A property can be stored under multiple data types. Collapse to the dominant
  // one: results are ordered by session count, so first-wins keeps the most common.
  const seen = new Set<string>();
  const fields = (providedFields ?? queriedFields ?? []).filter(
    (field: { propertyName: string }) => {
      if (seen.has(field.propertyName)) return false;
      seen.add(field.propertyName);

      return true;
    },
  );

  const handleAdd = (field: { propertyName: string; dataType: number }) => {
    const { propertyName } = field;
    const dataType: number = field.dataType ?? DATA_TYPE.string;

    onChange([
      ...value,
      {
        propertyName,
        dataType,
        operator:
          dataType === DATA_TYPE.date
            ? OPERATORS.before
            : dataType === DATA_TYPE.array
              ? OPERATORS.contains
              : OPERATORS.equals,
        value:
          dataType === DATA_TYPE.boolean
            ? 'true'
            : dataType === DATA_TYPE.date
              ? format(new Date(), 'yyyy-MM-dd')
              : '',
      },
    ]);
  };

  return (
    <LoadingPanel
      data={fields}
      isLoading={!providedFields && isLoading}
      isFetching={!providedFields && isFetching}
      isEmpty={!fields.length}
      height={isMobile ? undefined : '100%'}
      minHeight={isMobile ? '120px' : undefined}
      renderLoading={() =>
        isMobile ? (
          <Skeleton style={{ width: 32, height: 32, borderRadius: 8 }} />
        ) : (
          <Grid columns="180px 1fr" style={{ height: '100%' }}>
            <Column border="right" paddingRight="3" marginRight="6">
              <ListSkeleton rows={8} />
            </Column>
          </Grid>
        )
      }
    >
      <Grid
        columns={{ base: '1fr', md: '180px 1fr' }}
        overflow="hidden"
        gapY="6"
        // In a container with a bounded height, the nav and the filters each scroll on their own.
        style={{
          minHeight: isMobile ? 0 : '100%',
          height: isMobile ? undefined : '100%',
          alignContent: isMobile ? 'start' : 'stretch',
          gridTemplateRows: isPhone ? 'auto minmax(0, 1fr)' : 'minmax(0, 1fr)',
        }}
      >
        <FilterFieldNav
          groups={[
            {
              id: 'properties',
              items: (fields as any[]).map(field => ({
                id: `${field.propertyName}:${field.dataType}`,
                label: field.propertyName,
              })),
            },
          ]}
          onSelect={id =>
            handleAdd(
              (fields as any[]).find(field => `${field.propertyName}:${field.dataType}` === id),
            )
          }
        />
        <OverlayScrollArea scrollbarGutter style={{ contain: 'layout' }}>
          <Column gapY="4" minHeight="100%">
            {value.map((filter, index) => (
              <PropertyFilterRecord
                key={`${filter.propertyName}-${index}`}
                source={source}
                websiteId={websiteId}
                eventName={eventName}
                filter={filter}
                filters={value}
                onChange={nextFilter =>
                  onChange(value.map((item, i) => (i === index ? nextFilter : item)))
                }
                onRemove={() => onChange(value.filter((_, i) => i !== index))}
              />
            ))}
            {!value.length &&
              (isMobile ? (
                <Row
                  color="muted"
                  justifyContent="center"
                  width="100%"
                  minHeight="70px"
                  style={{ paddingTop: '24px' }}
                >
                  {t(messages.nothingSelected)}
                </Row>
              ) : (
                <Empty message={t(messages.nothingSelected)} />
              ))}
          </Column>
        </OverlayScrollArea>
      </Grid>
    </LoadingPanel>
  );
}
