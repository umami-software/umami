import { Column, Grid, Row, SidebarMenuButton, Text } from '@umami/react-zen';
import { MetricsNav, WebsiteNav } from '@/app/(main)/websites/[websiteId]/WebsiteNav';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { isMetricsPath, useConfig, useMessages, useNavigation } from '@/components/hooks';
import {
  Globe,
  Grid2x2,
  LayoutDashboard,
  LinkIcon,
  PanelsLeftBottom,
  Settings,
} from '@/components/icons';
import { MobileMenuButton } from '@/components/input/MobileMenuButton';
import { UserButton } from '@/components/input/UserButton';
import { Logo } from '@/components/svg';
import { findSelectedNavKey } from '@/lib/url';
import { AdminNav } from './admin/AdminNav';
import { SettingsNav } from './settings/SettingsNav';

export function MobileNav() {
  const { t, labels } = useMessages();
  const { pathname, websiteId, teamId, renderUrl } = useNavigation();
  const { settingsEnabled } = useConfig();
  const settingsUrl = settingsEnabled ? '/settings' : `${process.env.cloudUrl}/settings`;
  const isAdmin = pathname.startsWith('/admin');
  const isSettings = /^(\/teams\/[^/]+)?\/settings(\/|$)/.test(pathname);
  const isMetrics = isMetricsPath(pathname);
  const isWebsite = !isAdmin && !isSettings && !isMetrics && !!websiteId;
  const isMain = !isWebsite && !isMetrics && !isAdmin && !isSettings;
  const workspaceTeamMatch = pathname.match(/^\/teams\/([^/]+)/);
  const homeUrl = workspaceTeamMatch ? `/teams/${workspaceTeamMatch[1]}/websites` : '/websites';

  const links = [
    ...(!teamId
      ? [
          {
            id: 'dashboard',
            label: t(labels.dashboard),
            path: renderUrl('/dashboard', false),
            icon: <PanelsLeftBottom />,
          },
        ]
      : []),
    {
      id: 'boards',
      label: t(labels.boards),
      path: renderUrl('/boards', false),
      icon: <LayoutDashboard />,
    },
    {
      id: 'websites',
      label: t(labels.websites),
      path: renderUrl('/websites', false),
      icon: <Globe />,
    },
    {
      id: 'links',
      label: t(labels.links),
      path: renderUrl('/links', false),
      icon: <LinkIcon />,
    },
    {
      id: 'pixels',
      label: t(labels.pixels),
      path: renderUrl('/pixels', false),
      icon: <Grid2x2 />,
    },
  ];
  const selectedKey = findSelectedNavKey(links, pathname);

  return (
    <Grid columns="auto 1fr" flexGrow={1} backgroundColor="secondary" borderRadius>
      <MobileMenuButton>
        {({ close }) => {
          return (
            <Column gap="2" display="flex" flex-direction="column" padding="1" height="100%">
              {isMain &&
                links.map(link => {
                  const isSelected = selectedKey === link.id;
                  return (
                    <Link key={link.id} href={link.path} onClick={close}>
                      <Row
                        padding
                        borderRadius
                        hover={{ backgroundColor: 'hover' }}
                        backgroundColor={isSelected ? 'selected' : undefined}
                      >
                        <IconLabel
                          icon={link.icon}
                          label={link.label}
                          weight={isSelected ? 'bold' : undefined}
                        />
                      </Row>
                    </Link>
                  );
                })}
              {isMetrics ? (
                <MetricsNav onItemClick={close} />
              ) : (
                isWebsite && <WebsiteNav websiteId={websiteId} onItemClick={close} />
              )}
              {isAdmin && <AdminNav onItemClick={close} />}
              {isSettings && <SettingsNav onItemClick={close} />}
              <Column style={{ marginTop: 'auto' }}>
                {!isSettings && (
                  <SidebarMenuButton render={<Link href={settingsUrl} onClick={close} />}>
                    <Settings />
                    <span>{t(labels.settings)}</span>
                  </SidebarMenuButton>
                )}
                <UserButton onClose={close} />
              </Column>
            </Column>
          );
        }}
      </MobileMenuButton>
      <Row alignItems="center" justifyContent="center" flexGrow={1}>
        <Link href={homeUrl}>
          <IconLabel icon={<Logo />} style={{ width: 'auto' }}>
            <Text weight="bold">umami</Text>
          </IconLabel>
        </Link>
      </Row>
    </Grid>
  );
}
