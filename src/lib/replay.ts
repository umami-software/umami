export const RRWEB_EVENT_TYPE = {
  Meta: 4,
  FullSnapshot: 2,
  Custom: 5,
} as const;

export const REPLAY_EVENT_FRAGMENT_TYPE = 'umami:rrweb-event-fragment';
export const REPLAY_CUSTOM_EVENT_TAG = 'umami';

export type ReplayEventKind = 'error' | 'conversion' | 'event';

export interface ReplayEventMarker {
  id: string;
  name: string;
  label: string;
  kind: ReplayEventKind;
  offsetMs: number;
  timestamp: number;
}

export interface ReplayEventMarkerGroup {
  id: string;
  offsetMs: number;
  primary: ReplayEventMarker;
  events: ReplayEventMarker[];
}

const REPLAY_EVENT_KIND_PRIORITY: Record<ReplayEventKind, number> = {
  error: 3,
  conversion: 2,
  event: 1,
};

const ERROR_KEYWORD_PATTERN = /\b(error|fail|failed|failure|invalid)\b/;
const CONVERSION_EVENT_NAMES = new Set<string>([
  'conversion',
  'generate_lead',
  'purchase',
  'signup',
  'sign_up',
  'signup_complete',
  'checkout_complete',
  'order_complete',
  'booked',
  'subscribed',
  'subscribe_complete',
  'lead_saved',
]);

function classifyReplayEventKind(name: string, explicitKind?: unknown): ReplayEventKind {
  if (explicitKind === 'error' || explicitKind === 'conversion' || explicitKind === 'event') {
    return explicitKind;
  }

  const lower = name.toLowerCase();

  if (ERROR_KEYWORD_PATTERN.test(lower.replace(/[_-]+/g, ' '))) {
    return 'error';
  }

  if (CONVERSION_EVENT_NAMES.has(lower.replace(/[\s-]+/g, '_').trim())) {
    return 'conversion';
  }

  return 'event';
}

