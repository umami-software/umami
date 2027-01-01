import {
  AppWindow,
  ArrowLeft,
  Cpu,
  Earth,
  Fingerprint,
  Globe,
  KeyRound,
  Landmark,
  Languages,
  Laptop,
  Layers,
  Link,
  Link2,
  ListTree,
  LogIn,
  LogOut,
  MapPin,
  Megaphone,
  Monitor,
  Network,
  Search,
  Send,
  Share2,
  SquareSlash,
  Tag,
  Target,
  Type,
} from '@/components/icons';
import { labels as messageLabels } from '@/components/messages';
import { Lightning } from '@/components/svg';
import { ENTITY_TYPE } from '@/lib/constants';
import { allowShareDistinctId } from '@/lib/share';
import { buildPath } from '@/lib/url';
import { useShare } from './context/useShare';
import { useMessages } from './useMessages';
import { useNavigation } from './useNavigation';

// Metrics that links and pixels do not have.
const ENTITY_EXCLUDED_IDS = [
  'path',
  'hostPath',
  'fullPath',
  'entry',
  'exit',
  'title',
  'language',
  'screen',
  'event',
];

const METRIC_LABEL_KEYS: Record<string, string> = {
  path: messageLabels.path,
  hostPath: messageLabels.hostPath,
  fullPath: messageLabels.url,
  entry: messageLabels.entry,
  exit: messageLabels.exit,
  title: messageLabels.title,
  query: messageLabels.query,
  referrer: messageLabels.referrer,
  channel: messageLabels.channel,
  domain: messageLabels.domain,
  country: messageLabels.country,
  region: messageLabels.region,
  city: messageLabels.city,
  browser: messageLabels.browser,
  os: messageLabels.os,
  device: messageLabels.device,
  language: messageLabels.language,
  screen: messageLabels.screen,
  utmSource: messageLabels.source,
  utmMedium: messageLabels.medium,
  utmCampaign: messageLabels.campaign,
  utmContent: messageLabels.content,
  utmTerm: messageLabels.term,
  event: messageLabels.event,
  hostname: messageLabels.hostname,
  distinctId: messageLabels.distinctId,
  tag: messageLabels.tag,
};

/** Returns the i18n label key for a metrics view parameter without building nav items. */
export function getMetricLabelKey(view: string | undefined, isEntity: boolean) {
  const key = view || (isEntity ? 'referrer' : 'path');
  return METRIC_LABEL_KEYS[key];
}

/** Whether the path is a website, link, pixel or share metrics page. */
export function isMetricsPath(pathname: string) {
  return /\/(websites|links|pixels|share)\/[^/]+\/metrics$/.test(pathname);
}

/**
 * Navigation for the metrics page: one item per metric, the selected metric, and a way back to
 * the overview. Links keep the current filters and date.
 */
