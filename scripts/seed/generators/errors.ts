import { normalizeError } from '../../../src/lib/errors/normalize.js';
import { addSeconds, random, randomInt, uuid } from '../utils.js';
import { EVENT_TYPE, type EventData } from './events.js';
import type { SessionData } from './sessions.js';

export interface ErrorConfig {
  name: string;
  message: string;
  stack: string;
  path: string;
  weight: number;
  handled: boolean;
  release: string;
  status?: 'resolved' | 'ignored';
}

export interface ErrorIssueData {
  id: string;
  websiteId: string;
  fingerprint: string;
  title: string;
  status: string;
  resolvedAt: Date | null;
  createdAt: Date;
}

export interface ErrorEventData {
  id: string;
  websiteId: string;
  issueId: string;
  sessionId: string;
  visitId: string;
  createdAt: Date;
  receivedAt: Date;
  name: string;
  message: string;
  stack: string;
  frames: object[];
  tags: Record<string, string>;
  handled: boolean;
  urlPath: string;
  release: string;
  environment: string;
  browser: string;
  os: string;
  device: string;
}

export function generateErrorsForSession(
  session: SessionData,
  events: EventData[],
  hostname: string,
  configs: ErrorConfig[],
): { issues: ErrorIssueData[]; errorEvents: ErrorEventData[] } {
  const issues: ErrorIssueData[] = [];
  const errorEvents: ErrorEventData[] = [];

  for (const event of events) {
    if (event.eventType !== EVENT_TYPE.pageView) continue;

    for (const config of configs) {
      if (event.urlPath !== config.path || random() >= config.weight) continue;

      const createdAt = addSeconds(event.createdAt, randomInt(1, 20));
      // Same normalization as ingestion, so issue ids, fingerprints and frames match real data.
      const { issueId, fingerprint, ...normalized } = normalizeError({
        version: 1,
        website: event.websiteId,
        eventId: uuid(),
        timestamp: createdAt.getTime(),
        name: config.name,
        message: config.message,
        stack: config.stack,
        handled: config.handled,
        url: `https://${hostname}${config.path}`,
        release: config.release,
        environment: 'production',
        tags: {},
      });

      issues.push({
        id: issueId,
        websiteId: event.websiteId,
        fingerprint,
        title: `${normalized.name}: ${normalized.message}`.slice(0, 2200),
        status: config.status ?? 'unresolved',
        resolvedAt: config.status === 'resolved' ? createdAt : null,
        createdAt,
      });

      errorEvents.push({
        ...normalized,
        id: uuid(),
        websiteId: event.websiteId,
        issueId,
        sessionId: session.id,
        visitId: event.visitId,
        createdAt,
        receivedAt: createdAt,
        handled: config.handled,
        browser: session.browser,
        os: session.os,
        device: session.device,
      });
    }
  }

  return { issues, errorEvents };
}