function formatReplayEventLabel(name: string, explicitLabel?: unknown): string {
  if (typeof explicitLabel === 'string') {
    const trimmed = explicitLabel.trim();

    if (trimmed) {
      return trimmed;
    }
  }

  const formatted = name.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

  return formatted ? formatted.charAt(0).toUpperCase() + formatted.slice(1) : name;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function getReplayEventMarkers(events: any[] | null | undefined): ReplayEventMarker[] {
  if (!Array.isArray(events) || events.length === 0) {
    return [];
  }

  let startTimestamp = Number.POSITIVE_INFINITY;

  for (const event of events) {
    const timestamp = event?.timestamp;

    if (typeof timestamp === 'number' && Number.isFinite(timestamp) && timestamp < startTimestamp) {
      startTimestamp = timestamp;
    }
  }

  if (!Number.isFinite(startTimestamp)) {
    return [];
  }

  const seen = new Set<string>();
  const markers: ReplayEventMarker[] = [];

  for (const event of events) {
    if (event?.type !== RRWEB_EVENT_TYPE.Custom || event?.data?.tag !== REPLAY_CUSTOM_EVENT_TAG) {
      continue;
    }

    const payload = event.data.payload;

    if (!isPlainObject(payload) || typeof payload.name !== 'string') {
      continue;
    }

    const name = payload.name.trim();
    const timestamp = event.timestamp;

    if (!name || typeof timestamp !== 'number' || !Number.isFinite(timestamp)) {
      continue;
    }

    const dedupeKey = `${name}\0${timestamp}`;

    if (seen.has(dedupeKey)) {
      continue;
    }

    seen.add(dedupeKey);

    markers.push({
      id: `${name}-${timestamp}`,
      name,
      label: formatReplayEventLabel(name, payload.label),
      kind: classifyReplayEventKind(name, payload.kind),
      offsetMs: Math.max(0, timestamp - startTimestamp),
      timestamp,
    });
  }

  return markers.sort((a, b) => a.offsetMs - b.offsetMs || a.name.localeCompare(b.name));
}

function pickPrimaryMarker(events: ReplayEventMarker[]): ReplayEventMarker {
  let primary = events[0];

  for (let i = 1; i < events.length; i++) {
    const candidate = events[i];
    const candidatePriority = REPLAY_EVENT_KIND_PRIORITY[candidate.kind];
    const primaryPriority = REPLAY_EVENT_KIND_PRIORITY[primary.kind];

    if (
      candidatePriority > primaryPriority ||
      (candidatePriority === primaryPriority && candidate.offsetMs < primary.offsetMs)
    ) {
      primary = candidate;
    }
  }

  return primary;
}

export function findActiveReplayMarkerId(
  markers: ReplayEventMarker[],
  currentTimeMs: number,
  toleranceMs = 500,
): string | null {
  if (!markers.length) {
    return null;
  }

  let low = 0;
  let high = markers.length - 1;

  while (low < high) {
    const mid = (low + high) >> 1;

    if (markers[mid].offsetMs < currentTimeMs) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }

  let closestId: string | null = null;
  let closestDistance = Number.POSITIVE_INFINITY;

  for (const index of [low - 1, low]) {
    if (index < 0 || index >= markers.length) {
      continue;
    }

    const marker = markers[index];
    const distance = Math.abs(currentTimeMs - marker.offsetMs);

    if (distance <= toleranceMs && distance < closestDistance) {
      closestId = marker.id;
      closestDistance = distance;
    }
  }

  return closestId;
}

export function groupReplayEventMarkers(
  markers: ReplayEventMarker[],
  totalTimeMs: number,
  thresholdRatio = 0.025,
): ReplayEventMarkerGroup[] {
  if (!markers.length) {
    return [];
  }

  const thresholdMs = Math.max(500, totalTimeMs * thresholdRatio);
  const groups: ReplayEventMarkerGroup[] = [];
  let bucket: ReplayEventMarker[] = [markers[0]];
  let groupStartOffset = markers[0].offsetMs;

  const flushBucket = () => {
    const primary = pickPrimaryMarker(bucket);

    groups.push({
      id: primary.id,
      offsetMs: primary.offsetMs,
      primary,
      events: bucket,
    });
  };

  for (let i = 1; i < markers.length; i++) {
    const marker = markers[i];

    if (marker.offsetMs - groupStartOffset <= thresholdMs) {
      bucket.push(marker);
    } else {
      flushBucket();
      bucket = [marker];
      groupStartOffset = marker.offsetMs;
    }
  }

  flushBucket();

  let merged: boolean;

  do {
    merged = false;
    groups.sort((a, b) => a.offsetMs - b.offsetMs);

    for (let i = 0; i < groups.length - 1; i++) {
      const current = groups[i];
      const next = groups[i + 1];

      if (next.offsetMs - current.offsetMs <= thresholdMs) {
        const events = [...current.events, ...next.events].sort(
          (a, b) => a.offsetMs - b.offsetMs || a.name.localeCompare(b.name),
        );
        const primary = pickPrimaryMarker(events);

        groups.splice(i, 2, {
          id: primary.id,
          offsetMs: primary.offsetMs,
          primary,
          events,
        });
        merged = true;
        break;
      }
    }
  } while (merged);

  return groups;
}

interface ReplayEventFragment {
  type: typeof REPLAY_EVENT_FRAGMENT_TYPE;
  timestamp?: number;
  data: {
    id: string;
    index: number;
    total: number;
    value: string;
  };
}

export function isReplayEventFragment(event: any): event is ReplayEventFragment {
  const { data } = event || {};

  return (
    event?.type === REPLAY_EVENT_FRAGMENT_TYPE &&
    typeof data?.id === 'string' &&
    Number.isInteger(data?.index) &&
    Number.isInteger(data?.total) &&
    data.index >= 0 &&
    data.index < data.total &&
    typeof data?.value === 'string'
  );
}

export function getReplayEventCount(events: any[] | null | undefined) {
  if (!Array.isArray(events)) {
    return 0;
  }

  return events.reduce((count, event) => {
    if (isReplayEventFragment(event)) {
      return count + (event.data.index === 0 ? 1 : 0);
    }

    return count + 1;
  }, 0);
}

export function restoreReplayEventFragments(events: any[] | null | undefined) {
  if (!Array.isArray(events)) {
    return [];
  }

  const restored: any[] = [];
  const pending = new Map<
    string,
    {
      total: number;
      values: Map<number, string>;
      received: number;
    }
  >();

  for (const event of events) {
    if (!isReplayEventFragment(event)) {
      restored.push(event);
      continue;
    }

    const { id, index, total, value } = event.data;
    let fragment = pending.get(id);

    if (!fragment || fragment.total !== total) {
      fragment = {
        total,
        values: new Map(),
        received: 0,
      };
      pending.set(id, fragment);
    }

    if (!fragment.values.has(index)) {
      fragment.values.set(index, value);
      fragment.received += 1;
    }

    if (fragment.received === fragment.total) {
      pending.delete(id);

      try {
        let serialized = '';

        for (let i = 0; i < fragment.total; i++) {
          serialized += fragment.values.get(i) || '';
        }

        restored.push(JSON.parse(serialized));
      } catch {
        // Ignore malformed fragment groups. A partial replay is better than failing the whole response.
      }
    }
  }

  return restored;
}

export function hasReplayFullSnapshot(events: any[] | null | undefined) {
  return (
    Array.isArray(events) && events.some(event => event?.type === RRWEB_EVENT_TYPE.FullSnapshot)
  );
}

export function hasReplayableFullSnapshot(events: any[] | null | undefined) {
  return (
    Array.isArray(events) &&
    events.some(event => {
      const { data } = event || {};
      const { node } = data || {};

      return (
        event?.type === RRWEB_EVENT_TYPE.FullSnapshot &&
        Number.isInteger(node?.type) &&
        Array.isArray(node?.childNodes)
      );
    })
  );
}

export function hasReplayMeta(events: any[] | null | undefined) {
  return Array.isArray(events) && events.some(event => event?.type === RRWEB_EVENT_TYPE.Meta);
}

function getReplayDimension(value: any) {
  const dimension = Number(value);

  return Number.isFinite(dimension) && dimension > 0 ? dimension : null;
}

export function getReplayViewport(events: any[] | null | undefined) {
  if (!Array.isArray(events)) {
    return null;
  }

  const meta = events.find(event => {
    const width = getReplayDimension(event?.data?.width);
    const height = getReplayDimension(event?.data?.height);

    return event?.type === RRWEB_EVENT_TYPE.Meta && width && height;
  });

  if (!meta) {
    return null;
  }

  return {
    width: getReplayDimension(meta.data.width) as number,
    height: getReplayDimension(meta.data.height) as number,
  };
}

function getReplayTimestamp(event: any) {
  const timestamp = Number(event?.timestamp);

  return Number.isFinite(timestamp) ? timestamp : null;
}

export function getReplayPlayerEvents(events: any[] | null | undefined) {
  if (!Array.isArray(events)) {
    return [];
  }

  const replayEvents = events.filter(
    event => event && typeof event === 'object' && event.type !== undefined && event.type !== null,
  );

  if (!hasReplayableFullSnapshot(replayEvents)) {
    return [];
  }

  const firstTimestamp =
    replayEvents.map(getReplayTimestamp).find(timestamp => timestamp !== null) ?? Date.now();
  let lastTimestamp = firstTimestamp - 1;

  const normalizedEvents = replayEvents.map(event => {
    const timestamp = getReplayTimestamp(event);

    if (timestamp !== null) {
      lastTimestamp = timestamp;

      return typeof event.timestamp === 'number' ? event : { ...event, timestamp };
    }

    lastTimestamp += 1;

    return { ...event, timestamp: lastTimestamp };
  });

  if (normalizedEvents.length === 1) {
    return [
      normalizedEvents[0],
      {
        ...normalizedEvents[0],
        timestamp: normalizedEvents[0].timestamp + 1,
      },
    ];
  }

  return normalizedEvents;
}

export function canReplayEvents(events: any[] | null | undefined) {
  return getReplayPlayerEvents(events).length >= 2;
}
