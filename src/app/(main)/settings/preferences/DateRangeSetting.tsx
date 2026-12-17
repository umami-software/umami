import { Button, Row } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';
import { DateFilter } from '@/components/input/DateFilter';
import { DATE_RANGE_CONFIG, DEFAULT_DATE_RANGE_VALUE } from '@/lib/constants';
import { setUserConfig, useUserConfig } from '@/store/user-config';

export function DateRangeSetting() {
  const { t, labels } = useMessages();
  const date = useUserConfig<string>(DATE_RANGE_CONFIG) || DEFAULT_DATE_RANGE_VALUE;

  const handleChange = (value: string) => {
    setUserConfig(DATE_RANGE_CONFIG, value);
  };

  const handleReset = () => {
    setUserConfig(DATE_RANGE_CONFIG, DEFAULT_DATE_RANGE_VALUE);
  };

  return (
    <Row gap wrap="wrap">
      <DateFilter
        value={date}
        onChange={handleChange}
        buttonProps={{ style: { minWidth: '250px' } }}
      />
      <Button variant="outline" onClick={handleReset}>
        {t(labels.reset)}
      </Button>
    </Row>
  );
}
