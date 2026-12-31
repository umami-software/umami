import { ENTITY_TYPE } from './constants';
import { allowShareFilter, excludeShareFilterParam } from './share';
import type { ShareParameters } from './types';
import { buildPath } from './url';

// Order determines both navigation and the landing page. New pages are private
// until explicitly shared. Children inherit their parent's section flag.
const groups = [
  {
    section: 'traffic',
    items: [
      { id: 'overview', shared: true },
      {
        id: 'events',
        shared: true,
        children: [
          { id: 'events-chart', label: 'overview', path: 'events' },
          { id: 'events-activity', label: 'activity', path: 'events/activity' },
          { id: 'events-properties', label: 'properties', path: 'events/properties' },
        ],
      },
      {
        id: 'sessions',
        shared: true,
        children: [
          { id: 'sessions-activity', label: 'activity', path: 'sessions' },
          { id: 'sessions-properties', label: 'properties', path: 'sessions/properties' },
        ],
      },
      { id: 'compare', shared: true },
      { id: 'breakdown', shared: true },
      { id: 'search-console', cloud: true, message: 'searchConsole.searches' },
      { id: 'ai-traffic', message: 'aiTraffic.title' },
    ],
  },
  {
    section: 'behavior',
    items: [
      { id: 'goals', shared: true },
      { id: 'funnels', shared: true },
      { id: 'journeys', shared: true },
      { id: 'retention', shared: true },
      { id: 'replays' },
      { id: 'heatmaps' },
    ],
  },
  { section: 'audience', items: [{ id: 'segments' }, { id: 'cohorts' }] },
  {
    section: 'growth',
    items: [
      {
        id: 'google-ads',
        cloud: true,
        message: 'ads.ads',
        children: [
          { id: 'google-ads-overview', label: 'overview', path: 'google-ads' },
          { id: 'google-ads-campaigns', message: 'ads.campaigns', path: 'google-ads/campaigns' },
          {
            id: 'google-ads-conversions',
            message: 'ads.conversions',
            path: 'google-ads/conversions',
          },
        ],
      },
      { id: 'utm', shared: true },
      { id: 'revenue', shared: true },
      { id: 'attribution', shared: true },
    ],
  },
  {
    section: 'monitoring',
    items: [
      { id: 'realtime', shared: true },
      { id: 'performance', shared: true },
      { id: 'errors', message: 'errorTracking.title' },
    ],
  },
] as const;

type Item = (typeof groups)[number]['items'][number];
type SharedItem = Extract<Item, { shared: true }>;
export type WebsiteSection = Item['id'];
export type ShareSection = SharedItem['id'];
export type SharePageKey =
  ShareSection | 'metrics' | Extract<SharedItem, { children: unknown }>['children'][number]['path'];

export const DEFAULT_SHARE_SECTIONS = { overview: true, events: true } satisfies Partial<
  Record<ShareSection, boolean>
>;

export function getWebsiteGroups(cloud: boolean) {
  return groups.map(({ section, items }) => ({
    section,
    items: items.filter(item => cloud || !('cloud' in item)),
  }));
}

export const SHARE_GROUPS = groups
  .map(({ section, items }) => ({
    section,
    items: (items as readonly Item[]).filter(
      (item): item is SharedItem => 'shared' in item && item.shared,
    ),
  }))
  .filter(group => group.items.length);

export const SHARE_SECTION_IDS = SHARE_GROUPS.flatMap(group => group.items.map(item => item.id));

type Share = { shareType?: number; parameters?: ShareParameters | null };

// Older tokens carry no section flags. Keep unknown boolean flags restrictive,
// including flags for sections that have since been retired.
function getEnabledSections(parameters?: ShareParameters | null) {
  const hasFlags = Object.entries(parameters ?? {}).some(
    ([key, value]) => key !== 'allowFilter' && typeof value === 'boolean',
  );
  return hasFlags ? SHARE_SECTION_IDS.filter(id => parameters[id] === true) : null;
}

export function allowShareSection({ shareType, parameters }: Share, section: ShareSection) {
  if (shareType === ENTITY_TYPE.board && section === 'sessions') return false;
  return getEnabledSections(parameters)?.includes(section) ?? true;
}

// Legacy website links showed just the overview and its full metric lists,
// even though their tokens can read all sections.
export function getShareSectionIds(parameters?: ShareParameters | null): ShareSection[] {
  return getEnabledSections(parameters) ?? ['overview'];
}

export function getShareGroups(parameters?: ShareParameters | null) {
  const enabled = getShareSectionIds(parameters);
  return SHARE_GROUPS.map(({ section, items }) => ({
    section,
    items: items.filter(({ id }) => enabled.includes(id)),
  })).filter(group => group.items.length);
}

export function getSharePath(pathname: string) {
  const parts = pathname.split('/').slice(3).filter(Boolean);
  // Old share URLs can include a website domain after the slug.
  if (parts[0]?.includes('.')) parts.shift();
  return parts.join('/');
}

export function sectionPath(id: string) {
  return !id || id === 'overview' ? '' : `/${id}`;
}

export function resolveSharePage(
  path: string,
  parameters?: ShareParameters | null,
): { page: SharePageKey; redirect?: never } | { redirect: string; page?: never } | null {
  const items = getShareGroups(parameters).flatMap(group => group.items);
  if (!items.length) return null;
  for (const item of items) {
    if (item.id === 'overview' && path === 'metrics') return { page: 'metrics' };
    if (item.id === (path || 'overview')) return { page: item.id };
    if ('children' in item) {
      const child = item.children.find(child => child.path === path);
      if (child) return { page: child.path };
    }
  }
  return { redirect: sectionPath(items[0].id) };
}

export const SECTION_RESETS = {
  search: undefined,
  page: undefined,
  event: undefined,
  compare: undefined,
  view: undefined,
  unit: undefined,
  excludeBounce: undefined,
  minDuration: undefined,
};

export function shareSectionUrl(
  share: Share & { slug: string },
  path: string,
  query: Record<string, string>,
) {
  const params = allowShareFilter(share.parameters)
    ? query
    : Object.fromEntries(Object.entries(query).filter(([key]) => !excludeShareFilterParam(key)));
  return buildPath(`/share/${share.slug}${path}`, {
    ...params,
    ...SECTION_RESETS,
    theme: undefined,
  });
}
