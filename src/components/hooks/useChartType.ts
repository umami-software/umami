import { useState } from 'react';
import type { ChartType } from '@/components/charts/Chart';
import { CHART_TYPE_CONFIG } from '@/lib/constants';
import { getItem, setItem } from '@/lib/storage';

/**
 * The bars/lines choice for a chart's toggle. It is saved under `key`, and every chart that shares
 * the key shares the choice, so switching one to lines switches them all. By default that is the
 * traffic charts' key.
 */
export function useChartType({
  key = CHART_TYPE_CONFIG,
  defaultType = 'bar',
}: {
  key?: string;
  /** Used until the toggle is first changed. */
  defaultType?: ChartType;
} = {}) {
  const [chartType, setChartType] = useState<ChartType>(() => {
    const saved = getItem(key);

    return saved === 'line' || saved === 'bar' ? saved : defaultType;
  });

  const handleChange = (value: ChartType) => {
    setChartType(value);
    setItem(key, value);
  };

  return [chartType, handleChange] as const;
}
