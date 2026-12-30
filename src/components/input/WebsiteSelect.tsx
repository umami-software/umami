import { type Button, Icon, Row, SearchSelect, Skeleton, Text } from '@umami/react-zen';
import { type ComponentProps, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import {
  useLoginQuery,
  useMessages,
  useUserWebsitesQuery,
  useWebsiteQuery,
} from '@/components/hooks';
import { Globe } from '@/components/icons';

export interface WebsiteSelectProps {
  websiteId?: string;
  teamId?: string;
  includeTeams?: boolean;
  isCollapsed?: boolean;
  placeholder?: string;
  buttonProps?: Omit<ComponentProps<typeof Button>, 'children'>;
  onChange?: (websiteId: string) => void;
}

export function WebsiteSelect({
  websiteId,
  teamId,
  includeTeams,
  isCollapsed,
  placeholder,
  buttonProps,
  onChange,
}: WebsiteSelectProps) {
  const { t, labels, messages } = useMessages();
  const {
    data: website,
    isLoading: isWebsiteLoading,
    isFetching: isWebsiteFetching,
  } = useWebsiteQuery(websiteId);
  const [search, setSearch] = useState('');
  const { user } = useLoginQuery();
  const { data, isLoading } = useUserWebsitesQuery(
    { userId: user?.id, teamId },
    { search, pageSize: 100, includeTeams: includeTeams || undefined },
  );
  const listItems: { id: string; name: string }[] = data?.data || [];

  const selectedName = websiteId
    ? (website?.id === websiteId ? website?.name : undefined) ||
      listItems.find(item => item.id === websiteId)?.name
    : undefined;
  const isResolvingSelection =
    !!websiteId && !selectedName && (isWebsiteLoading || isWebsiteFetching || isLoading);

  const handleChange = (id: string) => {
    onChange?.(id);
  };

  const renderValue = () => {
    if (isCollapsed) {
      return '';
    }

    const value = selectedName || placeholder || t(labels.selectWebsite);

    return (
      <Row alignItems="center" gap="1.5" minWidth="0">
        <Icon style={{ flexShrink: 0 }}>
          <Globe />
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
      value={websiteId ?? null}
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
        'aria-label': t(labels.website),
        ...buttonProps,
        style: isCollapsed
          ? { justifyContent: 'start', ...buttonProps?.style }
          : buttonProps?.style,
      }}
    />
  );
}
