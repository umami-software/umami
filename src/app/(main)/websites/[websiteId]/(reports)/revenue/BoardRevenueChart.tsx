import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useDateRange, useTimezone } from '@/components/hooks';
import { useRevenueChartQuery } from '@/components/hooks/queries/useRevenueChartQuery';
import { RevenueChart } from './RevenueChart';
import { useBoardRevenueCurrency } from './useBoardRevenueCurrency';

export function BoardRevenueChart({
  websiteId,
  currency: selectedCurrency,
}: {
  websiteId: string;
  currency?: string;
}) {
  const currency = useBoardRevenueCurrency(selectedCurrency);
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate, unit },
  } = useDateRange({ timezone });
  const { data, isLoading, isFetching, error } = useRevenueChartQuery(websiteId, currency);
  const isPending = isLoading || isFetching;

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  return (
    <RevenueChart
      data={data?.chart}
      loading={isPending}
      unit={unit}
      minDate={startDate}
      maxDate={endDate}
      currency={currency}
    />
  );
}
