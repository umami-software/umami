import { type Button, Icon, Row, SearchSelect, Skeleton, Text } from '@umami/react-zen';
import { type ComponentProps, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { useLinkQuery, useLinksQuery, useMessages } from '@/components/hooks';
import { Link } from '@/components/icons';

export interface LinkSelectProps {
  linkId?: string;
  teamId?: string;
  isCollapsed?: boolean;
  placeholder?: string;
  buttonProps?: Omit<ComponentProps<typeof Button>, 'children'>;
  onChange?: (linkId: string) => void;
}

export function LinkSelect({
  linkId,
  teamId,
  isCollapsed,
  placeholder,
  buttonProps,
  onChange,
}: LinkSelectProps) {
  const { t, labels, messages } = useMessages();
  const { data: link, isLoading: isLinkLoading, isFetching: isLinkFetching } = useLinkQuery(linkId);
  const [search, setSearch] = useState('');
  const { data, isLoading } = useLinksQuery({ teamId }, { search, pageSize: 20 });
  const listItems: { id: string; name: string }[] = data?.data || [];

  const selectedName = linkId
    ? (link?.id === linkId ? link?.name : undefined) ||
      listItems.find(item => item.id === linkId)?.name
    : undefined;
  const isResolvingSelection =
    !!linkId && !selectedName && (isLinkLoading || isLinkFetching || isLoading);

  const handleChange = (id: string) => {
    onChange?.(id);
  };

  const renderValue = () => {
    if (isCollapsed) {
      return '';
    }

    const value = selectedName || placeholder || t(labels.link);

    return (
      <Row alignItems="center" gap="1.5" minWidth="0">
        <Icon style={{ flexShrink: 0 }}>
          <Link />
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
      value={linkId ?? null}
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
        'aria-label': t(labels.link),
        ...buttonProps,
        style: isCollapsed
          ? { justifyContent: 'start', ...buttonProps?.style }
          : buttonProps?.style,
      }}
    />
  );
}
