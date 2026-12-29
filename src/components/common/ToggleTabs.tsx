import { Column, Heading, type HeadingSize, Row } from '@umami/react-zen';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { LoadingRowsProvider } from '@/components/hooks';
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
    // Grows to fill its container, so panels side by side in a grid row are the same height.
    <Column gap="2" style={{ flexGrow: 1, ...style }}>
      <Row alignItems="center" justifyContent="space-between" gap="3" wrap="wrap">
        <Heading size={headingSize}>{title}</Heading>
        <SegmentedControl
          size="sm"
          items={items.map(({ id, label }) => ({ value: id, label }))}
          value={selected?.id}
          onChange={handleChange}
        />
      </Row>
      {/* A table in the next item starts with as many placeholder rows as this one showed. */}
      <LoadingRowsProvider>
        {/* Fills the remaining height, so content sized to 100% (e.g. a chart frame) or set to grow
            (e.g. a metrics table) stretches. Keyed so switching items remounts the content rather
            than reusing it with new props. */}
        <Column
          key={selected?.id}
          flexGrow={1}
          flexBasis="0"
          style={{ fontSize: 'var(--font-size-sm)', lineHeight: 'var(--font-leading-sm)' }}
        >
          {selected?.content}
        </Column>
      </LoadingRowsProvider>
    </Column>
  );
}
