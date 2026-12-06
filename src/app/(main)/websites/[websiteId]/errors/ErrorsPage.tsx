'use client';
import { Column, DataColumn, DataTable, Heading, Text } from '@umami/react-zen';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/common/Badge';
import { DataGrid } from '@/components/common/DataGrid';
import { DateDistance } from '@/components/common/DateDistance';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { SECTION_GAP } from '@/components/common/GridRow';
import { TextLink } from '@/components/common/TextLink';
import { useNavigation } from '@/components/hooks/useNavigation';
import { Bug } from '@/components/icons';
import { formatLongNumber } from '@/lib/format';
import {
  ErrorControls,
  ErrorStats,
  ErrorStatusFilter,
  useErrorFilters,
  useErrorQuery,
} from './ErrorShared';

export function ErrorsPage({ websiteId }: { websiteId: string }) {
  const t = useTranslations('errorTracking');
  const filters = useErrorFilters();
  const issues = useErrorQuery(websiteId, '', filters);
  const stats = useErrorQuery(websiteId, '/stats', filters);
  const { renderUrl } = useNavigation();
  const isStatsPending = stats.isLoading || stats.isFetching;

  return (
    <Column gap={SECTION_GAP}>
      <Column gap>
        <ErrorControls websiteId={websiteId} />
        <ErrorStats
          data={stats.data}
          startAt={filters.startAt}
          endAt={filters.endAt}
          isLoading={isStatsPending}
          error={stats.error}
        />
      </Column>
      <Column gap="2">
        <Heading size="base">{t('issues')}</Heading>
        <DataGrid
          query={issues}
          allowSearch
          searchWidth={280}
          autoFocus={false}
          allowCardView={false}
          renderFilters={() => <ErrorStatusFilter />}
          renderEmpty={() => (
            <EmptyPlaceholder
              icon={<Bug />}
              title={t('empty')}
              description={t('emptyDescription')}
            />
          )}
        >
          {({ data }) => (
            <DataTable data={data}>
              <DataColumn id="title" label={t('issue')} width="minmax(220px, 2fr)">
                {row => (
                  <TextLink
                    href={renderUrl(`/websites/${websiteId}/errors/${row.id}`, {
                      page: undefined,
                      occurrence: undefined,
                      status: undefined,
                      search: undefined,
                    })}
                  >
                    <Text weight="medium" style={{ overflowWrap: 'anywhere' }}>
                      {row.title}
                    </Text>
                  </TextLink>
                )}
              </DataColumn>
              <DataColumn id="status" label={t('status')} width="120px">
                {row => (
                  <Badge
                    variant={
                      row.status === 'resolved'
                        ? 'good'
                        : row.status === 'ignored'
                          ? 'gray'
                          : 'warning'
                    }
                  >
                    {t(row.status)}
                  </Badge>
                )}
              </DataColumn>
              <DataColumn id="occurrences" label={t('occurrences')} align="end" width="120px">
                {row => (
                  <span className="tabular-nums" title={String(row.occurrences)}>
                    {formatLongNumber(row.occurrences)}
                  </span>
                )}
              </DataColumn>
              <DataColumn id="visits" label={t('visits')} align="end" width="130px">
                {row => (
                  <span className="tabular-nums" title={String(row.visits)}>
                    {formatLongNumber(row.visits)}
                  </span>
                )}
              </DataColumn>
              <DataColumn id="firstSeen" label={t('firstSeen')} width="140px">
                {row => <DateDistance date={new Date(row.firstSeen)} />}
              </DataColumn>
              <DataColumn id="lastSeen" label={t('lastSeen')} width="140px">
                {row => <DateDistance date={new Date(row.lastSeen)} />}
              </DataColumn>
            </DataTable>
          )}
        </DataGrid>
      </Column>
    </Column>
  );
}
