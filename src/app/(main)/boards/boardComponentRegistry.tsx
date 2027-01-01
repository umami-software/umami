import type { ComponentType } from 'react';
import { TextBlock } from '@/app/(main)/boards/TextBlock';
import { LinkMetricsBar } from '@/app/(main)/links/[linkId]/LinkMetricsBar';
import { PixelMetricsBar } from '@/app/(main)/pixels/[pixelId]/PixelMetricsBar';
import { BoardFunnel } from '@/app/(main)/websites/[websiteId]/(reports)/funnels/BoardFunnel';
import { BoardGoal } from '@/app/(main)/websites/[websiteId]/(reports)/goals/BoardGoal';
import { BoardRevenueChart } from '@/app/(main)/websites/[websiteId]/(reports)/revenue/BoardRevenueChart';
import { BoardRevenueMetricsBar } from '@/app/(main)/websites/[websiteId]/(reports)/revenue/BoardRevenueMetricsBar';
import { BoardRevenueMetricsTable } from '@/app/(main)/websites/[websiteId]/(reports)/revenue/BoardRevenueMetricsTable';
import { BoardUTM } from '@/app/(main)/websites/[websiteId]/(reports)/utm/BoardUTM';
import { BoardEventProperties } from '@/app/(main)/websites/[websiteId]/events/BoardEventProperties';
import { EventsMetricsBar } from '@/app/(main)/websites/[websiteId]/events/EventsMetricsBar';
import { BoardRealtimeActiveUsers } from '@/app/(main)/websites/[websiteId]/realtime/BoardRealtimeActiveUsers';
import { BoardRealtimePanel } from '@/app/(main)/websites/[websiteId]/realtime/BoardRealtimePanel';
import { WebsiteChart } from '@/app/(main)/websites/[websiteId]/WebsiteChart';
import { WebsiteMetricsBar } from '@/app/(main)/websites/[websiteId]/WebsiteMetricsBar';
import {
  Calendar,
  ChartColumnBig,
  ChartPie,
  FileText,
  GitBranch,
  Globe,
  PanelTop,
  Sheet,
  Target,
  Users,
} from '@/components/icons';
import { EventsChart } from '@/components/metrics/EventsChart';
import { MetricsTable } from '@/components/metrics/MetricsTable';
import { WeeklyTrafficChart } from '@/components/metrics/WeeklyTrafficChart';
import { WorldMap } from '@/components/metrics/WorldMap';
import {
  BOARD_ENTITY_TYPES,
  type BoardEntityType,
  type BoardType,
  isScopedBoardType,
} from '@/lib/boards';
import { CURRENCIES, DEFAULT_CURRENCY } from '@/lib/constants';
import type { BoardComponentConfig } from '@/lib/types';

export interface ConfigField {
  name: string;
  label: string;
  type:
    | 'select'
    | 'segmented'
    | 'number'
    | 'text'
    | 'textarea'
    | 'report'
    | 'event'
    | 'eventProperty';
  options?: { label: string; value: string }[];
  optionsByEntityType?: Record<string, { label: string; value: string }[]>;
  defaultValue?: any;
  reportType?: string;
  required?: boolean;
}

export type BoardComponentSurface = 'none' | 'panel' | 'panel-flush';

export interface ComponentDefinition {
  type: string;
  name: string;
  description: string;
  category: string;
  group?: string;
  icon: ComponentType<any>;
  component: ComponentType<any>;
  componentByEntityType?: Record<string, ComponentType<any>>;
  defaultProps?: Record<string, any>;
  configFields?: ConfigField[];
  // Keep preview implementations and their sample data in the editor.
  preview: keyof typeof import('./[boardId]/boardPreviews');
  entities: 'none' | readonly [BoardEntityType, ...BoardEntityType[]];
  fixedEntityOnly?: boolean;
  /** How the board frames this component: 'none' rests directly on the page (self-framed), 'panel' wraps in a padded card, 'panel-flush' wraps in a flush card. Defaults to 'panel'. */
  surface?: BoardComponentSurface;
}

