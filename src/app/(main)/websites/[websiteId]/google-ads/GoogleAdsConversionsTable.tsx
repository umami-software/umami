import { Column, DataColumn, DataTable, Text } from '@umami/react-zen';
import { useTranslations } from 'next-intl';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import {
  type GoogleAdsRow,
  useGoogleAdsQuery,
  useLoadingRows,
  useLocale,
  useMobile,
} from '@/components/hooks';
import { formatConversions, formatEnum, formatMoney } from './format';

export interface GoogleAdsConversionsTableProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  limit?: number;
}

const DEFAULT_LOADING_ROWS = 6;

/** Conversions per conversion action, as on Google's "All conversions" page. */
export function GoogleAdsConversionsTable({
  websiteId,
  startDate,
  endDate,
  limit = 50,
}: GoogleAdsConversionsTableProps) {
  const t = useTranslations('ads');
  const { locale } = useLocale();
  const { isPhone } = useMobile();
  const { data, isLoading, error } = useGoogleAdsQuery({
    websiteId,
    startDate,
    endDate,
    dimension: 'conversion_action',
    limit,
  });
  const currency = data?.currencyCode ?? null;
  const rows = data?.rows ?? [];
  const loadingRows = useLoadingRows(rows.length, isLoading, DEFAULT_LOADING_ROWS);

  if (error && !isLoading) {
    return <ErrorMessage />;
  }

  return (
    <OverlayScrollArea orientation="horizontal">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <DataTable
          data={rows}
          displayMode={isPhone ? 'cards' : 'table'}
          loading={isLoading}
          loadingRows={loadingRows}
          emptyState={<Empty />}
          aria-busy={isLoading}
        >
          {/* The header and each row are separate grids, so every column needs a size that does not
              depend on its contents, or the columns drift out of line. */}
          <DataColumn id="name" label={t('conversionAction')} width="minmax(160px, 1fr)">
            {(row: GoogleAdsRow) => <ActionName row={row} />}
          </DataColumn>
          <DataColumn id="conversions" label={t('conversions')} align="end" width="120px">
            {(row: GoogleAdsRow) => (
              <span className="tabular-nums">{formatConversions(row.conversions)}</span>
            )}
          </DataColumn>
          <DataColumn id="conversionsValue" label={t('conversionValue')} align="end" width="150px">
            {(row: GoogleAdsRow) => (
              <span className="tabular-nums">
                {formatMoney(row.conversionsValue, currency, locale)}
              </span>
            )}
          </DataColumn>
          <DataColumn id="allConversions" label={t('allConversions')} align="end" width="120px">
            {(row: GoogleAdsRow) => (
              <span className="tabular-nums">{formatConversions(row.allConversions)}</span>
            )}
          </DataColumn>
          <DataColumn
            id="allConversionsValue"
            label={t('allConversionsValue')}
            align="end"
            width="150px"
          >
            {(row: GoogleAdsRow) => (
              <span className="tabular-nums">
                {formatMoney(row.allConversionsValue, currency, locale)}
              </span>
            )}
          </DataColumn>
        </DataTable>
      </div>
    </OverlayScrollArea>
  );
}

function ActionName({ row }: { row: GoogleAdsRow }) {
  // Cards size to their content, so a name that cannot wrap would push them past the panel.
  const { isPhone } = useMobile();
  const category = row.parent ? formatEnum(row.parent) : null;

  return (
    <Column overflow="hidden" minWidth="0" width="100%">
      <Text truncate={!isPhone} title={row.name}>
        {row.name}
      </Text>
      {category && (
        <Text truncate={!isPhone} size="sm" color="muted">
          {category}
        </Text>
      )}
    </Column>
  );
}
