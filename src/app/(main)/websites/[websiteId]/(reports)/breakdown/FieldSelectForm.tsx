import {
  Button,
  CardFooter,
  Column,
  Listbox,
  ListboxGroup,
  ListboxGroupLabel,
  ListboxItem,
} from '@umami/react-zen';
import { useState } from 'react';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { type FieldGroup, useFields, useMessages, useShare } from '@/components/hooks';
import { allowShareDistinctId } from '@/lib/share';

export function FieldSelectForm({
  selectedFields = [],
  onChange,
  onClose,
}: {
  selectedFields?: string[];
  onChange: (values: string[]) => void;
  onClose?: () => void;
}) {
  const [selected, setSelected] = useState(selectedFields);
  const { t, labels } = useMessages();
  const { fields, groupLabels } = useFields();
  const share = useShare();
  const showDistinctId = !share || allowShareDistinctId(share.parameters);

  const handleChange = (value: string[]) => {
    setSelected(value);
  };

  const handleApply = () => {
    onChange?.(selected);
    onClose?.();
  };

  const groupedFields = fields
    .filter(field => field.name !== 'event' && (showDistinctId || field.name !== 'distinctId'))
    .reduce(
      (acc, field) => {
        const group = field.group;
        if (!acc[group]) {
          acc[group] = [];
        }
        acc[group].push(field);
        return acc;
      },
      {} as Record<FieldGroup, typeof fields>,
    );

  return (
    <Column className="[--card-spacing:--spacing(4)]">
      <OverlayScrollArea style={{ maxHeight: 400 }}>
        <Column gap="3" padding="4">
          <Listbox activation="manual" value={selected} onValueChange={handleChange} multiple>
            {groupLabels.map(({ key: groupKey, label }) => {
              const groupFields = groupedFields[groupKey];
              return (
                <ListboxGroup key={groupKey}>
                  <ListboxGroupLabel>{label}</ListboxGroupLabel>
                  {groupFields.map(field => (
                    <ListboxItem key={field.name} value={field.name}>
                      {field.filterLabel}
                    </ListboxItem>
                  ))}
                </ListboxGroup>
              );
            })}
          </Listbox>
        </Column>
      </OverlayScrollArea>
      <CardFooter className="justify-end gap-2 border-t bg-secondary/50 py-(--card-spacing)">
        <Button variant="outline" onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button onClick={handleApply}>{t(labels.apply)}</Button>
      </CardFooter>
    </Column>
  );
}
