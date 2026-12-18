import { Column, FloatingTooltip, Row, StatusLight, Text } from '@umami/react-zen';
import type { ReactNode } from 'react';

export interface ChartTooltipItem {
  label: string;
  value: string;
  color?: string;
}

export function ChartTooltip({
  title,
  color,
  value,
  items,
}: {
  title?: string;
  color?: string;
  value?: ReactNode;
  items?: ChartTooltipItem[];
}) {
  return (
    <FloatingTooltip style={{ backgroundColor: 'transparent', padding: 0 }}>
      <Column
        gap="3"
        padding="4"
        borderRadius="md"
        style={{
          backgroundColor: 'rgba(0,0,0,0.8)',
          borderRadius: '5.25px',
          color: 'white',
          gap: '10.5px',
          padding: '14px',
        }}
      >
        {title && (
          <Text size="sm" style={{ fontSize: '12.25px', lineHeight: '17.5px' }}>
            {title}
          </Text>
        )}

        {items?.length ? (
          <Column gap="2">
            {items.map(item => (
              <Row key={item.label} alignItems="center" justifyContent="space-between">
                <StatusLight color={item.color}>
                  <Text size="sm" style={{ fontSize: '12.25px', lineHeight: '17.5px' }}>
                    {item.label}
                  </Text>
                </StatusLight>

                <Text size="sm" style={{ fontSize: '12.25px', lineHeight: '17.5px' }}>
                  {item.value}
                </Text>
              </Row>
            ))}
          </Column>
        ) : (
          <Row alignItems="center">
            <StatusLight color={color}>
              <Text size="sm" style={{ fontSize: '12.25px', lineHeight: '17.5px' }}>
                {value}
              </Text>
            </StatusLight>
          </Row>
        )}
      </Column>
    </FloatingTooltip>
  );
}
