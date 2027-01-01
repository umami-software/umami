'use client';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { useDateRange, useTimezone } from '@/components/hooks';
import { Revenue } from './Revenue';

export function RevenuePage({ websiteId }: { websiteId: string }) {
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate, unit },
  } = useDateRange({ timezone });

  return (
    <Revenue
      websiteId={websiteId}
      startDate={startDate}
      endDate={endDate}
      unit={unit}
      controls={<WebsiteControls websiteId={websiteId} />}
    />
  );
}
