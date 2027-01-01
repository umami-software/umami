import { buildPath } from '@/lib/url';
import { useTeamQuery } from './queries/useTeamQuery';
import { useUserQuery } from './queries/useUserQuery';
import { useWebsiteQuery } from './queries/useWebsiteQuery';
import { useMessages } from './useMessages';
import { getMetricLabelKey, isMetricsPath } from './useMetricsNavItems';
import { useNavigation } from './useNavigation';

export type BreadcrumbEntityType = 'website' | 'link' | 'pixel' | 'board';

export type BreadcrumbEntry =
  | {
      type: 'link';
      id: string;
      label: string;
      href: string;
    }
  | {
      type: 'page';
      id: string;
      label: string;
    }
  | {
      type: 'selector';
      id: string;
      entityType: BreadcrumbEntityType;
      entityId: string;
    };

/**
 * Resolves the current route into TopNav breadcrumb items (after the team switcher).
 * Keeps entity selectors as dropdowns across entity routes and sub-pages, and only appends
 * extra crumbs for drill-down views beyond top-level sidebar sections.
 */
export function useBreadcrumbs(): { items: BreadcrumbEntry[]; workspaceTeamId?: string } {
  const { pathname = '', query } = useNavigation();
  const { t, labels } = useMessages();

  const workspaceTeamMatch = pathname.match(/^\/teams\/([^/]+)/);
  const workspaceTeamId = workspaceTeamMatch?.[1];
  const normalizedPath = workspaceTeamMatch
    ? pathname.slice(workspaceTeamMatch[0].length) || '/'
    : pathname;
  const segments = normalizedPath.split('/').filter(Boolean);
  const [section, firstId, subSection, detailId] = segments;

  const isMetrics = isMetricsPath(pathname);
  const metricsLabelKey = isMetrics
    ? getMetricLabelKey(
        query?.view as string | undefined,
        section === 'links' || section === 'pixels',
      )
    : undefined;
  const metricsLabel = metricsLabelKey ? t(metricsLabelKey) : undefined;

  const isConsole = section === 'console' && !!firstId;
  const isSettingsWebsite = section === 'settings' && firstId === 'websites' && !!subSection;
  const isAdminWebsite = section === 'admin' && firstId === 'websites' && !!subSection;
  const detailWebsiteId = isSettingsWebsite || isAdminWebsite ? subSection : undefined;

  const isSettingsTeam = section === 'settings' && firstId === 'teams' && !!subSection;
  const isAdminTeam = section === 'admin' && firstId === 'teams' && !!subSection;
  const detailTeamId = isSettingsTeam || isAdminTeam ? subSection : undefined;

  const isAdminUser = section === 'admin' && firstId === 'users' && !!subSection;
  const detailUserId = isAdminUser ? subSection : undefined;

  const { data: detailWebsite } = useWebsiteQuery(detailWebsiteId);
  const { data: detailTeam } = useTeamQuery(detailTeamId);
  const { data: detailUser } = useUserQuery(detailUserId);

  const workspacePath = (path: string, params?: Record<string, string | number> | false) => {
    const prefixed = workspaceTeamId ? `/teams/${workspaceTeamId}${path}` : path;
    return buildPath(prefixed, params === false ? {} : { ...query, ...params });
  };

  if (section === 'dashboard') {
    if (firstId === 'edit') {
      return {
        workspaceTeamId,
        items: [
          {
            type: 'link',
            id: 'dashboard',
            label: t(labels.dashboard),
            href: workspacePath('/dashboard', false),
          },
          { type: 'page', id: 'edit', label: t(labels.edit) },
        ],
      };
    }

    return {
      workspaceTeamId,
      items: [{ type: 'page', id: 'dashboard', label: t(labels.dashboard) }],
    };
  }

  if (section === 'websites') {
    if (!firstId) {
      return {
        workspaceTeamId,
        items: [{ type: 'page', id: 'websites', label: t(labels.websites) }],
      };
    }

    const websitesLink: BreadcrumbEntry = {
      type: 'link',
      id: 'websites',
      label: t(labels.websites),
      href: workspacePath('/websites', false),
    };

    const websiteSelector: BreadcrumbEntry = {
      type: 'selector',
      id: 'website',
      entityType: 'website',
      entityId: firstId,
    };

    if (subSection === 'settings') {
      return {
        workspaceTeamId,
        items: [
          websitesLink,
          websiteSelector,
          { type: 'page', id: 'settings', label: t(labels.settings) },
        ],
      };
    }

    if (subSection === 'metrics') {
      return {
        workspaceTeamId,
        items: [
          websitesLink,
          websiteSelector,
          { type: 'page', id: 'metrics', label: metricsLabel || t(labels.overview) },
        ],
      };
    }

    if (subSection === 'errors' && detailId) {
      return {
        workspaceTeamId,
        items: [
          websitesLink,
          websiteSelector,
          {
            type: 'link',
            id: 'errors',
            label: t('errorTracking.title'),
            href: workspacePath(`/websites/${firstId}/errors`, {
              page: undefined,
              occurrence: undefined,
              search: undefined,
            }),
          },
          { type: 'page', id: `issue:${detailId}`, label: t('errorTracking.issue') },
        ],
      };
    }

    if (subSection === 'sessions' && detailId && detailId !== 'properties') {
      return {
        workspaceTeamId,
        items: [
          websitesLink,
          websiteSelector,
          {
            type: 'link',
            id: 'sessions',
            label: t(labels.sessions),
            href: workspacePath(`/websites/${firstId}/sessions`),
          },
          { type: 'page', id: `session:${detailId}`, label: t(labels.session) },
        ],
      };
    }

    if (subSection === 'replays' && detailId) {
      return {
        workspaceTeamId,
        items: [
          websitesLink,
          websiteSelector,
          {
            type: 'link',
            id: 'replays',
            label: t(labels.replays),
            href: workspacePath(`/websites/${firstId}/replays`),
          },
          { type: 'page', id: `replay:${detailId}`, label: t(labels.replay) },
        ],
      };
    }

    return {
      workspaceTeamId,
      items: [websitesLink, websiteSelector],
    };
  }

  if (isConsole) {
    return {
      workspaceTeamId,
      items: [
        {
          type: 'link',
          id: 'websites',
          label: t(labels.websites),
          href: workspacePath('/websites', false),
        },
        {
          type: 'selector',
          id: 'website',
          entityType: 'website',
          entityId: firstId,
        },
        { type: 'page', id: 'console', label: 'Console' },
      ],
    };
  }

  if (section === 'links') {
    if (!firstId) {
      return {
        workspaceTeamId,
        items: [{ type: 'page', id: 'links', label: t(labels.links) }],
      };
    }

    const linksLink: BreadcrumbEntry = {
      type: 'link',
      id: 'links',
      label: t(labels.links),
      href: workspacePath('/links', false),
    };

    const linkSelector: BreadcrumbEntry = {
      type: 'selector',
      id: 'link',
      entityType: 'link',
      entityId: firstId,
    };

    if (subSection === 'edit' || subSection === 'metrics') {
      return {
        workspaceTeamId,
        items: [
          linksLink,
          linkSelector,
          {
            type: 'page',
            id: subSection,
            label: subSection === 'metrics' ? metricsLabel || t(labels.overview) : t(labels.edit),
          },
        ],
      };
    }

    return {
      workspaceTeamId,
      items: [linksLink, linkSelector],
    };
  }

  if (section === 'pixels') {
    if (!firstId) {
      return {
        workspaceTeamId,
        items: [{ type: 'page', id: 'pixels', label: t(labels.pixels) }],
      };
    }

    const pixelsLink: BreadcrumbEntry = {
      type: 'link',
      id: 'pixels',
      label: t(labels.pixels),
      href: workspacePath('/pixels', false),
    };

    const pixelSelector: BreadcrumbEntry = {
      type: 'selector',
      id: 'pixel',
      entityType: 'pixel',
      entityId: firstId,
    };

    if (subSection === 'edit' || subSection === 'metrics') {
      return {
        workspaceTeamId,
        items: [
          pixelsLink,
          pixelSelector,
          {
            type: 'page',
            id: subSection,
            label: subSection === 'metrics' ? metricsLabel || t(labels.overview) : t(labels.edit),
          },
        ],
      };
    }

    return {
      workspaceTeamId,
      items: [pixelsLink, pixelSelector],
    };
  }

  if (section === 'boards') {
    if (!firstId) {
      return {
        workspaceTeamId,
        items: [{ type: 'page', id: 'boards', label: t(labels.boards) }],
      };
    }

    const boardsLink: BreadcrumbEntry = {
      type: 'link',
      id: 'boards',
      label: t(labels.boards),
      href: workspacePath('/boards', false),
    };

    if (firstId === 'create') {
      return {
        workspaceTeamId,
        items: [boardsLink, { type: 'page', id: 'create', label: t(labels.create) }],
      };
    }

    const boardSelector: BreadcrumbEntry = {
      type: 'selector',
      id: 'board',
      entityType: 'board',
      entityId: firstId,
    };

    if (subSection === 'edit' || subSection === 'design') {
      return {
        workspaceTeamId,
        items: [
          boardsLink,
          boardSelector,
          {
            type: 'page',
            id: subSection,
            label: subSection === 'design' ? t(labels.design) : t(labels.edit),
          },
        ],
      };
    }

    return {
      workspaceTeamId,
      items: [boardsLink, boardSelector],
    };
  }

  if (section === 'settings') {
    const settingsLink: BreadcrumbEntry = {
      type: 'link',
      id: 'settings',
      label: t(labels.settings),
      href: workspacePath('/settings/preferences', false),
    };

    if (isSettingsTeam) {
      return {
        workspaceTeamId,
        items: [
          settingsLink,
          {
            type: 'link',
            id: 'settings-teams',
            label: t(labels.teams),
            href: workspacePath('/settings/teams', false),
          },
          { type: 'page', id: `team:${subSection}`, label: detailTeam?.name || t(labels.team) },
        ],
      };
    }

    if (isSettingsWebsite) {
      return {
        workspaceTeamId,
        items: [
          settingsLink,
          {
            type: 'link',
            id: 'settings-websites',
            label: t(labels.websites),
            href: workspacePath('/settings/websites', false),
          },
          {
            type: 'page',
            id: `website:${subSection}`,
            label: detailWebsite?.name || t(labels.website),
          },
        ],
      };
    }

    return {
      workspaceTeamId,
      items: [{ type: 'page', id: 'settings', label: t(labels.settings) }],
    };
  }

  if (section === 'admin') {
    const adminLink: BreadcrumbEntry = {
      type: 'link',
      id: 'admin',
      label: t(labels.admin),
      href: '/admin/users',
    };

    if (isAdminUser) {
      return {
        workspaceTeamId,
        items: [
          adminLink,
          { type: 'link', id: 'admin-users', label: t(labels.users), href: '/admin/users' },
          {
            type: 'page',
            id: `user:${subSection}`,
            label: detailUser?.username || t(labels.user),
          },
        ],
      };
    }

    if (isAdminTeam) {
      return {
        workspaceTeamId,
        items: [
          adminLink,
          { type: 'link', id: 'admin-teams', label: t(labels.teams), href: '/admin/teams' },
          { type: 'page', id: `team:${subSection}`, label: detailTeam?.name || t(labels.team) },
        ],
      };
    }

    if (isAdminWebsite) {
      return {
        workspaceTeamId,
        items: [
          adminLink,
          {
            type: 'link',
            id: 'admin-websites',
            label: t(labels.websites),
            href: '/admin/websites',
          },
          {
            type: 'page',
            id: `website:${subSection}`,
            label: detailWebsite?.name || t(labels.website),
          },
        ],
      };
    }

    return {
      workspaceTeamId,
      items: [{ type: 'page', id: 'admin', label: t(labels.admin) }],
    };
  }

  if (section === 'teams') {
    return {
      workspaceTeamId,
      items: [{ type: 'page', id: 'teams', label: t(labels.teams) }],
    };
  }

  return { workspaceTeamId, items: [] };
}
