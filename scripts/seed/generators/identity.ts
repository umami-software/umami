import { pickRandom, uuid, type WeightedOption, weightedRandom } from '../utils.js';
import type { EventData } from './events.js';
import type { SessionData } from './sessions.js';

// A small pool, so returning visitors link several sessions to one distinct ID.
const distinctIds = Array.from({ length: 500 }, (_, i) => `user-${1001 + i}`);

const plans: WeightedOption<string>[] = [
  { value: 'free', weight: 0.6 },
  { value: 'pro', weight: 0.3 },
  { value: 'enterprise', weight: 0.1 },
];

const companySizes = ['1-10', '11-50', '51-200', '201-1000'];
const roles = ['founder', 'marketer', 'developer', 'product manager'];

export interface SessionDataEntry {
  id: string;
  websiteId: string;
  sessionId: string;
  dataKey: string;
  stringValue: string;
  dataType: number;
  distinctId: string;
  createdAt: Date;
}

export interface SessionLinkEntry {
  websiteId: string;
  sessionId: string;
  distinctId: string;
  createdAt: Date;
}

// Visitors who sign up or buy are identified, the way a site calls umami.identify() after login.
export function identifySession(
  session: SessionData,
  events: EventData[],
  identifyEvents: string[],
): { sessionData: SessionDataEntry[]; sessionLink: SessionLinkEntry } | null {
  const event = events.find(e => e.eventName && identifyEvents.includes(e.eventName));
  if (!event) return null;

  const distinctId = pickRandom(distinctIds);
  session.distinctId = distinctId;

  const properties = {
    plan: weightedRandom(plans),
    company_size: pickRandom(companySizes),
    role: pickRandom(roles),
  };

  return {
    sessionData: Object.entries(properties).map(([dataKey, stringValue]) => ({
      id: uuid(),
      websiteId: session.websiteId,
      sessionId: session.id,
      dataKey,
      stringValue,
      dataType: 1, // string
      distinctId,
      createdAt: event.createdAt,
    })),
    sessionLink: {
      websiteId: session.websiteId,
      sessionId: session.id,
      distinctId,
      createdAt: event.createdAt,
    },
  };
}
