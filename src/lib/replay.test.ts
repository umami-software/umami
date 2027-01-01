import { expect, test } from 'vitest';
import {
  canReplayEvents,
  findActiveReplayMarkerId,
  getReplayEventCount,
  getReplayEventMarkers,
  getReplayPlayerEvents,
  getReplayViewport,
  groupReplayEventMarkers,
  hasReplayableFullSnapshot,
  hasReplayFullSnapshot,
  hasReplayMeta,
  REPLAY_CUSTOM_EVENT_TAG,
  REPLAY_EVENT_FRAGMENT_TYPE,
  RRWEB_EVENT_TYPE,
  restoreReplayEventFragments,
} from './replay';

const fullSnapshot = {
  type: 2,
  timestamp: 1781553116151,
  data: {
    node: {
      type: 0,
      id: 1,
      childNodes: [{ type: 2, id: 2, tagName: 'html', attributes: {}, childNodes: [] }],
    },
    initialOffset: { left: 0, top: 0 },
  },
};

test('hasReplayFullSnapshot returns true when a full snapshot is present', () => {
  expect(hasReplayFullSnapshot([{ type: 4 }, { type: 2 }, { type: 3 }])).toBe(true);
});

test('hasReplayMeta returns true when a meta event is present', () => {
  expect(hasReplayMeta([{ type: 4 }, { type: 2 }, { type: 3 }])).toBe(true);
});

test('getReplayViewport returns the recorded viewport dimensions', () => {
  expect(getReplayViewport(null)).toBe(null);
  expect(getReplayViewport([{ type: 4, data: { width: 0, height: 768 } }])).toBe(null);
  expect(getReplayViewport([{ type: 4, data: { width: '1024', height: '1365' } }])).toEqual({
    width: 1024,
    height: 1365,
  });
});

test('hasReplayableFullSnapshot returns true when a usable full snapshot is present', () => {
  expect(hasReplayableFullSnapshot([{ type: 4 }, fullSnapshot, { type: 3 }])).toBe(true);
});

test('canReplayEvents requires events that can be normalized with a full snapshot', () => {
  expect(canReplayEvents([{ type: 4, timestamp: 1781553116150 }, fullSnapshot])).toBe(true);
  expect(canReplayEvents([fullSnapshot])).toBe(true);
  expect(canReplayEvents([{ type: 4, timestamp: 1781553116150 }, { type: 2 }])).toBe(false);
  expect(canReplayEvents([{ type: 4, timestamp: 1781553116150 }, { type: 3 }])).toBe(false);
  expect(canReplayEvents([{ ...fullSnapshot, timestamp: undefined }])).toBe(true);
});

test('getReplayPlayerEvents normalizes events for rrweb-player', () => {
  expect(getReplayPlayerEvents(null)).toEqual([]);
  expect(getReplayPlayerEvents([{ type: 3, timestamp: 1781553116160 }])).toEqual([]);

  expect(getReplayPlayerEvents([fullSnapshot])).toEqual([
    fullSnapshot,
    { ...fullSnapshot, timestamp: fullSnapshot.timestamp + 1 },
  ]);

  expect(
    getReplayPlayerEvents([
      { type: 0, timestamp: '1781553116149' },
      { ...fullSnapshot, timestamp: undefined },
    ]),
  ).toEqual([
    { type: 0, timestamp: 1781553116149 },
    { ...fullSnapshot, timestamp: 1781553116150 },
  ]);
});

test('hasReplayFullSnapshot returns false when only incremental events are present', () => {
  expect(hasReplayFullSnapshot([{ type: 4 }, { type: 3 }, { type: 3 }])).toBe(false);
});

test('hasReplayFullSnapshot handles missing events', () => {
  expect(hasReplayFullSnapshot(null)).toBe(false);
  expect(hasReplayFullSnapshot(undefined)).toBe(false);
});

