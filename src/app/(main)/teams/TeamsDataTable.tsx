import { DataGrid } from '@/components/common/DataGrid';
import { TextLink } from '@/components/common/TextLink';
import { useLoginQuery, useNavigation, useUserTeamsQuery } from '@/components/hooks';
import { TeamsTable } from './TeamsTable';

export function TeamsDataTable({ allowCardView }: { allowCardView?: boolean } = {}) {
  const { user } = useLoginQuery();
  const query = useUserTeamsQuery(user.id);
  const { pathname } = useNavigation();
  const isSettings = pathname.includes('/settings');

  const renderLink = (row: any) => {
    return (
      <TextLink key={row.id} href={`${isSettings ? '/settings' : ''}/teams/${row.id}`}>
        {row.name}
      </TextLink>
    );
  };

  return (
    <DataGrid query={query} allowCardView={allowCardView ?? !isSettings}>
      {({ data }) => {
        return <TeamsTable data={data} renderLink={renderLink} />;
      }}
    </DataGrid>
  );
}