export const CATEGORIES = [
  { key: 'overview', name: 'Overview' },
  { key: 'tables', name: 'Tables' },
  { key: 'visualization', name: 'Visualization' },
  { key: 'content', name: 'Content' },
] as const;

const METRIC_TYPES = [
  { label: 'Path', value: 'path' },
  { label: 'URL', value: 'fullPath' },
  { label: 'Entry page', value: 'entry' },
  { label: 'Exit page', value: 'exit' },
  { label: 'Title', value: 'title' },
  { label: 'Query', value: 'query' },
  { label: 'Referrer', value: 'referrer' },
  { label: 'Channel', value: 'channel' },
  { label: 'Country', value: 'country' },
  { label: 'Region', value: 'region' },
  { label: 'City', value: 'city' },
  { label: 'Browser', value: 'browser' },
  { label: 'OS', value: 'os' },
  { label: 'Device', value: 'device' },
  { label: 'Language', value: 'language' },
  { label: 'Screen', value: 'screen' },
  { label: 'UTM Source', value: 'utmSource' },
  { label: 'UTM Medium', value: 'utmMedium' },
  { label: 'UTM Campaign', value: 'utmCampaign' },
  { label: 'UTM Content', value: 'utmContent' },
  { label: 'UTM Term', value: 'utmTerm' },
  { label: 'Event', value: 'event' },
  { label: 'Hostname', value: 'hostname' },
];

const PIXEL_LINK_METRIC_TYPES = METRIC_TYPES.filter(({ value }) =>
  ['referrer', 'channel', 'browser', 'os', 'device', 'country', 'region', 'city'].includes(value),
);

const LIMIT_OPTIONS = [
  { label: '5', value: '5' },
  { label: '10', value: '10' },
  { label: '20', value: '20' },
];

const UTM_PARAM_OPTIONS = [
  { label: 'Source', value: 'utm_source' },
  { label: 'Medium', value: 'utm_medium' },
  { label: 'Campaign', value: 'utm_campaign' },
  { label: 'Content', value: 'utm_content' },
  { label: 'Term', value: 'utm_term' },
];

const REVENUE_METRIC_TYPE_OPTIONS = [
  { label: 'Referrers', value: 'referrer' },
  { label: 'Channels', value: 'channel' },
  { label: 'Countries', value: 'country' },
  { label: 'Regions', value: 'region' },
];

const CURRENCY_OPTIONS = CURRENCIES.map(({ id, name }) => ({
  label: `${id} - ${name}`,
  value: id,
}));

const PixelMetricsBarAdapter = ({ websiteId }: { websiteId?: string }) =>
  websiteId ? <PixelMetricsBar pixelId={websiteId} /> : null;

const LinkMetricsBarAdapter = ({ websiteId }: { websiteId?: string }) =>
  websiteId ? <LinkMetricsBar linkId={websiteId} /> : null;

const ALL_ENTITIES = [
  BOARD_ENTITY_TYPES.website,
  BOARD_ENTITY_TYPES.pixel,
  BOARD_ENTITY_TYPES.link,
] as const;

