import { addSeconds, random, randomFloat, uuid } from '../utils.js';
import { EVENT_TYPE, type EventData } from './events.js';

// Share of page views that report Web Vitals.
const SAMPLE_RATE = 0.4;

// Most loads are fast, with a slow tail, so p75 and p95 differ visibly.
function vital(min: number, max: number, decimals: number): number {
  const value = randomFloat(min, max) * (random() < 0.1 ? 2.5 : 1);
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function generatePerformanceEvents(events: EventData[]): EventData[] {
  const result: EventData[] = [];

  for (const event of events) {
    if (event.eventType !== EVENT_TYPE.pageView || random() >= SAMPLE_RATE) continue;

    result.push({
      ...event,
      id: uuid(),
      eventType: EVENT_TYPE.performance,
      referrerDomain: null,
      referrerPath: null,
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      utmContent: null,
      utmTerm: null,
      gclid: null,
      fbclid: null,
      tag: null,
      // Half a second off the whole seconds that other events in the visit are spaced by, so
      // no two share a timestamp. Journeys order a visit's events by time, and a tie comes back
      // in any order, which changes the counts from one query to the next.
      createdAt: addSeconds(event.createdAt, 3.5),
      lcp: vital(1200, 2800, 1),
      inp: vital(60, 220, 1),
      cls: vital(0, 0.12, 4),
      fcp: vital(700, 1800, 1),
      ttfb: vital(120, 600, 1),
    });
  }

  return result;
}
