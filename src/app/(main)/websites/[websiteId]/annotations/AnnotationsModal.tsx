import {
  Button,
  Column,
  DataColumn,
  DataTable,
  DialogFooter,
  Heading,
  Row,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { useState } from 'react';
import { formatAnnotationDate } from '@/components/charts/ChartAnnotationMarkers';
import { Empty } from '@/components/common/Empty';
import { IconLabel } from '@/components/common/IconLabel';
import { Pager } from '@/components/common/Pager';
import {
  useLocale,
  useMessages,
  useMobile,
  useNavigation,
  useShare,
  useTimezone,
  useWebsiteAnnotationsQuery,
} from '@/components/hooks';
import { Edit, Plus } from '@/components/icons';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { type AnnotationRange, getAnnotationDateRangeValue } from '@/lib/annotations';
import { AnnotationDeleteButton } from './AnnotationDeleteButton';
import { type Annotation, AnnotationEditForm } from './AnnotationEditForm';

const PAGE_SIZE = 20;
// Height of the loading table: a 40px header and five 36px placeholder rows, each with a 1px
// border, inside the table's 1px frame. An empty list keeps this height so the modal doesn't shrink.
const TABLE_MIN_HEIGHT = 41 + 5 * 37 + 2;

const RANGE_FILTER = 'range';
const ALL_FILTER = 'all';

type View = { mode: 'list' } | { mode: 'add' } | { mode: 'edit'; annotation: Annotation };

export function AnnotationsModal({
  websiteId,
  range,
  onClose,
}: {
  websiteId: string;
  range: AnnotationRange;
  onClose?: () => void;
}) {
  const { t, labels } = useMessages();
  const { locale } = useLocale();
  const { fromUtc } = useTimezone();
  const { isMobile } = useMobile();
  const share = useShare();
  const { router, updateParams } = useNavigation();
  const [view, setView] = useState<View>({ mode: 'list' });
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState(RANGE_FILTER);
  const { data, isLoading } = useWebsiteAnnotationsQuery(websiteId, {
    page,
    pageSize: PAGE_SIZE,
    ...(filter === RANGE_FILTER && range),
  });

  const showList = () => setView({ mode: 'list' });

  const toLocalDate = (annotation: Annotation) => fromUtc(new Date(annotation.date));

  const handleFilterChange = (value: string) => {
    setFilter(value);
    setPage(1);
  };

  const handleSelect = (annotation: Annotation) => {
    router.push(
      updateParams({
        date: getAnnotationDateRangeValue(toLocalDate(annotation), annotation.allDay),
        offset: undefined,
      }),
    );
    onClose?.();
  };

  if (view.mode !== 'list') {
    return (
      <Column gap flexGrow={1}>
        <Heading size="xl">{t(labels.notes)}</Heading>
        <AnnotationEditForm
          websiteId={websiteId}
          annotation={view.mode === 'edit' ? view.annotation : undefined}
          onSave={showList}
          onClose={showList}
        />
      </Column>
    );
  }

  const isPending = isLoading && !data;
  const rows: Annotation[] = data?.data || [];

  return (
    <Column gap flexGrow={1}>
      <Row alignItems="center" justifyContent="space-between" gap wrap="wrap">
        <Heading size="xl">{t(labels.notes)}</Heading>
        <Row alignItems="center" gap wrap="wrap">
          <SegmentedControl
            value={filter}
            onChange={handleFilterChange}
            items={[
              {
                value: RANGE_FILTER,
                label: `${t(labels.current)} ${t(labels.dateRange)}`,
              },
              {
                value: ALL_FILTER,
                label: `${t(labels.all)} ${t(labels.notes)}`,
              },
            ]}
          />
          {!share && (
            <Button onClick={() => setView({ mode: 'add' })}>
              <IconLabel icon={<Plus />} label={t(labels.addNote)} />
            </Button>
          )}
        </Row>
      </Row>
      <Column flexGrow={1} minHeight={`${TABLE_MIN_HEIGHT}px`}>
        {!isPending && rows.length === 0 ? (
          <Empty />
        ) : (
          // While loading, the table shows placeholder rows under its headers.
          <DataTable data={rows} loading={isPending} displayMode={isMobile ? 'cards' : 'table'}>
            <DataColumn id="date" label={t(labels.date)} width="200px">
              {(row: Annotation) => (
                <Button variant="outline" onClick={() => handleSelect(row)}>
                  {formatAnnotationDate(
                    { id: row.id, date: toLocalDate(row), label: row.note, allDay: row.allDay },
                    locale,
                  )}
                </Button>
              )}
            </DataColumn>
            <DataColumn id="note" label={t(labels.note)}>
              {(row: Annotation) => <Text style={{ whiteSpace: 'pre-wrap' }}>{row.note}</Text>}
            </DataColumn>
            {!share && (
              <DataColumn id="action" align="end" width="100px">
                {(row: Annotation) => (
                  <Row>
                    <Tooltip>
                      <TooltipTrigger
                        delay={0}
                        render={
                          <Button
                            variant="ghost"
                            aria-label={t(labels.edit)}
                            onClick={() => setView({ mode: 'edit', annotation: row })}
                          />
                        }
                      >
                        <IconLabel icon={<Edit />} />
                      </TooltipTrigger>
                      <TooltipContent>{t(labels.edit)}</TooltipContent>
                    </Tooltip>
                    <AnnotationDeleteButton annotationId={row.id} websiteId={websiteId} />
                  </Row>
                )}
              </DataColumn>
            )}
          </DataTable>
        )}
      </Column>
      {data?.count > PAGE_SIZE && (
        <Pager page={page} pageSize={PAGE_SIZE} count={data.count} onPageChange={setPage} />
      )}
      {onClose && (
        <DialogFooter style={{ marginTop: 'auto' }}>
          <Button variant="outline" onClick={onClose}>
            {t(labels.close)}
          </Button>
        </DialogFooter>
      )}
    </Column>
  );
}