const componentDefinitions: ComponentDefinition[] = [
  // Overview
  {
    type: 'WebsiteMetricsBar',
    preview: 'WebsiteMetricsBarPreview',
    entities: ALL_ENTITIES,
    name: 'Metrics bar',
    description: 'Key metrics: views, visitors, bounces, time on site',
    category: 'overview',
    group: 'Traffic',
    icon: PanelTop,
    component: WebsiteMetricsBar,
    componentByEntityType: {
      pixel: PixelMetricsBarAdapter,
      link: LinkMetricsBarAdapter,
    },
    surface: 'none',
  },
  {
    type: 'EventsMetricsBar',
    preview: 'EventsMetricsBarPreview',
    entities: ['website'],
    name: 'Event metrics bar',
    description: 'Key metrics: visitors, visits, events, unique events',
    category: 'overview',
    group: 'Events',
    icon: PanelTop,
    component: EventsMetricsBar,
    surface: 'none',
  },
  {
    type: 'Goal',
    preview: 'GoalPreview',
    entities: ['website'],
    fixedEntityOnly: true,
    name: 'Goal',
    description: 'Conversion progress for a saved goal',
    category: 'overview',
    group: 'Behavior',
    icon: Target,
    component: BoardGoal,
    configFields: [
      {
        name: 'reportId',
        label: 'Saved goal',
        type: 'report',
        reportType: 'goal',
        required: true,
      },
    ],
  },
  {
    type: 'Funnel',
    preview: 'FunnelPreview',
    entities: ['website'],
    fixedEntityOnly: true,
    name: 'Funnel',
    description: 'Step conversion for a saved funnel',
    category: 'overview',
    group: 'Behavior',
    icon: GitBranch,
    component: BoardFunnel,
    configFields: [
      {
        name: 'reportId',
        label: 'Saved funnel',
        type: 'report',
        reportType: 'funnel',
        required: true,
      },
    ],
  },
  {
    type: 'WebsiteChart',
    preview: 'WebsiteChartPreview',
    entities: ALL_ENTITIES,
    name: 'Visitors chart',
    description: 'Page views and visitors over time',
    category: 'overview',
    group: 'Traffic',
    icon: ChartColumnBig,
    component: WebsiteChart,
  },
  {
    type: 'UTM',
    preview: 'UTMPreview',
    entities: ['website'],
    name: 'UTM',
    description: 'List and pie chart for one UTM parameter',
    category: 'visualization',
    group: 'Growth',
    icon: ChartPie,
    component: BoardUTM,
    surface: 'none',
    defaultProps: { param: 'utm_source', limit: 10 },
    configFields: [
      {
        name: 'param',
        label: 'UTM param',
        type: 'select',
        options: UTM_PARAM_OPTIONS,
        defaultValue: 'utm_source',
      },
      {
        name: 'limit',
        label: 'Rows',
        type: 'segmented',
        options: LIMIT_OPTIONS,
        defaultValue: '10',
      },
    ],
  },
  {
    type: 'RealtimeActiveUsers',
    preview: 'RealtimeActiveUsersPreview',
    entities: ['website'],
    name: 'Active users',
    description: 'Current visitors online',
    category: 'overview',
    group: 'Realtime',
    icon: Users,
    component: BoardRealtimeActiveUsers,
  },
  {
    type: 'RevenueMetricsBar',
    preview: 'RevenueMetricsBarPreview',
    entities: ['website'],
    name: 'Revenue metrics bar',
    description: 'Revenue summary: total, AOV, ARPU, orders, and customers',
    category: 'overview',
    group: 'Revenue',
    icon: PanelTop,
    component: BoardRevenueMetricsBar,
    surface: 'none',
    defaultProps: { currency: DEFAULT_CURRENCY },
    configFields: [
      {
        name: 'currency',
        label: 'Currency',
        type: 'select',
        options: CURRENCY_OPTIONS,
        defaultValue: DEFAULT_CURRENCY,
      },
    ],
  },
  {
    type: 'RevenueChart',
    preview: 'RevenueChartPreview',
    entities: ['website'],
    name: 'Revenue chart',
    description: 'Revenue over time',
    category: 'visualization',
    group: 'Revenue',
    icon: ChartColumnBig,
    component: BoardRevenueChart,
    defaultProps: { currency: DEFAULT_CURRENCY },
    configFields: [
      {
        name: 'currency',
        label: 'Currency',
        type: 'select',
        options: CURRENCY_OPTIONS,
        defaultValue: DEFAULT_CURRENCY,
      },
    ],
  },
  {
    type: 'RevenueMetricsTable',
    preview: 'RevenueMetricsTablePreview',
    entities: ['website'],
    name: 'Revenue metrics table',
    description: 'Revenue breakdown by source or location',
    category: 'tables',
    group: 'Revenue',
    icon: Sheet,
    component: BoardRevenueMetricsTable,
    surface: 'none',
    defaultProps: { type: 'referrer', currency: DEFAULT_CURRENCY },
    configFields: [
      {
        name: 'type',
        label: 'Metric type',
        type: 'select',
        options: REVENUE_METRIC_TYPE_OPTIONS,
        defaultValue: 'referrer',
      },
      {
        name: 'currency',
        label: 'Currency',
        type: 'select',
        options: CURRENCY_OPTIONS,
        defaultValue: DEFAULT_CURRENCY,
      },
    ],
  },

  {
    type: 'MetricsTable',
    preview: 'MetricsTablePreview',
    entities: ALL_ENTITIES,
    name: 'Metrics table',
    description: 'Table of metrics by dimension',
    category: 'tables',
    group: 'Traffic',
    icon: Sheet,
    component: MetricsTable,
    surface: 'none',
    defaultProps: { type: 'path', limit: 10 },
    configFields: [
      {
        name: 'type',
        label: 'Metric type',
        type: 'select',
        options: METRIC_TYPES,
        optionsByEntityType: {
          pixel: PIXEL_LINK_METRIC_TYPES,
          link: PIXEL_LINK_METRIC_TYPES,
        },
        defaultValue: 'path',
      },
      {
        name: 'limit',
        label: 'Rows',
        type: 'segmented',
        options: LIMIT_OPTIONS,
        defaultValue: '10',
      },
    ],
  },

  // Visualization
  {
    type: 'WorldMap',
    preview: 'WorldMapPreview',
    entities: ALL_ENTITIES,
    name: 'World map',
    description: 'Geographic distribution of visitors',
    category: 'visualization',
    group: 'Traffic',
    icon: Globe,
    component: WorldMap,
    surface: 'panel-flush',
  },
  {
    type: 'WeeklyTraffic',
    preview: 'WeeklyTrafficPreview',
    entities: ['website'],
    name: 'Weekly traffic',
    description: 'Traffic by day and hour',
    category: 'visualization',
    group: 'Traffic',
    icon: Calendar,
    component: WeeklyTrafficChart,
    surface: 'panel-flush',
  },
  {
    type: 'EventsChart',
    preview: 'EventsChartPreview',
    entities: ['website'],
    name: 'Events chart',
    description: 'Custom events over time',
    category: 'visualization',
    group: 'Events',
    icon: ChartPie,
    component: EventsChart,
  },
  {
    type: 'EventProperties',
    preview: 'EventPropertiesPreview',
    entities: ['website'],
    name: 'Event properties',
    description: 'List and pie chart for one property of an event',
    category: 'visualization',
    group: 'Events',
    icon: ChartPie,
    component: BoardEventProperties,
    surface: 'none',
    defaultProps: { limit: 10 },
    configFields: [
      {
        name: 'eventName',
        label: 'Event',
        type: 'event',
        required: true,
      },
      {
        name: 'propertyName',
        label: 'Property',
        type: 'eventProperty',
        required: true,
      },
      {
        name: 'limit',
        label: 'Rows',
        type: 'segmented',
        options: LIMIT_OPTIONS,
        defaultValue: '10',
      },
    ],
  },

  // Content
  {
    type: 'TextBlock',
    preview: 'TextBlockPreview',
    entities: 'none',
    name: 'Text',
    description: 'Free-form text content',
    category: 'content',
    group: 'Content',
    icon: FileText,
    component: TextBlock,
    defaultProps: { text: '' },
    configFields: [
      {
        name: 'text',
        label: 'Text',
        type: 'textarea',
        defaultValue: '',
      },
    ],
  },
];

