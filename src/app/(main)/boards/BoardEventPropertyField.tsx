import { useMemo } from 'react';
import { ComboBox } from '@/components/common/ComboBox';
import { useMessages } from '@/components/hooks';
import {
  type EventDataProperty,
  getEventNames,
  getPropertyDataType,
  getPropertyNames,
  withSavedOption,
} from './eventPropertyConfig';

export function BoardEventPropertyField({
  fieldType,
  data,
  values,
  onChange,
  isLoading,
}: {
  fieldType: 'event' | 'eventProperty';
  isLoading?: boolean;
  data?: EventDataProperty[];
  values: Record<string, any>;
  onChange: (patch: Record<string, any>) => void;
}) {
  const { t, labels } = useMessages();
  const { eventName, propertyName } = values;

  const options = useMemo(() => {
    if (fieldType === 'event') {
      return withSavedOption(getEventNames(data), eventName);
    }

    return withSavedOption(getPropertyNames(data, eventName), propertyName);
  }, [fieldType, data, eventName, propertyName]);

  const handleChange = (value: string) => {
    if (fieldType === 'event') {
      const keepProperty = getPropertyNames(data, value).includes(propertyName);

      onChange({
        eventName: value,
        propertyName: keepProperty ? propertyName : '',
        dataType: keepProperty ? getPropertyDataType(data, value, propertyName) : undefined,
      });
    } else {
      onChange({
        propertyName: value,
        dataType: getPropertyDataType(data, eventName, value),
      });
    }
  };

  return (
    <ComboBox
      items={options}
      value={(fieldType === 'event' ? eventName : propertyName) || null}
      onValueChange={value => handleChange(value ?? '')}
      disabled={fieldType === 'eventProperty' && !eventName}
      placeholder={fieldType === 'event' ? t(labels.selectEvent) : t(labels.selectProperty)}
      isLoading={isLoading}
      maxHeight={300}
    />
  );
}
