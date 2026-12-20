import { addHours, subHours } from 'date-fns';
import type { Prisma } from '@/generated/prisma/client';
import clickhouse from '@/lib/clickhouse';
import { FIELD_LENGTH } from '@/lib/constants';
import { uuid } from '@/lib/crypto';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import { truncateString } from '@/lib/format';
import kafka from '@/lib/kafka';
import prisma from '@/lib/prisma';
import { saveEventData } from './saveEventData';
import { saveRevenue } from './saveRevenue';

const IDEMPOTENCY_HOURS = 24;

export interface SaveEventArgs {
  websiteId: string;
  sessionId: string;
  visitId: string;
  eventType: number;
  createdAt?: Date;
  idempotencyKey?: string;

  // Page
  pageTitle?: string;
  hostname?: string;
  urlPath: string;
  urlQuery?: string;
  referrerPath?: string;
  referrerQuery?: string;
  referrerDomain?: string;

  // Session
  distinctId?: string;
  browser?: string;
  os?: string;
  device?: string;
  screen?: string;
  language?: string;
  country?: string;
  region?: string;
  city?: string;

  // Events
  eventName?: string;
  eventData?: any;
  tag?: string;

  // UTM
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;

  // Click IDs
  gclid?: string;
  fbclid?: string;
  msclkid?: string;
  ttclid?: string;
  lifatid?: string;
  twclid?: string;

  // Performance
  lcp?: number;
  inp?: number;
  cls?: number;
  fcp?: number;
  ttfb?: number;
}

// A retry gets the ID of the event it repeats, so a saved event can be recognized.
function getEventId(websiteId: string, idempotencyKey?: string) {
  return idempotencyKey ? uuid(websiteId, idempotencyKey) : uuid();
}

export async function saveEvent(args: SaveEventArgs) {
  return runQuery({
    [PRISMA]: () => relationalQuery(args),
    [CLICKHOUSE]: () => clickhouseQuery(args),
  });
}

async function relationalQuery(args: SaveEventArgs) {
  if (!args.idempotencyKey) {
    return saveRelationalEvent(args);
  }

  // All or nothing, so a retry never finds an event whose data is missing.
  return prisma.transaction((tx: Prisma.TransactionClient) => saveRelationalEvent(args, tx));
}

