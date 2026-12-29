import { type Button, Icon, Row, SearchSelect, Skeleton, Text } from '@umami/react-zen';
import { type ComponentProps, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { useBoardQuery, useBoardsQuery, useMessages } from '@/components/hooks';
import { LayoutDashboard } from '@/components/icons';

export interface BoardSelectProps {
  boardId?: string;
  teamId?: string;
  isCollapsed?: boolean;
  buttonProps?: Omit<ComponentProps<typeof Button>, 'children'>;
  onChange?: (boardId: string) => void;
}

export function BoardSelect({
  boardId,
  teamId,
  isCollapsed,
  buttonProps,
  onChange,
}: BoardSelectProps) {
  const { t, labels, messages } = useMessages();
  const {
    data: board,
    isLoading: isBoardLoading,
    isFetching: isBoardFetching,
  } = useBoardQuery(boardId);
  const [search, setSearch] = useState('');
  const { data, isLoading } = useBoardsQuery({ teamId }, { search, pageSize: 20 });
  const listItems: { id: string; name: string }[] = data?.data || [];

  const selectedName = boardId
    ? (board?.id === boardId ? board?.name : undefined) ||
      listItems.find(item => item.id === boardId)?.name
    : undefined;
  const isResolvingSelection =
    !!boardId && !selectedName && (isBoardLoading || isBoardFetching || isLoading);

  const handleChange = (id: string) => {
    onChange?.(id);
  };

  const renderValue = () => {
    if (isCollapsed) {
      return '';
    }

    return (
      <Row alignItems="center" gap="1.5" minWidth="0">
        <Icon style={{ flexShrink: 0 }}>
          <LayoutDashboard />
        </Icon>
        {isResolvingSelection ? (
          <Skeleton style={{ height: 'var(--space-3_5)', width: 'var(--space-24)' }} />
        ) : (
          <Text truncate>{selectedName}</Text>
        )}
      </Row>
    );
  };

  return (
    <SearchSelect
      value={boardId ?? null}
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
        'aria-label': t(labels.boards),
        ...buttonProps,
        style: isCollapsed
          ? { justifyContent: 'start', ...buttonProps?.style }
          : buttonProps?.style,
      }}
    />
  );
}