// Saved boards can still render and edit these panels, but the picker no longer offers them.
const legacyDefinitions: ComponentDefinition[] = [
  {
    type: 'RealtimeHeader',
    preview: 'RealtimeHeaderPreview',
    entities: ['website'],
    name: 'Realtime metrics bar',
    description: 'Live views, visitors, events, and countries',
    category: 'overview',
    group: 'Realtime',
    icon: PanelTop,
    component: BoardRealtimePanel,
    surface: 'none',
  },
  {
    type: 'RealtimeChart',
    preview: 'RealtimeChartPreview',
    entities: ['website'],
    name: 'Realtime chart',
    description: 'Live visitors and page views by minute',
    category: 'visualization',
    group: 'Realtime',
    icon: ChartColumnBig,
    component: ({ websiteId }) => <BoardRealtimePanel websiteId={websiteId} chart />,
  },
];

const definitionMap = new Map(
  [...componentDefinitions, ...legacyDefinitions].map(def => [def.type, def]),
);

export function getComponentDefinitions(): ComponentDefinition[] {
  return componentDefinitions;
}

export function getComponentDefinition(type: string): ComponentDefinition | undefined {
  return definitionMap.get(type);
}

// Board parameters are stored as sent, so a component only receives the settings its editor offers.
export function getComponentProps(def: ComponentDefinition, props: BoardComponentConfig['props']) {
  const names = (def.configFields ?? []).flatMap(({ name, type }) =>
    // The property picker also saves the property's data type.
    type === 'eventProperty' ? [name, 'dataType'] : [name],
  );

  return Object.fromEntries(
    names.filter(name => props?.[name] !== undefined).map(name => [name, props[name]]),
  );
}

