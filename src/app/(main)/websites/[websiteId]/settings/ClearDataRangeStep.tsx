import {
  Button,
  Column,
  DatePicker,
  Row,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
  TextField,
} from '@umami/react-zen';
import { useLocale, useMessages } from '@/components/hooks';
import { formatDate } from '@/lib/date';
import { ClearDataFrame } from './ClearDataFrame';
import {
  OLDER_THAN_UNITS,
  type OlderThanUnit,
  type Period,
  updatePeriod,
} from './clearDataHelpers';

export type ClearDataMode = 'olderThan' | 'period';

export function ClearDataRangeStep({
  mode,
  amount,
  unit,
  period,
  cutoff,
  today,
  canContinue,
  onModeChange,
  onAmountChange,
  onUnitChange,
  onPeriodChange,
  onContinue,
  onCancel,
}: {
  mode: ClearDataMode;
  /** Raw text of the amount field. */
  amount: string;
  unit: OlderThanUnit;
  period: Period;
  /** Undefined while the amount is invalid. */
  cutoff?: Date;
  today: Date;
  canContinue: boolean;
  onModeChange: (mode: ClearDataMode) => void;
  onAmountChange: (amount: string) => void;
  onUnitChange: (unit: OlderThanUnit) => void;
  onPeriodChange: (period: Period) => void;
  onContinue: () => void;
  onCancel?: () => void;
}) {
  const { t, labels, messages } = useMessages();
  const { locale } = useLocale();
  const units = OLDER_THAN_UNITS.map(value => ({ value, label: t(labels[value]) }));

  const handleDateChange = (field: keyof Period) => (value: Date | undefined) => {
    if (value) {
      onPeriodChange(updatePeriod(period, field, value));
    }
  };

  return (
    <ClearDataFrame
      actions={
        <>
          <Button variant="outline" onClick={onCancel}>
            {t(labels.cancel)}
          </Button>
          <Button disabled={!canContinue} onClick={onContinue}>
            {t(labels.continue)}
          </Button>
        </>
      }
    >
      <Tabs value={mode} onValueChange={value => onModeChange(value as ClearDataMode)}>
        <TabsList>
          <TabsTrigger value="olderThan">{t(labels.olderThan)}</TabsTrigger>
          <TabsTrigger value="period">{t(labels.period)}</TabsTrigger>
        </TabsList>
        <TabsContent value="olderThan">
          <Column gap paddingTop="4">
            <Row gap>
              <TextField
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                aria-label={t(labels.amount)}
                value={amount}
                onValueChange={onAmountChange}
                className="w-24"
              />
              <Select
                items={units}
                value={unit}
                onValueChange={value => onUnitChange(value as OlderThanUnit)}
              >
                <SelectTrigger aria-label={t(labels.unit)} className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  {units.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Row>
            <Text color="muted">
              {cutoff
                ? t(messages.deleteDataOlderThan, { date: formatDate(cutoff, 'PP', locale) })
                : t(messages.deleteDataOlderThanInvalid)}
            </Text>
          </Column>
        </TabsContent>
        <TabsContent value="period">
          <Column gap paddingTop="4">
            <DatePicker
              label={t(labels.from)}
              value={period.from}
              max={today}
              locale={locale}
              onValueChange={handleDateChange('from')}
            />
            <DatePicker
              label={t(labels.to)}
              value={period.to}
              min={period.from}
              max={today}
              locale={locale}
              onValueChange={handleDateChange('to')}
            />
          </Column>
        </TabsContent>
      </Tabs>
    </ClearDataFrame>
  );
}
