import { Button, Progress, Text } from '@umami/react-zen';
import { useLocale, useMessages } from '@/components/hooks';
import { formatDate } from '@/lib/date';
import { ClearDataAnimation } from './ClearDataAnimation';
import { ClearDataFrame } from './ClearDataFrame';
import { getProgressPercent, getRunView } from './clearDataHelpers';
import type { MonthRange } from './splitRangeByMonth';
import type { useBatchedClear } from './useBatchedClear';

export function ClearDataProgressStep({
  batch,
  onClose,
}: {
  batch: ReturnType<typeof useBatchedClear>;
  onClose: () => void;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { locale } = useLocale();
  const view = getRunView(batch.status);
  const total = batch.months.length;
  const totals = { events: batch.totals.events, sessions: batch.totals.sessions };

  const formatMonth = (month?: MonthRange) =>
    month ? formatDate(month.startAt, 'LLLL yyyy', locale) : '';

  const actions = (
    <>
      {view.canStop && (
        <Button variant="outline" disabled={view.isStopping} onClick={batch.stop}>
          {t(labels.stop)}
        </Button>
      )}
      {view.canClose && (
        <Button variant={view.canRetry ? 'outline' : 'default'} onClick={onClose}>
          {t(labels.close)}
        </Button>
      )}
      {view.canRetry && <Button onClick={batch.retry}>{t(labels.retry)}</Button>}
    </>
  );

  if (view.kind === 'done') {
    return (
      <ClearDataFrame actions={actions}>
        <ClearDataAnimation variant="done" />
        <Text align="center">{t(messages.deleteDataDone, totals)}</Text>
      </ClearDataFrame>
    );
  }

  return (
    <ClearDataFrame actions={actions}>
      {view.kind === 'progress' && <ClearDataAnimation />}
      <Progress value={getProgressPercent(batch.completed, total)} min={0} max={100} />
      {view.kind === 'progress' && (
        <Text>
          {t(messages.deleteDataProgress, {
            month: formatMonth(batch.current),
            current: Math.min(batch.completed + 1, total),
            total,
          })}
        </Text>
      )}
      {view.kind === 'error' && (
        <>
          <Text>{t(messages.deleteDataError, { month: formatMonth(batch.current) })}</Text>
          <Text color="muted">{getErrorMessage(batch.error)}</Text>
        </>
      )}
      {view.kind === 'stopped' && (
        <Text>
          {t(messages.deleteDataStopped, {
            month: formatMonth(batch.months[batch.completed - 1]),
          })}
        </Text>
      )}
      <Text color="muted">{t(messages.deleteDataTotals, totals)}</Text>
    </ClearDataFrame>
  );
}
