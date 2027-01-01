import {
  Button,
  Column,
  Icon,
  Row,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  useTheme,
} from '@umami/react-zen';
import { SectionNavGroup } from '@/app/(main)/websites/[websiteId]/WebsiteNav';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import {
  useMessages,
  useMetricsNavItems,
  useNavigation,
  useShare,
  useWebsiteNavItems,
} from '@/components/hooks';
import { Moon, PanelLeft, Sun } from '@/components/icons';
import { LanguageButton } from '@/components/input/LanguageButton';
import { PreferencesButton } from '@/components/input/PreferencesButton';
import { getShareTheme } from '@/lib/share';
import { getSharePath } from '@/lib/share-sections';
import { ShareBranding } from './ShareBranding';

export function ShareNav({
  collapsed,
  onCollapse,
  onItemClick,
}: {
  collapsed?: boolean;
  onCollapse?: (collapsed: boolean) => void;
  onItemClick?: () => void;
}) {
  const share = useShare();
  const { pathname } = useNavigation();
  const isMetrics = getSharePath(pathname) === 'metrics';
  const metrics = useMetricsNavItems();
  const sections = useWebsiteNavItems(share.websiteId, share);
  const shareTheme = getShareTheme(share.parameters);
  const items = isMetrics
    ? [{ label: '', items: [metrics.backItem] }, ...metrics.items]
    : sections.items;
  const selectedKey = isMetrics ? metrics.selectedKey : sections.selectedKey;

  const isMobile = !!onItemClick;

  return (
    <Column
      position={isMobile ? undefined : 'fixed'}
      paddingX={collapsed ? '1' : '3'}
      paddingY="3"
      width={isMobile ? '100%' : collapsed ? '60px' : '240px'}
      maxHeight="100dvh"
      height="100dvh"
      border={isMobile ? undefined : 'right'}
    >
      <Row
        as="header"
        gap
        alignItems="center"
        justifyContent={collapsed ? 'center' : 'space-between'}
      >
        {!collapsed && <ShareBranding size="md" />}
        {!onItemClick && (
          <Button variant="ghost" onClick={() => onCollapse?.(!collapsed)}>
            <Icon color="muted">
              <PanelLeft />
            </Icon>
          </Button>
        )}
      </Row>
      <OverlayScrollArea style={{ flexGrow: 1, minHeight: 0 }}>
        <Column marginTop="2" gap="2">
          {items.map(({ label: sectionLabel, items: sectionItems }, index) => (
            <Column key={`${sectionLabel}${index}`} gap="1" marginBottom="1">
              {!collapsed && sectionLabel && (
                <Row paddingX="3" marginTop="2">
                  <Text weight="bold">{sectionLabel}</Text>
                </Row>
              )}
              {sectionItems.map(({ id, path, label, icon, children }) => {
                // When collapsed the sub-items are hidden, so the parent shows their selection.
                const isSelected =
                  selectedKey === id ||
                  (collapsed && !!children?.some(child => child.id === selectedKey));
                if (!collapsed && children?.length > 0) {
                  return (
                    <SectionNavGroup
                      key={id}
                      item={{ id, path, label, icon, children }}
                      selectedKey={selectedKey}
                      onItemClick={onItemClick}
                      minHeight="40px"
                    />
                  );
                }

                return (
                  <Link key={id} href={path} role="button" onClick={onItemClick}>
                    {collapsed ? (
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Row
                              tabIndex={0}
                              alignItems="center"
                              justifyContent="center"
                              hover={{ backgroundColor: 'hover' }}
                              backgroundColor={isSelected ? 'selected' : undefined}
                              borderRadius
                              minHeight="40px"
                            />
                          }
                        >
                          <IconLabel
                            icon={icon}
                            label=""
                            weight={isSelected ? 'bold' : undefined}
                          />
                        </TooltipTrigger>
                        <TooltipContent side="right">{label}</TooltipContent>
                      </Tooltip>
                    ) : (
                      <Row
                        alignItems="center"
                        hover={{ backgroundColor: 'hover' }}
                        backgroundColor={isSelected ? 'selected' : undefined}
                        borderRadius
                        minHeight="40px"
                      >
                        <IconLabel
                          icon={icon}
                          label={label}
                          weight={isSelected ? 'bold' : undefined}
                          padding
                        />
                      </Row>
                    )}
                  </Link>
                );
              })}
            </Column>
          ))}
        </Column>
      </OverlayScrollArea>
      <Column
        flexGrow={collapsed ? 1 : undefined}
        justifyContent="flex-end"
        alignItems={collapsed ? 'center' : undefined}
      >
        {collapsed ? (
          <Column gap="2" alignItems="center">
            {!shareTheme && <ThemeButton />}
            <LanguageButton />
            <PreferencesButton />
          </Column>
        ) : (
          <Row>
            {!shareTheme && <ThemeButton />}
            <LanguageButton />
            <PreferencesButton />
          </Row>
        )}
      </Column>
    </Column>
  );
}

function ThemeButton() {
  const { theme, setTheme } = useTheme();
  const { t, labels } = useMessages();
  const dark = theme === 'dark';

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t(dark ? labels.light : labels.dark)}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  );
}
