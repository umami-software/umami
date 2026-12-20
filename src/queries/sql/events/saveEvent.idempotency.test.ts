import { beforeEach, describe, expect, test, vi } from 'vitest';
import { saveEvent } from './saveEvent';

const mocks = vi.hoisted(() => ({
  db: 'prisma' as 'prisma' | 'clickhouse',
  create: vi.fn(),
  createMany: vi.fn(),
  eventData: vi.fn(),
  revenue: vi.fn(),
  transaction: vi.fn(),
  insert: vi.fn(),
  rawQuery: vi.fn(),
  kafka: { enabled: false, sendMessage: vi.fn() },
}));

const tx = vi.hoisted(() => ({ name: 'tx' }) as Record<string, any>);

vi.mock('@/lib/clickhouse', () => ({
  default: {
    getUTCString: (date: Date) => date.toISOString().slice(0, 19).replace('T', ' '),
    insert: mocks.insert,
    rawQuery: mocks.rawQuery,
  },
}));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: (queries: Record<string, () => Promise<void>>) => queries[mocks.db](),
}));

vi.mock('@/lib/kafka', () => ({ default: mocks.kafka }));

vi.mock('@/lib/prisma', () => ({
  default: {
    client: { websiteEvent: { create: mocks.create, createMany: mocks.createMany } },
    transaction: mocks.transaction,
  },
}));

vi.mock('./saveEventData', () => ({ saveEventData: mocks.eventData }));
vi.mock('./saveRevenue', () => ({ saveRevenue: mocks.revenue }));

const WEBSITE_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_WEBSITE_ID = '22222222-2222-4222-8222-222222222222';

const save = (idempotencyKey?: string, websiteId = WEBSITE_ID) =>
  saveEvent({
    websiteId,
    sessionId: 'session-1',
    visitId: 'visit-1',
    eventType: 2,
    eventName: 'purchase',
    urlPath: '/',
    eventData: { revenue: 20, currency: 'USD' },
    createdAt: new Date('2026-12-20T12:00:00Z'),
    idempotencyKey,
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('APP_SECRET', 'save-event-test-secret');
  mocks.kafka.enabled = false;
  tx.websiteEvent = { createMany: mocks.createMany };
  mocks.transaction.mockImplementation(callback => callback(tx));
  mocks.createMany.mockResolvedValue({ count: 1 });
  mocks.rawQuery.mockResolvedValue([]);
});

describe('Postgres', () => {
  beforeEach(() => {
    mocks.db = 'prisma';
  });

  const savedIds = () => mocks.createMany.mock.calls.map(([{ data }]) => data[0].id);

  test('saves an event without a key as before', async () => {
    await save();

    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.createMany).not.toHaveBeenCalled();
  });

  test('saves the event, its data and its revenue in one transaction', async () => {
    await save('order-1');

    expect(mocks.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
    const [eventId] = savedIds();
    expect(mocks.eventData).toHaveBeenCalledWith(expect.objectContaining({ eventId }), tx);
    expect(mocks.revenue).toHaveBeenCalledWith(expect.objectContaining({ eventId }), tx);
  });

  test('saves nothing for an event that is already saved', async () => {
    mocks.createMany.mockResolvedValue({ count: 0 });

    await save('order-1');

    expect(mocks.eventData).not.toHaveBeenCalled();
    expect(mocks.revenue).not.toHaveBeenCalled();
  });

  test('gives an event the same ID only for the same website and key', async () => {
    await save('order-1');
    await save('order-1');
    await save('order-2');
    await save('order-1', OTHER_WEBSITE_ID);

    const [first, retry, otherKey, otherWebsite] = savedIds();
    expect(retry).toBe(first);
    expect(new Set([first, otherKey, otherWebsite]).size).toBe(3);
  });
});

describe('ClickHouse', () => {
  beforeEach(() => {
    mocks.db = 'clickhouse';
  });

  const alreadySaved = (...tables: string[]) =>
    mocks.rawQuery.mockImplementation(async (query: string) =>
      tables.some(table => query.includes(`from ${table}\n`)) ? [{ event_id: 'saved' }] : [],
    );

  test('does not look for a saved event without a key', async () => {
    await save();

    expect(mocks.rawQuery).not.toHaveBeenCalled();
    expect(mocks.insert).toHaveBeenCalledOnce();
    expect(mocks.eventData).toHaveBeenCalledOnce();
    expect(mocks.revenue).toHaveBeenCalledOnce();
  });

  test('looks for the event within a day of its time', async () => {
    await save('order-1');

    expect(mocks.rawQuery).toHaveBeenCalledTimes(3);
    expect(mocks.rawQuery).toHaveBeenCalledWith(expect.stringContaining('from website_event\n'), {
      websiteId: WEBSITE_ID,
      eventId: mocks.insert.mock.calls[0][1][0].event_id,
      startDate: '2026-12-19 12:00:00',
      endDate: '2026-12-21 12:00:00',
    });
  });

  test('saves nothing for an event that is already saved', async () => {
    alreadySaved('website_event', 'event_data', 'website_revenue');

    await save('order-1');

    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.eventData).not.toHaveBeenCalled();
    expect(mocks.revenue).not.toHaveBeenCalled();
  });

  test('completes an event that was only partly saved', async () => {
    alreadySaved('website_event');

    await save('order-1');

    expect(mocks.insert).not.toHaveBeenCalled();
    expect(mocks.eventData).toHaveBeenCalledOnce();
    expect(mocks.revenue).toHaveBeenCalledOnce();
  });

  test('does not send a saved event to Kafka again', async () => {
    mocks.kafka.enabled = true;

    await save('order-1');
    alreadySaved('website_event', 'event_data', 'website_revenue');
    await save('order-1');

    expect(mocks.kafka.sendMessage).toHaveBeenCalledOnce();
  });
});
