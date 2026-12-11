import type { ChartType } from '@/components/charts/Chart';
import { CHART_TYPE_CONFIG } from '@/lib/constants';
import { setUserConfig, type UserConfigKey, useUserConfig } from '@/store/user-config';

/**
 * The bars/lines choice for a chart's toggle. It is saved under `key`, and every chart that shares
 * the key shares the choice, so switching one to lines switches them all. By default that is the
 * traffic charts' key.
 */
export function useChartType({
  key = CHART_TYPE_CONFIG,
  defaultType = 'bar',
}: {
  key?: UserConfigKey;
  /** Used until the toggle is first changed. */
  defaultType?: ChartType;
} = {}) {
  const saved = useUserConfig(key);
  const chartType: ChartType = saved === 'line' || saved === 'bar' ? saved : defaultType;

  const handleChange = (value: ChartType) => {
    setUserConfig(key, value);
  };

  return [chartType, handleChange] as const;
}
