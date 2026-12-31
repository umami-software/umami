import { Column, Field, FieldLabel, Grid, Row } from '@umami/react-zen';
import { endOfDay, subMonths } from 'date-fns';
import type { Key } from 'react';
import { Empty } from '@/components/common/Empty';
import { FilterRecord } from '@/components/common/FilterRecord';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { type FieldGroup, useFields, useMessages, useMobile } from '@/components/hooks';
import { FilterFieldNav } from '@/components/input/FilterFieldNav';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { fieldName } from '@/lib/filter-set';
import { isSearchOperator, joinFilterValues, splitFilterValues } from '@/lib/params';

export interface FieldFiltersProps {
  websiteId?: string;
  value?: { name: string; operator: string; value: string }[];
  exclude?: string[];
  match?: string;
  onChange?: (data: any) => void;
  onMatchChange?: (match: string) => void;
}

export function FieldFilters({
  websiteId,
  value: valueProp,
  exclude = [],
  match = 'all',
  onChange,
  onMatchChange,
}: FieldFiltersProps) {
  // Segments saved through the API, or by older versions, may have no filters.
  const value = valueProp ?? [];
  const { t, labels, messages } = useMessages();
  const { fields, groupLabels } = useFields();
  const startDate = subMonths(endOfDay(new Date()), 6);
  const endDate = endOfDay(new Date());
  const { isMobile, isPhone } = useMobile();
  const matchItems = [
    { value: 'all', label: t(labels.matchAll) },
    { value: 'any', label: t(labels.matchAny) },
  ];

  const groupedFields = fields
    .filter(({ name }) => !exclude.includes(name))
    .reduce(
      (acc, field) => {
        const group = field.group;
        if (!acc[group]) {
          acc[group] = [];
        }
        acc[group].push(field);
        return acc;
      },
      {} as Record<FieldGroup, typeof fields>,
    );

  const navGroups = groupLabels.map(({ key, label }) => ({
    id: key,
    label,
    items: (groupedFields[key] ?? []).map(field => ({ id: field.name, label: field.filterLabel })),
  }));

  const updateFilter = (index: number, props: Record<string, any>) => {
    onChange(value.map((filter, i) => (i === index ? { ...filter, ...props } : filter)));
  };

  const handleAdd = (name: Key) => {
    onChange(value.concat({ name: name.toString(), operator: 'eq', value: '' }));
  };

  const handleChange = (index: number, val: Key) => {
    updateFilter(index, { value: val });
  };

  const handleSelect = (index: number, operator: Key) => {
    const filter = value[index];
    const isSearch = isSearchOperator(operator);

    // Search operators hold plain text, the others a list of values.
    if (isSearch !== isSearchOperator(filter.operator)) {
      updateFilter(index, {
        operator,
        value: isSearch
          ? splitFilterValues(filter.value).join(',')
          : joinFilterValues([filter.value]),
      });
    } else {
      updateFilter(index, { operator });
    }
  };

  const handleRemove = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  return (
    <Grid
      columns={{ base: '1fr', md: '180px 1fr' }}
      overflow="hidden"
      gapY="6"
      // In a container with a bounded height, the nav and the filters each scroll on their own.
      style={{ minHeight: 0, gridTemplateRows: isPhone ? 'auto minmax(0, 1fr)' : 'minmax(0, 1fr)' }}
    >
      <FilterFieldNav
        groups={navGroups}
        onSelect={handleAdd}
        // Opens beside its button, as the menu is only offered on narrow screens.
        menuSide="left"
        menuAlign="center"
      />
      <OverlayScrollArea scrollbarGutter style={{ contain: 'layout' }}>
        <Column gapY="4" minHeight="100%">
          {onMatchChange && (
            <Row alignItems="center" gap>
              <Field>
                <FieldLabel>{t(labels.match)}</FieldLabel>
                <SegmentedControl
                  items={matchItems}
                  value={match}
                  onChange={onMatchChange}
                  aria-label={t(labels.match)}
                />
              </Field>
            </Row>
          )}
          {value.map((filter, index) => {
            return (
              <FilterRecord
                key={`${filter.name}-${index}`}
                websiteId={websiteId}
                startDate={startDate}
                endDate={endDate}
                {...filter}
                type={fieldName(filter.name)}
                onSelect={(_name, operator) => handleSelect(index, operator)}
                onRemove={() => handleRemove(index)}
                onChange={(_name, val) => handleChange(index, val)}
              />
            );
          })}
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
  );
}