async function saveRelationalEvent(
  {
    websiteId,
    sessionId,
    visitId,
    eventType,
    createdAt,
    idempotencyKey,
    pageTitle,
    hostname,
    urlPath,
    urlQuery,
    referrerPath,
    referrerQuery,
    referrerDomain,
    eventName,
    eventData,
    tag,
    utmSource,
    utmMedium,
    utmCampaign,
    utmContent,
    utmTerm,
    gclid,
    fbclid,
    msclkid,
    ttclid,
    lifatid,
    twclid,
    lcp,
    inp,
    cls,
    fcp,
    ttfb,
  }: SaveEventArgs,
  client = prisma.client as Prisma.TransactionClient,
) {
  const websiteEventId = getEventId(websiteId, idempotencyKey);

  const row = {
    id: websiteEventId,
    websiteId,
    sessionId,
    visitId,
    urlPath: truncateString(urlPath, FIELD_LENGTH.url),
    urlQuery: truncateString(urlQuery, FIELD_LENGTH.url),
    utmSource: truncateString(utmSource, FIELD_LENGTH.fieldValue),
    utmMedium: truncateString(utmMedium, FIELD_LENGTH.fieldValue),
    utmCampaign: truncateString(utmCampaign, FIELD_LENGTH.fieldValue),
    utmContent: truncateString(utmContent, FIELD_LENGTH.fieldValue),
    utmTerm: truncateString(utmTerm, FIELD_LENGTH.fieldValue),
    referrerPath: truncateString(referrerPath, FIELD_LENGTH.url),
    referrerQuery: truncateString(referrerQuery, FIELD_LENGTH.url),
    referrerDomain: truncateString(referrerDomain, FIELD_LENGTH.url),
    pageTitle: truncateString(pageTitle, FIELD_LENGTH.pageTitle),
    gclid: truncateString(gclid, FIELD_LENGTH.fieldValue),
    fbclid: truncateString(fbclid, FIELD_LENGTH.fieldValue),
    msclkid: truncateString(msclkid, FIELD_LENGTH.fieldValue),
    ttclid: truncateString(ttclid, FIELD_LENGTH.fieldValue),
    lifatid: truncateString(lifatid, FIELD_LENGTH.fieldValue),
    twclid: truncateString(twclid, FIELD_LENGTH.fieldValue),
    eventType,
    eventName: truncateString(eventName, FIELD_LENGTH.eventName) ?? null,
    tag: truncateString(tag, FIELD_LENGTH.tag),
    hostname: truncateString(hostname, FIELD_LENGTH.hostname),
    lcp,
    inp,
    cls,
    fcp,
    ttfb,
    createdAt,
  };

  if (idempotencyKey) {
    const { count } = await client.websiteEvent.createMany({ data: [row], skipDuplicates: true });

    if (!count) {
      return;
    }
  } else {
    await client.websiteEvent.create({ data: row });
  }

  if (eventData) {
    await saveEventData(
      {
        websiteId,
        sessionId,
        eventId: websiteEventId,
        urlPath: truncateString(urlPath, FIELD_LENGTH.url),
        eventName: truncateString(eventName, FIELD_LENGTH.eventName),
        eventData,
        createdAt,
      },
      client,
    );

    const { revenue: revenueValue, currency: currencyValue } = eventData;
    const revenue = Number(revenueValue);
    const currency = typeof currencyValue === 'string' ? currencyValue.trim() : '';

    if (
      (typeof revenueValue === 'number' || typeof revenueValue === 'string') &&
      Number.isFinite(revenue) &&
      revenue > 0 &&
      currency
    ) {
      await saveRevenue(
        {
          websiteId,
          sessionId,
          eventId: websiteEventId,
          eventName: truncateString(eventName, FIELD_LENGTH.eventName),
          currency,
          revenue,
          createdAt,
        },
        client,
      );
    }
  }
}

async function getSavedRows<T>(
  table: string,
  columns: string,
  websiteId: string,
  eventId: string,
  createdAt: Date,
) {
  const { rawQuery, getUTCString } = clickhouse;

  // The date range keeps the lookup off older partitions.
  return rawQuery<T[]>(
    `select ${columns}
    from ${table}
    where website_id = {websiteId:UUID}
      and event_id = {eventId:UUID}
      and created_at between {startDate:DateTime('UTC')} and {endDate:DateTime('UTC')}`,
    {
      websiteId,
      eventId,
      startDate: getUTCString(subHours(createdAt, IDEMPOTENCY_HOURS)),
      endDate: getUTCString(addHours(createdAt, IDEMPOTENCY_HOURS)),
    },
  );
}

