import { Column, Heading, type HeadingSize, Row } from '@umami/react-zen';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { SegmentedControl } from '@/components/input/SegmentedControl';

export interface ToggleTabsItem {
  id: string;
  label: string;
  content: ReactNode;
}

export interface ToggleTabsProps {
  title: ReactNode;
  headingSize?: HeadingSize;
  items: ToggleTabsItem[];
  /** The selected item, when the caller controls it. Otherwise the first item starts selected. */
  value?: string;
  onChange?: (id: string) => void;
  style?: CSSProperties;
}

/**
 * A heading with a toggle group beside it, showing the content of the selected item below.
 * Only the selected item's content is rendered.
 */
export function ToggleTabs({
  title,
  headingSize = 'base',
  items,
  value,
  onChange,
  style,
}: ToggleTabsProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(items[0]?.id);
  const selectedId = value ?? uncontrolledValue;
  const selected = items.find(({ id }) => id === selectedId) ?? items[0];

  const handleChange = (id: string) => {
    if (value === undefined) {
      setUncontrolledValue(id);
    }
    onChange?.(id);
  };

  return (
    <Column gap="2" style={style}>
      <Row alignItems="center" justifyContent="space-between" gap="3" wrap="wrap">
        <Heading size={headingSize}>{title}</Heading>
        <SegmentedControl
          size="sm"
          items={items.map(({ id, label }) => ({ value: id, label }))}
          value={selected?.id}
          onChange={handleChange}
        />
      </Row>
      {/* Fills the remaining height, so content sized to 100% (e.g. a chart frame) stretches.
          Keyed so switching items remounts the content rather than reusing it with new props. */}
      <div key={selected?.id} className="flex-1 text-sm">
        {selected?.content}
      </div>
    </Column>
  );
}
