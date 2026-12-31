import { type Button, Icon, Row, SearchSelect, Skeleton, Text } from '@umami/react-zen';
import { type ComponentProps, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { useMessages, usePixelQuery, usePixelsQuery } from '@/components/hooks';
import { Grid2x2 } from '@/components/icons';

export interface PixelSelectProps {
  pixelId?: string;
  teamId?: string;
  isCollapsed?: boolean;
  placeholder?: string;
  buttonProps?: Omit<ComponentProps<typeof Button>, 'children'>;
  onChange?: (pixelId: string) => void;
}

export function PixelSelect({
  pixelId,
  teamId,
  isCollapsed,
  placeholder,
  buttonProps,
  onChange,
}: PixelSelectProps) {
  const { t, labels, messages } = useMessages();
  const {
    data: pixel,
    isLoading: isPixelLoading,
    isFetching: isPixelFetching,
  } = usePixelQuery(pixelId);
  const [search, setSearch] = useState('');
  const { data, isLoading } = usePixelsQuery({ teamId }, { search, pageSize: 20 });
  const listItems: { id: string; name: string }[] = data?.data || [];

  const selectedName = pixelId
    ? (pixel?.id === pixelId ? pixel?.name : undefined) ||
      listItems.find(item => item.id === pixelId)?.name
    : undefined;
  const isResolvingSelection =
    !!pixelId && !selectedName && (isPixelLoading || isPixelFetching || isLoading);

  const handleChange = (id: string) => {
    onChange?.(id);
  };

  const renderValue = () => {
    if (isCollapsed) {
      return '';
    }

    const value = selectedName || placeholder || t(labels.pixel);

    return (
      <Row alignItems="center" gap="1.5" minWidth="0">
        <Icon style={{ flexShrink: 0 }}>
          <Grid2x2 />
        </Icon>
        {isResolvingSelection ? (
          <Skeleton style={{ height: 'var(--space-3_5)', width: 'var(--space-24)' }} />
        ) : (
          <Text truncate color={selectedName ? undefined : 'muted'}>
            {value}
          </Text>
        )}
      </Row>
    );
  };

  return (
    <SearchSelect
      value={pixelId ?? null}
      items={listItems}
      filter={null}
      isLoading={isLoading}
      onSearch={setSearch}
      onValueChange={handleChange}
      renderValue={renderValue()}
      searchPlaceholder={t(labels.search)}
      emptyMessage={<Empty message={t(messages.noResultsFound)} />}
      contentProps={{ style: { width: 280 } }}
      maxHeight={480}
      triggerProps={{
        'aria-label': t(labels.pixel),
        ...buttonProps,
        style: isCollapsed
          ? { justifyContent: 'start', ...buttonProps?.style }
          : buttonProps?.style,
      }}
    />
  );
}
