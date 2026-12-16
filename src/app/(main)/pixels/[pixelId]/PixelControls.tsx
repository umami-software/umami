import { Column, Row } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { useShare } from '@/components/hooks';
import { ExportButton } from '@/components/input/ExportButton';
import { FilterBar } from '@/components/input/FilterBar';
import { MonthFilter } from '@/components/input/MonthFilter';
import { WebsiteDateFilter } from '@/components/input/WebsiteDateFilter';
import { WebsiteFilterButton } from '@/components/input/WebsiteFilterButton';
import { allowShareFilter } from '@/lib/share';

export function PixelControls({
  pixelId: websiteId,
  allowFilter = true,
  allowDateFilter = true,
  allowMonthFilter,
  allowDownload = false,
  children,
}: {
  pixelId?: string;
  allowFilter?: boolean;
  allowDateFilter?: boolean;
  allowMonthFilter?: boolean;
  allowDownload?: boolean;
  children?: ReactNode;
}) {
  const share = useShare();
  const showFilter = allowFilter && allowShareFilter(share?.parameters);

  return (
    <Column gap>
      <Row alignItems="center" justifyContent="space-between" gap="3" wrap="wrap">
        <Row alignItems="center" gap="3" wrap="wrap">
          {children}
          {showFilter && websiteId && <WebsiteFilterButton websiteId={websiteId} />}
        </Row>
        <Row alignItems="center" gap="3">
          {allowDateFilter && websiteId && (
            <WebsiteDateFilter websiteId={websiteId} showAllTime={false} />
          )}
          {allowDownload && websiteId && <ExportButton websiteId={websiteId} />}
          {allowMonthFilter && <MonthFilter />}
        </Row>
      </Row>
      {showFilter && websiteId && <FilterBar websiteId={websiteId} />}
    </Column>
  );
}
