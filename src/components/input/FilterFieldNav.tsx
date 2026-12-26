import {
  Button,
  Column,
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  Icon,
  List,
  ListItem,
  ListSection,
  Row,
} from '@umami/react-zen';
import type { ComponentProps } from 'react';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { ScrollableDropdownMenuContent } from '@/components/common/ScrollableDropdownMenuContent';
import { Plus } from '@/components/icons';

export interface FilterFieldNavItem {
  id: string;
  label: string;
}

export interface FilterFieldNavGroup {
  id: string;
  /** Shown as a section heading. Omit for a flat list. */
  label?: string;
  items: FilterFieldNavItem[];
}

type MenuContentProps = ComponentProps<typeof ScrollableDropdownMenuContent>;

export interface FilterFieldNavProps {
  groups: FilterFieldNavGroup[];
  onSelect: (id: string) => void;
  /** Where the phone menu opens from its button. */
  menuSide?: MenuContentProps['side'];
  menuAlign?: MenuContentProps['align'];
}

// Long names truncate, with the full name on hover.
const labelStyle = {
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
} as const;

function Label({ label }: { label: string }) {
  return (
    <span title={label} style={labelStyle}>
      {label}
    </span>
  );
}

/**
 * The list of fields a filter can be added for: a scrolling side nav on wider screens, with
 * chevrons at an edge while there is more to scroll to, and an add menu on phones.
 *
 * Renders two grid cells, the menu and the nav, of which only one shows at a time. Place it first
 * in a grid with `columns={{ base: '1fr', md: '180px 1fr' }}`, followed by the filters themselves.
 */
export function FilterFieldNav({
  groups,
  onSelect,
  menuSide = 'bottom',
  menuAlign = 'start',
}: FilterFieldNavProps) {
  const visibleGroups = groups.filter(({ items }) => items.length > 0);

  return (
    <>
      <Row display={{ base: 'flex', md: 'none' }} alignItems="flex-start">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
            <Icon>
              <Plus />
            </Icon>
          </DropdownMenuTrigger>
          <ScrollableDropdownMenuContent
            side={menuSide}
            align={menuAlign}
            style={{ width: 'auto', maxHeight: 'calc(100vh - 2rem)' }}
          >
            {visibleGroups.map(group => (
              <DropdownMenuGroup key={group.id}>
                {group.label && <DropdownMenuLabel>{group.label}</DropdownMenuLabel>}
                {group.items.map(item => (
                  <DropdownMenuItem key={item.id} onClick={() => onSelect(item.id)}>
                    <Label label={item.label} />
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            ))}
          </ScrollableDropdownMenuContent>
        </DropdownMenu>
      </Row>
      <Column
        display={{ base: 'none', md: 'flex' }}
        border="right"
        marginRight="6"
        alignSelf="stretch"
        minHeight="0"
      >
        <OverlayScrollArea showScrollIndicators style={{ flex: 1 }}>
          <Column paddingRight="3">
            <List>
              {visibleGroups.map(group => {
                const items = group.items.map(item => (
                  <ListItem key={item.id} value={item.id} onClick={() => onSelect(item.id)}>
                    <Label label={item.label} />
                  </ListItem>
                ));

                return group.label ? (
                  <ListSection key={group.id} title={group.label}>
                    {items}
                  </ListSection>
                ) : (
                  items
                );
              })}
            </List>
          </Column>
        </OverlayScrollArea>
      </Column>
    </>
  );
}