export function useMetricsNavItems() {
  const { t, labels } = useMessages();
  const { query, updateParams, renderUrl, websiteId, linkId, pixelId } = useNavigation();
  const share = useShare();
  const isEntity =
    !!linkId ||
    !!pixelId ||
    share?.shareType === ENTITY_TYPE.link ||
    share?.shareType === ENTITY_TYPE.pixel;
  const excludedIds = [
    ...(isEntity ? ENTITY_EXCLUDED_IDS : []),
    ...(share && !allowShareDistinctId(share.parameters) ? ['distinctId'] : []),
  ];
  const selectedKey = query.view || (isEntity ? 'referrer' : 'path');

  const backPath = share
    ? buildPath(`/share/${share.slug}`, { ...query, view: undefined })
    : renderUrl(
        linkId ? `/links/${linkId}` : pixelId ? `/pixels/${pixelId}` : `/websites/${websiteId}`,
        { view: undefined },
      );

  const backLabel =
    linkId || share?.shareType === ENTITY_TYPE.link
      ? t(labels.link)
      : pixelId || share?.shareType === ENTITY_TYPE.pixel
        ? t(labels.pixel)
        : t(labels.overview);

  const backItem = { id: 'back', label: backLabel, path: backPath, icon: <ArrowLeft /> };

  const filterExcluded = (item: { id: string }) => !excludedIds.includes(item.id);

  const items = [
    {
      label: t(labels.pages),
      items: [
        {
          id: 'path',
          label: t(labels.path),
          path: updateParams({ view: 'path' }),
          icon: <SquareSlash />,
        },
        {
          id: 'fullPath',
          label: t(labels.url),
          path: updateParams({ view: 'fullPath' }),
          icon: <Link />,
        },
        {
          id: 'entry',
          label: t(labels.entry),
          path: updateParams({ view: 'entry' }),
          icon: <LogIn />,
        },
        {
          id: 'exit',
          label: t(labels.exit),
          path: updateParams({ view: 'exit' }),
          icon: <LogOut />,
        },
        {
          id: 'title',
          label: t(labels.title),
          path: updateParams({ view: 'title' }),
          icon: <Type />,
        },
        {
          id: 'query',
          label: t(labels.query),
          path: updateParams({ view: 'query' }),
          icon: <Search />,
        },
        {
          id: 'hostPath',
          label: t(labels.hostPath),
          path: updateParams({ view: 'hostPath' }),
          icon: <ListTree />,
        },
      ].filter(filterExcluded),
    },
    {
      label: t(labels.sources),
      items: [
        {
          id: 'referrer',
          label: t(labels.referrer),
          path: updateParams({ view: 'referrer' }),
          icon: <Share2 />,
        },
        {
          id: 'channel',
          label: t(labels.channel),
          path: updateParams({ view: 'channel' }),
          icon: <Megaphone />,
        },
        {
          id: 'domain',
          label: t(labels.domain),
          path: updateParams({ view: 'domain' }),
          icon: <Globe />,
        },
      ].filter(filterExcluded),
    },
    {
      label: t(labels.location),
      items: [
        {
          id: 'country',
          label: t(labels.country),
          path: updateParams({ view: 'country' }),
          icon: <Earth />,
        },
        {
          id: 'region',
          label: t(labels.region),
          path: updateParams({ view: 'region' }),
          icon: <MapPin />,
        },
        {
          id: 'city',
          label: t(labels.city),
          path: updateParams({ view: 'city' }),
          icon: <Landmark />,
        },
      ].filter(filterExcluded),
    },
    {
      label: t(labels.environment),
      items: [
        {
          id: 'browser',
          label: t(labels.browser),
          path: updateParams({ view: 'browser' }),
          icon: <AppWindow />,
        },
        {
          id: 'os',
          label: t(labels.os),
          path: updateParams({ view: 'os' }),
          icon: <Cpu />,
        },
        {
          id: 'device',
          label: t(labels.device),
          path: updateParams({ view: 'device' }),
          icon: <Laptop />,
        },
        {
          id: 'language',
          label: t(labels.language),
          path: updateParams({ view: 'language' }),
          icon: <Languages />,
        },
        {
          id: 'screen',
          label: t(labels.screen),
          path: updateParams({ view: 'screen' }),
          icon: <Monitor />,
        },
      ].filter(filterExcluded),
    },
    {
      label: t(labels.utm),
      items: [
        {
          id: 'utmSource',
          label: t(labels.source),
          path: updateParams({ view: 'utmSource' }),
          icon: <Link2 />,
        },
        {
          id: 'utmMedium',
          label: t(labels.medium),
          path: updateParams({ view: 'utmMedium' }),
          icon: <Send />,
        },
        {
          id: 'utmCampaign',
          label: t(labels.campaign),
          path: updateParams({ view: 'utmCampaign' }),
          icon: <Target />,
        },
        {
          id: 'utmContent',
          label: t(labels.content),
          path: updateParams({ view: 'utmContent' }),
          icon: <Layers />,
        },
        {
          id: 'utmTerm',
          label: t(labels.term),
          path: updateParams({ view: 'utmTerm' }),
          icon: <KeyRound />,
        },
      ].filter(filterExcluded),
    },
    {
      label: t(labels.other),
      items: [
        {
          id: 'event',
          label: t(labels.event),
          path: updateParams({ view: 'event' }),
          icon: <Lightning />,
        },
        {
          id: 'hostname',
          label: t(labels.hostname),
          path: updateParams({ view: 'hostname' }),
          icon: <Network />,
        },
        {
          id: 'distinctId',
          label: t(labels.distinctId),
          path: updateParams({ view: 'distinctId' }),
          icon: <Fingerprint />,
        },
        {
          id: 'tag',
          label: t(labels.tag),
          path: updateParams({ view: 'tag' }),
          icon: <Tag />,
        },
      ].filter(filterExcluded),
    },
  ];

  const selectedLabel = items
    .flatMap(group => group.items)
    .find(({ id }) => id === selectedKey)?.label;

  return { items, selectedKey, selectedLabel, backItem };
}