test('restoreReplayEventFragments restores fragmented events', () => {
  const serialized = JSON.stringify(fullSnapshot);
  const splitAt = Math.floor(serialized.length / 2);

  const events = restoreReplayEventFragments([
    { type: 4, timestamp: 1781553116150 },
    {
      type: REPLAY_EVENT_FRAGMENT_TYPE,
      timestamp: fullSnapshot.timestamp,
      data: {
        id: 'snapshot-1',
        index: 0,
        total: 2,
        value: serialized.slice(0, splitAt),
      },
    },
    {
      type: REPLAY_EVENT_FRAGMENT_TYPE,
      timestamp: fullSnapshot.timestamp,
      data: {
        id: 'snapshot-1',
        index: 1,
        total: 2,
        value: serialized.slice(splitAt),
      },
    },
    { type: 3, timestamp: 1781553116160 },
  ]);

  expect(events).toEqual([
    { type: 4, timestamp: 1781553116150 },
    fullSnapshot,
    { type: 3, timestamp: 1781553116160 },
  ]);
  expect(hasReplayFullSnapshot(events)).toBe(true);
});

test('getReplayEventCount counts a fragment group as one event', () => {
  expect(
    getReplayEventCount([
      { type: 4 },
      {
        type: REPLAY_EVENT_FRAGMENT_TYPE,
        data: { id: 'snapshot-1', index: 0, total: 2, value: '{' },
      },
      {
        type: REPLAY_EVENT_FRAGMENT_TYPE,
        data: { id: 'snapshot-1', index: 1, total: 2, value: '}' },
      },
      { type: 3 },
    ]),
  ).toBe(3);
});

test('getReplayEventMarkers returns empty array when no custom events exist', () => {
  expect(getReplayEventMarkers(null)).toEqual([]);
  expect(getReplayEventMarkers([])).toEqual([]);
  expect(
    getReplayEventMarkers([
      { type: RRWEB_EVENT_TYPE.Meta, timestamp: 1000 },
      fullSnapshot,
      { type: 3, timestamp: 1781553116200 },
    ]),
  ).toEqual([]);
});

test('getReplayEventMarkers extracts umami custom events with relative offsets', () => {
  const markers = getReplayEventMarkers([
    { type: RRWEB_EVENT_TYPE.Meta, timestamp: 1000 },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 4500,
      data: {
        tag: REPLAY_CUSTOM_EVENT_TAG,
        payload: { name: 'generate_lead' },
      },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 2500,
      data: {
        tag: REPLAY_CUSTOM_EVENT_TAG,
        payload: { name: 'form_submit' },
      },
    },
  ]);

  expect(markers).toEqual([
    {
      id: 'form_submit-2500',
      name: 'form_submit',
      label: 'Form submit',
      kind: 'event',
      offsetMs: 1500,
      timestamp: 2500,
    },
    {
      id: 'generate_lead-4500',
      name: 'generate_lead',
      label: 'Generate lead',
      kind: 'conversion',
      offsetMs: 3500,
      timestamp: 4500,
    },
  ]);
});

test('getReplayEventMarkers ignores non-umami tags, malformed payloads, and non-Custom events', () => {
  const markers = getReplayEventMarkers([
    { type: RRWEB_EVENT_TYPE.Meta, timestamp: 1000 },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1500,
      data: { tag: 'other', payload: { name: 'ignored_tag' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1600,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: null },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1700,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: 'not-an-object' },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1800,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: '   ' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: Number.NaN,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'bad_ts' } },
    },
    {
      type: 3,
      timestamp: 1900,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'wrong_type' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 2000,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'valid-event' } },
    },
  ]);

  expect(markers).toHaveLength(1);
  expect(markers[0]).toMatchObject({
    name: 'valid-event',
    label: 'Valid event',
    kind: 'event',
    offsetMs: 1000,
  });
});

test('getReplayEventMarkers classifies kinds and supports explicit kind and label overrides', () => {
  const markers = getReplayEventMarkers([
    { type: RRWEB_EVENT_TYPE.Meta, timestamp: 1000 },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1100,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'checkout_error' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1200,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'form_submit' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1300,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'generate_lead' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1400,
      data: {
        tag: REPLAY_CUSTOM_EVENT_TAG,
        payload: {
          name: 'custom_step',
          kind: 'conversion',
          label: 'Completed Onboarding',
        },
      },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1500,
      data: {
        tag: REPLAY_CUSTOM_EVENT_TAG,
        payload: {
          name: 'payment_error',
          kind: 'event',
          label: '   ',
        },
      },
    },
  ]);

  expect(markers.map(({ name, kind, label }) => ({ name, kind, label }))).toEqual([
    { name: 'checkout_error', kind: 'error', label: 'Checkout error' },
    { name: 'form_submit', kind: 'event', label: 'Form submit' },
    { name: 'generate_lead', kind: 'conversion', label: 'Generate lead' },
    { name: 'custom_step', kind: 'conversion', label: 'Completed Onboarding' },
    { name: 'payment_error', kind: 'event', label: 'Payment error' },
  ]);
});

