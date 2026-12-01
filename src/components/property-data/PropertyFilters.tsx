'use client';
import {
  Button,
  Column,
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Grid,
  Icon,
  List,
  ListItem,
  Row,
  Skeleton,
} from '@umami/react-zen';
import { format } from 'date-fns';
import { Empty } from '@/components/common/Empty';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { ListSkeleton } from '@/components/common/LoadingSkeletons';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { ScrollableDropdownMenuContent } from '@/components/common/ScrollableDropdownMenuContent';
import { useMessages, useMobile, usePropertyFieldsQuery } from '@/components/hooks';
import type { PropertyDataSource } from '@/components/hooks/queries/usePropertyFieldsQuery';
import { Plus } from '@/components/icons';
import { DATA_TYPE, OPERATORS } from '@/lib/constants';
import type { PropertyFilter } from '@/lib/types';
import { PropertyFilterRecord } from './PropertyFilterRecord';

const propertyNameStyle = {
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap' as const,
};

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
        <Row display={{ base: 'flex', md: 'none' }} alignItems="flex-start">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
              <Icon>
                <Plus />
              </Icon>
            </DropdownMenuTrigger>
            <ScrollableDropdownMenuContent
              side="bottom"
              align="start"
              style={{ width: 'auto', maxHeight: 'calc(100vh - 2rem)' }}
            >
              {(fields as any[]).map(field => (
                <DropdownMenuItem
                  key={`${field.propertyName}:${field.dataType}`}
                  onClick={() => handleAdd(field)}
                >
                  <span title={field.propertyName} style={propertyNameStyle}>
                    {field.propertyName}
                  </span>
                </DropdownMenuItem>
              ))}
            </ScrollableDropdownMenuContent>
          </DropdownMenu>
        </Row>
        <Column
          display={{ base: 'none', md: 'flex' }}
          border="right"
          marginRight="6"
          alignSelf="stretch"
          minHeight="0"
        >
          <OverlayScrollArea showScrollIndicators style={{ flex: 1 }}>
            <Column paddingRight="3">
              <List>
                {(fields as any[]).map(field => (
                  <ListItem
                    key={`${field.propertyName}:${field.dataType}`}
                    value={`${field.propertyName}:${field.dataType}`}
                    onClick={() => handleAdd(field)}
                  >
                    <span title={field.propertyName} style={propertyNameStyle}>
                      {field.propertyName}
                    </span>
                  </ListItem>
                ))}
              </List>
            </Column>
          </OverlayScrollArea>
        </Column>
        <OverlayScrollArea scrollbarGutter style={{ contain: 'layout' }}>
          <Column gapY="4">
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
