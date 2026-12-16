import { Icon, Row, Text } from '@umami/react-zen';
import { differenceInDays, isSameDay, isValid } from 'date-fns';
import { useLocale } from '@/components/hooks';
import { Calendar } from '@/components/icons';
import { formatDate } from '@/lib/date';

export function DateDisplay({ startDate, endDate, muted = false }) {
  const { locale } = useLocale();

  if (!startDate || !endDate || !isValid(startDate) || !isValid(endDate)) {
    return null;
  }

  const isSingleDate = differenceInDays(endDate, startDate) === 0;
  const color = muted ? 'muted' : undefined;

  return (
    <Row gap="3" alignItems="center" wrap="nowrap">
      <Icon color={color}>
        <Calendar />
      </Icon>
      <Text wrap="nowrap" color={color}>
        {isSingleDate ? (
          formatDate(startDate, 'PP', locale)
        ) : (
          <>
            {formatDate(startDate, 'PP', locale)}
            {!isSameDay(startDate, endDate) && ` — ${formatDate(endDate, 'PP', locale)}`}
          </>
        )}
      </Text>
    </Row>
  );
}
