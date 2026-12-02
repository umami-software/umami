import { Column, Icon, Row, Text } from '@umami/react-zen';
import { DataGrid } from '@/components/common/DataGrid';
import { Empty } from '@/components/common/Empty';
import Link from '@/components/common/Link';
import {
  useLoginQuery,
  useMessages,
  useNavigation,
  useUserWebsitesQuery,
} from '@/components/hooks';
import { Favicon } from '@/index';
import { IncludeTeamsToggle } from './IncludeTeamsToggle';
import { WebsitesTable } from './WebsitesTable';

export function WebsitesDataTable({
  userId,
  teamId,
  showActions = true,
  allowIncludeTeams = false,
  includeTeams = false,
  onIncludeTeamsChange,
}: {
  userId?: string;
  teamId?: string;
  showActions?: boolean;
  allowIncludeTeams?: boolean;
  includeTeams?: boolean;
  onIncludeTeamsChange?: (value: boolean) => void;
}) {
  const { user } = useLoginQuery();
  const { t, messages } = useMessages();
  const { renderUrl } = useNavigation();
  const showToggle = allowIncludeTeams && !teamId && !!onIncludeTeamsChange;
  const withTeams = showToggle && includeTeams;
  const queryResult = useUserWebsitesQuery(
    { userId: userId || user?.id, teamId },
    { includeTeams: withTeams ? 'true' : undefined },
  );

  const renderLink = (row: any) => (
    <Row alignItems="center" gap="3" minWidth="0" width="100%">
      <Icon size="md" color="muted" style={{ flexShrink: 0 }}>
        <Favicon domain={row.domain} />
      </Icon>
      <Text truncate title={row.name} style={{ maxWidth: '100%' }}>
        <Link href={renderUrl(`/websites/${row.id}`, false)}>{row.name}</Link>
      </Text>
    </Row>
  );

  const renderToggle = () => (
    <IncludeTeamsToggle isSelected={includeTeams} onChange={onIncludeTeamsChange} />
  );

  // Team-only users land here with an empty list, so offer the toggle in the empty state
  // instead of the toolbar. A search with no results keeps the toggle in the toolbar.
  const isEmptyList = queryResult.data?.count === 0 && !queryResult.data?.search;
  const showEmptyToggle = showToggle && !includeTeams && isEmptyList;

  const renderEmpty = () =>
    showEmptyToggle ? (
      <Column alignItems="center" justifyContent="center" gap="3" minHeight="70px" width="100%">
        <Text color="muted">{t(messages.noWebsitesConfigured)}</Text>
        {renderToggle()}
      </Column>
    ) : (
      <Empty />
    );

  return (
    <DataGrid
      query={queryResult}
      allowSearch
      allowPaging
      renderActions={showToggle && !showEmptyToggle ? renderToggle : undefined}
      renderEmpty={renderEmpty}
    >
      {({ data }) => (
        <WebsitesTable
          data={data}
          showActions={showActions}
          showTeam={withTeams}
          renderLink={renderLink}
        />
      )}
    </DataGrid>
  );
}
