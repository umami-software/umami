import { useMemo } from 'react';
import { filterParameters } from '@/lib/filter-set';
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
  return useMemo(
    () => filterParameters(query, pathname, allowFilter, includePagination),
    [query, pathname, allowFilter, includePagination],
  );
}
