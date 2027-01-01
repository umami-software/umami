import { useMemo } from 'react';
import { filterParameters } from '@/lib/filter-set';
import { allowShareSection } from '@/lib/share-sections';
import { useShare } from './context/useShare';
import { useNavigation } from './useNavigation';

export function useFilterParameters({
  includePagination = true,
}: {
  includePagination?: boolean;
} = {}) {
  const { pathname, query } = useNavigation();
  const share = useShare();
  const allowFilter = share?.parameters?.allowFilter !== false;
  const allowVisitorFilters = !share || allowShareSection(share, 'sessions');
  return useMemo(
    () => filterParameters(query, pathname, allowFilter, includePagination, allowVisitorFilters),
    [query, pathname, allowFilter, includePagination, allowVisitorFilters],
  );
}