async function clickhouseQuery({
  websiteId,
  sessionId,
  visitId,
  eventType,
  createdAt,
  idempotencyKey,
  pageTitle,
  hostname,
  urlPath,
  urlQuery,
  referrerPath,
  referrerQuery,
  referrerDomain,
  distinctId,
  browser,
  os,
  device,
  screen,
  language,
  country,
  region,
  city,
  eventName,
  eventData,
  tag,
  utmSource,
  utmMedium,
  utmCampaign,
  utmContent,
  utmTerm,
  gclid,
  fbclid,
  msclkid,
  ttclid,
  lifatid,
  twclid,
  lcp,
  inp,
  cls,
  fcp,
  ttfb,
}: SaveEventArgs) {
  const { insert, getUTCString } = clickhouse;
  const { sendMessage } = kafka;
  const eventId = getEventId(websiteId, idempotencyKey);

  // ClickHouse has no unique keys or transactions. Each table is checked on its
  // own, so a retry also completes an event that was only partly saved.
  const getSaved = async <T>(table: string, columns: string) =>
    idempotencyKey ? getSavedRows<T>(table, columns, websiteId, eventId, createdAt) : [];

  const message = {
    website_id: websiteId,
    session_id: sessionId,
    visit_id: visitId,
    event_id: eventId,
    region: truncateString(
      country && region ? (region.includes('-') ? region : `${country}-${region}`) : null,
      FIELD_LENGTH.region,
    ),
    city: truncateString(city, FIELD_LENGTH.city),
    url_path: truncateString(urlPath, FIELD_LENGTH.url),
    url_query: truncateString(urlQuery, FIELD_LENGTH.url),
    utm_source: truncateString(utmSource, FIELD_LENGTH.fieldValue),
    utm_medium: truncateString(utmMedium, FIELD_LENGTH.fieldValue),
    utm_campaign: truncateString(utmCampaign, FIELD_LENGTH.fieldValue),
    utm_content: truncateString(utmContent, FIELD_LENGTH.fieldValue),
    utm_term: truncateString(utmTerm, FIELD_LENGTH.fieldValue),
    referrer_path: truncateString(referrerPath, FIELD_LENGTH.url),
    referrer_query: truncateString(referrerQuery, FIELD_LENGTH.url),
    referrer_domain: truncateString(referrerDomain, FIELD_LENGTH.url),
    page_title: truncateString(pageTitle, FIELD_LENGTH.pageTitle),
    gclid: truncateString(gclid, FIELD_LENGTH.fieldValue),
    fbclid: truncateString(fbclid, FIELD_LENGTH.fieldValue),
    msclkid: truncateString(msclkid, FIELD_LENGTH.fieldValue),
    ttclid: truncateString(ttclid, FIELD_LENGTH.fieldValue),
    li_fat_id: truncateString(lifatid, FIELD_LENGTH.fieldValue),
    twclid: truncateString(twclid, FIELD_LENGTH.fieldValue),
    event_type: eventType,
    event_name: truncateString(eventName, FIELD_LENGTH.eventName) ?? null,
    tag: truncateString(tag, FIELD_LENGTH.tag),
    distinct_id: truncateString(distinctId, FIELD_LENGTH.distinctId),
    created_at: getUTCString(createdAt),
    browser: truncateString(browser, FIELD_LENGTH.browser),
    os: truncateString(os, FIELD_LENGTH.os),
    device: truncateString(device, FIELD_LENGTH.device),
    screen: truncateString(screen, FIELD_LENGTH.screen),
    language: truncateString(language, FIELD_LENGTH.language),
    hostname: truncateString(hostname, FIELD_LENGTH.hostname),
    country: truncateString(country, FIELD_LENGTH.country),
    lcp: lcp,
    inp: inp,
    cls: cls,
    fcp: fcp,
    ttfb: ttfb,
  };

  const [savedEvent] = await getSaved<{ session_id: string; created_at: string }>(
    'website_event',
    'session_id, created_at',
  );

  if (!savedEvent) {
    if (kafka.enabled) {
      await sendMessage('event', message);
    } else {
      await insert('website_event', [message]);
    }
  }

  if (eventData) {
    // What a retry adds must match the event that was saved, not the retry.
    const eventSessionId = savedEvent?.session_id ?? sessionId;
    const eventCreatedAt = savedEvent ? new Date(savedEvent.created_at) : createdAt;
    const savedData = await getSaved<{ data_key: string }>('event_data', 'data_key');

    await saveEventData({
      websiteId,
      sessionId: eventSessionId,
      eventId,
      urlPath: truncateString(urlPath, FIELD_LENGTH.url),
      eventName: truncateString(eventName, FIELD_LENGTH.eventName),
      eventData,
      createdAt: eventCreatedAt,
      savedKeys: savedData.map(({ data_key }) => data_key),
    });

    const { revenue: revenueValue, currency: currencyValue } = eventData;
    const revenue = Number(revenueValue);
    const currency = typeof currencyValue === 'string' ? currencyValue.trim() : '';

    if (
      (typeof revenueValue === 'number' || typeof revenueValue === 'string') &&
      Number.isFinite(revenue) &&
      revenue > 0 &&
      currency &&
      !(await getSaved('website_revenue', 'event_id')).length
    ) {
      await saveRevenue({
        websiteId,
        sessionId: eventSessionId,
        eventId,
        eventName: truncateString(eventName, FIELD_LENGTH.eventName),
        currency,
        revenue,
        createdAt: eventCreatedAt,
      });
    }
  }
}