test('getReplayEventMarkers deduplicates identical name and timestamp pairs', () => {
  const markers = getReplayEventMarkers([
    { type: RRWEB_EVENT_TYPE.Meta, timestamp: 1000 },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 2000,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'signup' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 2000,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'signup' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 2000,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'checkout_error' } },
    },
  ]);

  expect(markers).toHaveLength(2);
  expect(markers.map(marker => marker.name)).toEqual(['checkout_error', 'signup']);
});

test('groupReplayEventMarkers groups nearby markers and prioritizes error > conversion > event', () => {
  expect(groupReplayEventMarkers([], 10000)).toEqual([]);

  const markers = getReplayEventMarkers([
    { type: RRWEB_EVENT_TYPE.Meta, timestamp: 0 },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1000,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'form_submit' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1200,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'generate_lead' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1400,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'validation_error' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 5000,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'page_cta' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 5300,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'purchase' } },
    },
  ]);

  const groups = groupReplayEventMarkers(markers, 10000);

  expect(groups).toHaveLength(2);
  expect(groups[0].primary.name).toBe('validation_error');
  expect(groups[0].offsetMs).toBe(1400);
  expect(groups[0].events).toHaveLength(3);
  expect(groups[1].primary.name).toBe('purchase');
  expect(groups[1].offsetMs).toBe(5300);
  expect(groups[1].events).toHaveLength(2);
});

test('groupReplayEventMarkers converges so no returned groups overlap within thresholdMs', () => {
  const markers = getReplayEventMarkers([
    { type: RRWEB_EVENT_TYPE.Meta, timestamp: 0 },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1000,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'page_cta' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1500,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'checkout_error' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1501,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'form_submit' } },
    },
  ]);

  const groups = groupReplayEventMarkers(markers, 10000);

  expect(groups).toHaveLength(1);
  expect(groups[0].primary.name).toBe('checkout_error');
  expect(groups[0].offsetMs).toBe(1500);
  expect(groups[0].events).toHaveLength(3);
});

test('getReplayEventMarkers uses exact conversion names and does not misclassify ambiguous events', () => {
  const eventNames = ['signup_button', 'unsubscribed', 'form_submit'];
  const conversionNames = [
    'generate_lead',
    'purchase',
    'signup',
    'sign_up',
    'checkout_complete',
    'order_complete',
    'booked',
    'subscribed',
  ];

  const markers = getReplayEventMarkers([
    { type: RRWEB_EVENT_TYPE.Meta, timestamp: 0 },
    ...[...eventNames, ...conversionNames].map((name, index) => ({
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: (index + 1) * 100,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name } },
    })),
  ]);

  const kindByName = Object.fromEntries(markers.map(marker => [marker.name, marker.kind]));

  for (const name of eventNames) {
    expect(kindByName[name]).toBe('event');
  }

  for (const name of conversionNames) {
    expect(kindByName[name]).toBe('conversion');
  }
});

test('findActiveReplayMarkerId finds closest marker within tolerance using binary search', () => {
  expect(findActiveReplayMarkerId([], 1000)).toBe(null);

  const markers = getReplayEventMarkers([
    { type: RRWEB_EVENT_TYPE.Meta, timestamp: 0 },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1000,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'first' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 1400,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'second' } },
    },
    {
      type: RRWEB_EVENT_TYPE.Custom,
      timestamp: 5000,
      data: { tag: REPLAY_CUSTOM_EVENT_TAG, payload: { name: 'third' } },
    },
  ]);

  expect(findActiveReplayMarkerId(markers, 1400)).toBe('second-1400');
  expect(findActiveReplayMarkerId(markers, 1300)).toBe('second-1400');
  expect(findActiveReplayMarkerId(markers, 1200)).toBe('first-1000');
  expect(findActiveReplayMarkerId(markers, 3000)).toBe(null);
  expect(findActiveReplayMarkerId(markers, 4600, 300)).toBe(null);
  expect(findActiveReplayMarkerId(markers, 4700, 300)).toBe('third-5000');
});
