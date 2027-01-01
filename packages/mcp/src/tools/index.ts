import type { AnyToolDefinition } from '../lib/tool';
import { getAnnotations } from './annotations';
import { getWebsiteDateRange } from './daterange';
import { getEventProperties } from './event-properties';
import { getEventSeries, getEventStats } from './event-stats';
import { getEvents } from './events';
import { listFunnels } from './funnels';
import { getGoals } from './goals';
import { getLink, getLinkMetrics, getLinkStats, listLinks } from './links';
import { getWebsiteMetrics } from './metrics';
import { getPerformance } from './performance';
import { getRealtime } from './realtime';
import { getRevenue, runAttribution, runFunnel, runJourney, runRetention } from './reports';
import { listSegments } from './segments';
import { getSession } from './session';
import { getSessionStats } from './session-stats';
import { getSessions } from './sessions';
import { getWebsiteStats } from './stats';
import { getWebsiteTraffic } from './traffic';
import { listWebsites } from './websites';

/** Core read-only analytics tools. */
export const coreTools: AnyToolDefinition[] = [
  listWebsites,
  getWebsiteDateRange,
  getWebsiteStats,
  getWebsiteTraffic,
  getWebsiteMetrics,
  getRealtime,
  getEvents,
  getEventStats,
  getEventSeries,
  getEventProperties,
  getSessions,
  getSessionStats,
  getSession,
  getAnnotations,
  listSegments,
];

/** Read-only tools for tracked short links. */
export const linkTools: AnyToolDefinition[] = [listLinks, getLink, getLinkStats, getLinkMetrics];

/** Higher-level report tools. */
export const reportTools: AnyToolDefinition[] = [
  listFunnels,
  runFunnel,
  getGoals,
  runJourney,
  runRetention,
  runAttribution,
  getRevenue,
  getPerformance,
];

export const allTools: AnyToolDefinition[] = [...coreTools, ...linkTools, ...reportTools];

export {
  getAnnotations,
  getEventProperties,
  getEventSeries,
  getEventStats,
  getEvents,
  getGoals,
  getLink,
  getLinkMetrics,
  getLinkStats,
  getPerformance,
  getRealtime,
  getRevenue,
  getSession,
  getSessionStats,
  getSessions,
  getWebsiteDateRange,
  getWebsiteMetrics,
  getWebsiteStats,
  getWebsiteTraffic,
  listFunnels,
  listLinks,
  listSegments,
  listWebsites,
  runAttribution,
  runFunnel,
  runJourney,
  runRetention,
};
