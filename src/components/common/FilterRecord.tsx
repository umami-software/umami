import {
  Button,
  Column,
  Grid,
  Icon,
  Label,
  SearchSelect,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TextField,
} from '@umami/react-zen';
import { useEffect, useMemo, useState } from 'react';
import { useFilters, useFormat, useMessages, useWebsiteValuesQuery } from '@/components/hooks';
import { X } from '@/components/icons';
import { isSearchOperator, joinFilterValues, splitFilterValues } from '@/lib/params';

export interface FilterRecordProps {
  websiteId?: string;
  type: string;
  startDate: Date;
  endDate: Date;
  name: string;
  operator: string;
  value: string | string[];
  onSelect?: (name: string, value: any) => void;
  onRemove?: (name: string) => void;
  onChange?: (name: string, value: string) => void;
}

function getSelectedValues(value: string | string[], operator: string) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  return isSearchOperator(operator) ? [value] : splitFilterValues(value);
}

export function FilterRecord({
  websiteId,
  type,
  startDate,
  endDate,
  name,
  operator,
  value,
  onSelect,
  onRemove,
  onChange,
}: FilterRecordProps) {
  const { fields, operators } = useFilters();
  const isSearch = isSearchOperator(operator);
  const [selected, setSelected] = useState<string[]>(() => getSelectedValues(value, operator));
  const [search, setSearch] = useState('');
  const { formatValue } = useFormat();
  const { data, isLoading } = useWebsiteValuesQuery({
    websiteId,
    type,
    search,
    startDate,
    endDate,
  });
  const { t, labels, messages } = useMessages();
  const values = useMemo(() => {
    const found: string[] = data?.filter(({ value }) => value).map(({ value }) => value) ?? [];
    // Before any search, also list the selected values, so each badge gets its formatted label
    // even when a value is not among the most common ones the query returns.
    return search ? found : [...new Set([...found, ...selected])];
  }, [data, search, selected]);
  const items = values.map(value => ({ id: value, name: formatValue(value, type) }));
  const operatorItems = operators
    .filter(({ type }) => type === 'string')
    .map(({ name, label }: any) => ({ value: name, label }));

  useEffect(() => {
    setSelected(getSelectedValues(value, operator));
  }, [operator, value]);

  const handleSearch = (value: string) => {
    setSearch(value);
  };

  const handleSelectOperator = (value: any) => {
    onSelect?.(name, value);
  };

  const handleSelectValue = (value: string) => {
    setSelected([value]);
    onChange?.(name, value);
  };

  const handleMultiSelectValue = (values: string[]) => {
    setSelected(values);
    onChange?.(name, joinFilterValues(values));
  };

  return (
    <Column gap="2">
      <Label>{fields.find(f => f.name === name)?.label}</Label>
      <Grid columns="1fr auto" gap>
        <Grid columns={{ base: '1fr', md: '200px 1fr' }} gap>
          <Select items={operatorItems} value={operator} onValueChange={handleSelectOperator}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {operatorItems.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {isSearch && (
            <TextField
              value={selected[0] || ''}
              defaultValue={selected[0] || ''}
              onValueChange={handleSelectValue}
            />
          )}
          {!isSearch && (
            <SearchSelect
              multiple
              items={items}
              value={selected}
              onValueChange={handleMultiSelectValue}
              filter={null}
              onSearch={handleSearch}
              isLoading={isLoading}
              placeholder={t(labels.select)}
              searchPlaceholder={t(labels.search)}
              emptyMessage={t(messages.noResultsFound)}
              maxHeight="min(320px, calc(100dvh - 8rem))"
              triggerProps={{ className: 'w-full min-w-0' }}
            />
          )}
        </Grid>
        <Column justifyContent="flex-start">
          <Button variant="outline" onClick={() => onRemove?.(name)}>
            <Icon>
              <X />
            </Icon>
          </Button>
        </Column>
      </Grid>
    </Column>
  );
}
