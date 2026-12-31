import { type ReactNode, useEffect, useState } from 'react';
import type { ShareData } from '@/app/share/ShareProvider';
import {
  AlignEndHorizontal,
  Bot,
  Bug,
  ChartPie,
  Clock,
  Eye,
  Flame,
  Megaphone,
  Search,
  Sheet,
  Tag,
  User,
  UserPlus,
  Video,
} from '@/components/icons';
import { Funnel, Gauge, Lightning, Magnet, Money, Network, Path, Target } from '@/components/svg';
import {
  getShareGroups,
  getSharePath,
  getWebsiteGroups,
  SECTION_RESETS,
  sectionPath,
  shareSectionUrl,
  type WebsiteSection,
} from '@/lib/share-sections';
import { findSelectedNavKey } from '@/lib/url';
import { useConfig } from './useConfig';
import { useMessages } from './useMessages';
import { useNavigation } from './useNavigation';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon?: ReactNode;
  exact?: boolean;
  children?: NavItem[];
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

const icons = {
  overview: <Eye />,
  events: <Lightning />,
  sessions: <User />,
  compare: <AlignEndHorizontal />,
  breakdown: <Sheet />,
  'search-console': <Search />,
  'ai-traffic': <Bot />,
  goals: <Target />,
  funnels: <Funnel />,
  journeys: <Path />,
  retention: <Magnet />,
  replays: <Video />,
  heatmaps: <Flame />,
  segments: <ChartPie />,
  cohorts: <UserPlus />,
  'google-ads': <Megaphone />,
  utm: <Tag />,
  revenue: <Money />,
  attribution: <Network />,
  realtime: <Clock />,
  performance: <Gauge />,
  errors: <Bug />,
} satisfies Record<WebsiteSection, ReactNode>;

export function useWebsiteNavItems(websiteId: string, share?: ShareData) {
  const { t, labels } = useMessages();
  const { pathname, query, renderUrl } = useNavigation();
  const config = useConfig();
  const renderPath = (path: string) =>
    share
      ? shareSectionUrl(share, path, query)
      : renderUrl(`/websites/${websiteId}${path}`, SECTION_RESETS);
  const groups = share ? getShareGroups(share.parameters) : getWebsiteGroups(!!config?.cloudMode);
  const items: NavSection[] = groups.map(group => ({
    label: t(labels[group.section]),
    items: group.items.map(item => ({
      id: item.id,
      label: t('message' in item ? item.message : labels[item.id]),
      icon: icons[item.id],
      path: renderPath(sectionPath(item.id)),
      exact: item.id === 'overview',
      children:
        'children' in item
          ? item.children.map(child => ({
              id: child.id,
              label: t('message' in child ? child.message : labels[child.label]),
              path: renderPath(`/${child.path}`),
            }))
          : undefined,
    })),
  }));

  const selectedKey = findSelectedNavKey(
    items.flatMap(group => group.items),
    share ? `/share/${share.slug}${sectionPath(getSharePath(pathname))}` : pathname,
  );
  return { items, selectedKey, renderPath };
}

/**
 * Open state for a nav item with sub-items. Collapsed by default, and opens itself when one of
 * its sub-items becomes the selected page so the selection is never hidden.
 */
export function useNavGroupOpen(item: NavItem, selectedKey?: string) {
  const hasSelectedChild = !!item.children?.some(child => child.id === selectedKey);
  const [open, setOpen] = useState(hasSelectedChild);

  useEffect(() => {
    if (hasSelectedChild) {
      setOpen(true);
    }
  }, [hasSelectedChild]);

  return { open, setOpen, hasSelectedChild };
}
