import { Button, CardFooter, Column, List, ListItem, ListSection } from '@umami/react-zen';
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
          <List value={selected} onValueChange={handleChange} selectionMode="multiple">
            {groupLabels.map(({ key: groupKey, label }) => {
              const groupFields = groupedFields[groupKey];
              return (
                <ListSection key={groupKey} title={label}>
                  {groupFields.map(field => (
                    <ListItem key={field.name} value={field.name}>
                      {field.filterLabel}
                    </ListItem>
                  ))}
                </ListSection>
              );
            })}
          </List>
        </Column>
      </OverlayScrollArea>
      <CardFooter className="justify-end gap-2 border-t bg-muted/50 py-(--card-spacing)">
        <Button variant="outline" onClick={onClose}>
          {t(labels.cancel)}
        </Button>
        <Button onClick={handleApply}>{t(labels.apply)}</Button>
      </CardFooter>
    </Column>
  );
}