export function getComponentsByCategory(category: string): ComponentDefinition[] {
  return componentDefinitions.filter(def => def.category === category);
}

const COMPONENT_GROUP_ORDER: string[] = [
  'Traffic',
  'Events',
  'Behavior',
  'Realtime',
  'Growth',
  'Revenue',
  'Content',
];

export function getDefaultConfigValues(
  def: ComponentDefinition,
  config?: BoardComponentConfig,
  entityType?: BoardEntityType,
) {
  const defaults: Record<string, any> = {};

  for (const field of def.configFields ?? []) {
    defaults[field.name] = field.defaultValue;
  }

  if (def.defaultProps) {
    Object.assign(defaults, def.defaultProps);
  }

  for (const field of def.configFields ?? []) {
    if (field.type !== 'select' && field.type !== 'segmented') {
      continue;
    }

    const options = (entityType && field.optionsByEntityType?.[entityType]) ?? field.options;
    const currentValue = defaults[field.name];

    if (options?.length && !options.some(option => String(option.value) === String(currentValue))) {
      defaults[field.name] = options[0].value;
    }
  }

  if (config?.props) {
    Object.assign(defaults, config.props);
  }

  return defaults;
}

export function isBoardComponentSupported(
  def: ComponentDefinition,
  entityType?: BoardEntityType,
  boardType?: BoardType,
) {
  if (def.fixedEntityOnly && isScopedBoardType(boardType)) return false;
  return !entityType || def.entities === 'none' || def.entities.includes(entityType);
}

export function getComponentGroups(
  boardType: BoardType,
  entityType: BoardEntityType | undefined,
  search: string,
  selectedType?: string,
) {
  const query = search.trim().toLowerCase();
  const groups = new Map<string, ComponentDefinition[]>();
  for (const def of componentDefinitions) {
    if (def.type !== selectedType && !isBoardComponentSupported(def, entityType, boardType))
      continue;
    const group = def.group ?? 'Other';
    if (
      query &&
      ![def.name, def.description, def.group].some(text => text?.toLowerCase().includes(query))
    )
      continue;
    const items = groups.get(group) ?? [];
    items.push(def);
    groups.set(group, items);
  }
  const order = new Map(COMPONENT_GROUP_ORDER.map((group, index) => [group, index]));
  return Array.from(groups, ([group, definitions]) => ({ group, definitions })).sort(
    (a, b) =>
      (order.get(a.group) ?? Number.MAX_SAFE_INTEGER) -
        (order.get(b.group) ?? Number.MAX_SAFE_INTEGER) || a.group.localeCompare(b.group),
  );
}
