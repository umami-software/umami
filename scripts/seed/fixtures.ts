/* eslint-disable no-console */

import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { funnelParametersSchema, goalParametersSchema } from '../../src/lib/analytics-schema.js';
import { hashPassword } from '../../src/lib/password.js';
import { segmentParamSchema } from '../../src/lib/schema.js';
import { getSessionCountForDay } from './distributions/temporal.js';
import { EVENT_TYPE, type EventData, generateEventsForSession } from './generators/events.js';
import { createSessions } from './generators/sessions.js';
import { subDays, uuid } from './utils.js';

// Fixed names and slugs, so --clear finds exactly what this file created.
// Traffic per link and pixel: a daily base that follows the weekday pattern, plus bursts
// that start the given number of days before the end date and halve each day after. The
// newsletter goes out every two weeks and the launch matches the annotations below.
interface Burst {
  daysAgo: number;
  visits: number;
}
const LINKS: { name: string; slug: string; url: string; perDay: number; bursts: Burst[] }[] = [
  {
    name: 'Newsletter',
    slug: 'demo-newsletter',
    url: 'https://example.com/newsletter',
    perDay: 6,
    bursts: [
      { daysAgo: 51, visits: 90 },
      { daysAgo: 37, visits: 110 },
      { daysAgo: 23, visits: 100 },
      { daysAgo: 9, visits: 140 },
    ],
  },
  {
    name: 'Twitter bio',
    slug: 'demo-twitter',
    url: 'https://example.com/?ref=twitter',
    perDay: 6,
    bursts: [{ daysAgo: 30, visits: 25 }],
  },
  {
    name: 'Product Hunt',
    slug: 'demo-product-hunt',
    url: 'https://example.com/launch',
    perDay: 2,
    bursts: [{ daysAgo: 9, visits: 160 }],
  },
];
const PIXELS: { name: string; slug: string; perDay: number; bursts: Burst[] }[] = [
  {
    name: 'Welcome email',
    slug: 'demo-welcome-email',
    perDay: 15,
    bursts: [{ daysAgo: 9, visits: 40 }],
  },
  {
    name: 'Partner blog',
    slug: 'demo-partner-blog',
    perDay: 3,
    bursts: [{ daysAgo: 33, visits: 60 }],
  },
];
const BOARD_NAMES = ['Demo SaaS overview', 'Newsletter link'];
const SHARE_SLUGS = ['demo-saas-share', 'demo-board-share'];
const TEAM_NAME = 'Marketing';
const MEMBER_USERNAME = 'jane';

// Pages a website share exposes; mirrors SHARE_NAV_ITEMS in the website settings.
const SHARE_PAGES = [
  'overview',
  'events',
  'sessions',
  'compare',
  'breakdown',
  'goals',
  'funnels',
  'journeys',
  'retention',
  'utm',
  'revenue',
  'attribution',
  'realtime',
  'performance',
];

export interface FixtureContext {
  adminUserId: string;
  saasWebsiteId: string;
  days: Date[];
  endDate: Date;
}

export async function clearFixtures(prisma: PrismaClient): Promise<void> {
  const links = await prisma.link.findMany({
    where: { slug: { in: LINKS.map(l => l.slug) } },
    select: { id: true },
  });
  const pixels = await prisma.pixel.findMany({
    where: { slug: { in: PIXELS.map(p => p.slug) } },
    select: { id: true },
  });
  // Link and pixel traffic is stored with the link or pixel id as its website id.
  const sourceIds = [...links, ...pixels].map(s => s.id);

  await prisma.websiteEvent.deleteMany({ where: { websiteId: { in: sourceIds } } });
  await prisma.session.deleteMany({ where: { websiteId: { in: sourceIds } } });
  await prisma.share.deleteMany({ where: { slug: { in: SHARE_SLUGS } } });
  await prisma.board.deleteMany({ where: { name: { in: BOARD_NAMES } } });
  await prisma.link.deleteMany({ where: { id: { in: links.map(l => l.id) } } });
  await prisma.pixel.deleteMany({ where: { id: { in: pixels.map(p => p.id) } } });
  await prisma.teamUser.deleteMany({ where: { team: { name: TEAM_NAME } } });
  await prisma.team.deleteMany({ where: { name: TEAM_NAME } });
  await prisma.user.deleteMany({ where: { username: MEMBER_USERNAME } });
}

export async function createFixtures(prisma: PrismaClient, ctx: FixtureContext): Promise<void> {
  console.log('\nCreating fixtures...');
  const { adminUserId, saasWebsiteId, days, endDate } = ctx;
  const daysAgo = (n: number) => subDays(endDate, n);

  // Funnels and goals: the only report types the app saves. Parsed with the app's schemas so
  // a change to their parameters fails here instead of seeding reports that don't load.
  const signupFunnelId = uuid();
  const signupGoalId = uuid();
  const reports = [
    {
      id: signupFunnelId,
      type: 'funnel',
      name: 'Signup funnel',
      description: 'Homepage to completed signup',
      parameters: funnelParametersSchema.parse({
        window: 60,
        steps: [
          { type: 'path', value: '/' },
          { type: 'path', value: '/pricing' },
          { type: 'path', value: '/signup' },
          { type: 'event', value: 'signup_completed' },
        ],
      }),
    },
    {
      id: uuid(),
      type: 'funnel',
      name: 'Feature to purchase',
      description: 'Feature page visitors who buy',
      parameters: funnelParametersSchema.parse({
        window: 60,
        steps: [
          { type: 'path', value: '/features' },
          { type: 'path', value: '/pricing' },
          { type: 'event', value: 'purchase' },
        ],
      }),
    },
    {
      id: signupGoalId,
      type: 'goal',
      name: 'Signups',
      description: '',
      parameters: goalParametersSchema.parse({ type: 'event', value: 'signup_completed' }),
    },
    {
      id: uuid(),
      type: 'goal',
      name: 'Pricing page views',
      description: '',
      parameters: goalParametersSchema.parse({ type: 'path', value: '/pricing' }),
    },
  ];
  await prisma.report.createMany({
    data: reports.map((report, i) => ({
      ...report,
      userId: adminUserId,
      websiteId: saasWebsiteId,
      createdAt: daysAgo(25 - i),
    })),
  });

  const segments = [
    {
      type: 'segment',
      name: 'Mobile visitors',
      parameters: { filters: [{ name: 'device', operator: 'eq', value: 'mobile' }] },
    },
    {
      type: 'segment',
      name: 'US visitors',
      parameters: { filters: [{ name: 'country', operator: 'eq', value: 'US' }] },
    },
    {
      type: 'cohort',
      name: 'Signed up',
      parameters: {
        filters: [],
        dateRange: '30day',
        action: { type: 'event', value: 'signup_completed' },
      },
    },
    {
      type: 'cohort',
      name: 'Viewed pricing',
      parameters: { filters: [], dateRange: '30day', action: { type: 'path', value: '/pricing' } },
    },
  ];
  await prisma.segment.createMany({
    data: segments.map((segment, i) => ({
      id: uuid(),
      websiteId: saasWebsiteId,
      type: segment.type,
      name: segment.name,
      parameters: segmentParamSchema.parse(segment.parameters),
      createdAt: daysAgo(20 - i),
    })),
  });

  // A note in each of the last three months, for the monthly chart, and two notes on one day,
  // so the chart shows a grouped marker. Those two are an hour apart because annotations sort
  // by date alone, and a tie comes back in either order.
  await prisma.annotation.createMany({
    data: [
      { note: 'Started search ads', date: daysAgo(75) },
      { note: 'Redesigned homepage', date: daysAgo(45) },
      { note: 'Launched new pricing page', date: daysAgo(20) },
      { note: 'Newsletter sent', date: daysAgo(9) },
      { note: 'Product Hunt launch', date: new Date(daysAgo(9).getTime() - 60 * 60 * 1000) },
      { note: 'Released v2.14', date: daysAgo(3) },
    ].map(annotation => ({
      id: uuid(),
      websiteId: saasWebsiteId,
      userId: adminUserId,
      allDay: true,
      ...annotation,
    })),
  });

  const linkIds: string[] = [];
  for (const [i, link] of LINKS.entries()) {
    const id = uuid();
    linkIds.push(id);
    await prisma.link.create({
      data: {
        id,
        name: link.name,
        url: link.url,
        slug: link.slug,
        userId: adminUserId,
        createdAt: daysAgo(28 - i),
      },
    });
    await createSourceTraffic(prisma, id, EVENT_TYPE.linkEvent, link, days, endDate);
  }

  for (const [i, pixel] of PIXELS.entries()) {
    const id = uuid();
    await prisma.pixel.create({
      data: {
        id,
        name: pixel.name,
        slug: pixel.slug,
        userId: adminUserId,
        createdAt: daysAgo(27 - i),
      },
    });
    await createSourceTraffic(prisma, id, EVENT_TYPE.pixelEvent, pixel, days, endDate);
  }

  const row = (...components: object[]) => ({
    id: uuid(),
    columns: components.map(component => ({ id: uuid(), component })),
  });
  const overviewBoardId = uuid();
  await prisma.board.createMany({
    data: [
      {
        id: overviewBoardId,
        type: 'website',
        name: BOARD_NAMES[0],
        description: 'Traffic, signups and conversion at a glance',
        userId: adminUserId,
        parameters: {
          websiteId: saasWebsiteId,
          rows: [
            row({ type: 'WebsiteMetricsBar' }),
            row({ type: 'WebsiteChart' }),
            row(
              { type: 'Funnel', props: { reportId: signupFunnelId } },
              { type: 'Goal', props: { reportId: signupGoalId } },
            ),
          ],
        },
        createdAt: daysAgo(15),
      },
      {
        id: uuid(),
        type: 'link',
        name: BOARD_NAMES[1],
        description: 'Clicks on the newsletter link',
        userId: adminUserId,
        parameters: { linkId: linkIds[0], rows: [row({ type: 'WebsiteMetricsBar' })] },
        createdAt: daysAgo(14),
      },
    ],
  });

  await prisma.share.createMany({
    data: [
      {
        id: uuid(),
        entityId: saasWebsiteId,
        shareType: 1, // website
        name: 'Public dashboard',
        slug: SHARE_SLUGS[0],
        parameters: {
          ...Object.fromEntries(SHARE_PAGES.map(page => [page, true])),
          allowFilter: true,
        },
        createdAt: daysAgo(12),
      },
      {
        id: uuid(),
        entityId: overviewBoardId,
        shareType: 4, // board
        name: 'Investor update',
        slug: SHARE_SLUGS[1],
        parameters: { allowFilter: true },
        createdAt: daysAgo(10),
      },
    ],
  });

  // The app forces a password change while admin keeps the exact hash from the first migration.
  // Re-hashing the same password keeps the documented admin/umami login without that prompt.
  await prisma.user.update({
    where: { id: adminUserId },
    data: { password: await hashPassword('umami') },
  });
  console.log('  Re-hashed the admin password (still "umami") to skip the change-password prompt');

  const memberId = uuid();
  await prisma.user.create({
    data: {
      id: memberId,
      username: MEMBER_USERNAME,
      password: await hashPassword('umami'),
      role: 'user',
      createdAt: daysAgo(29),
    },
  });

  const teamId = uuid();
  await prisma.team.create({
    data: { id: teamId, name: TEAM_NAME, accessCode: 'demo-marketing', createdAt: daysAgo(29) },
  });
  await prisma.teamUser.createMany({
    data: [
      { id: uuid(), teamId, userId: adminUserId, role: 'team-owner', createdAt: daysAgo(29) },
      { id: uuid(), teamId, userId: memberId, role: 'team-member', createdAt: daysAgo(28) },
    ],
  });

  console.log(
    `  ${reports.length} reports, ${segments.length} segments and cohorts, 6 annotations, ` +
      `${LINKS.length} links, ${PIXELS.length} pixels, 2 boards, 2 shares, 1 team, 1 user`,
  );
}

// Link clicks and pixel views: one event per visit, keyed by the link or pixel id.
async function createSourceTraffic(
  prisma: PrismaClient,
  sourceId: string,
  eventType: number,
  { perDay, bursts }: { perDay: number; bursts: Burst[] },
  days: Date[],
  endDate: Date,
): Promise<void> {
  const siteConfig = {
    hostname: '',
    pages: [{ path: '/', title: '', weight: 1, avgTimeOnPage: 5 }],
    journeys: [],
    customEvents: [],
  };
  const DAY = 24 * 60 * 60 * 1000;
  const countForDay = (day: Date) => {
    const extra = bursts.reduce((sum, burst) => {
      // Days run from midnight and the end date is the last moment of its day, so round up.
      const age = Math.ceil((day.getTime() - subDays(endDate, burst.daysAgo).getTime()) / DAY);
      return age >= 0 ? sum + burst.visits * 0.5 ** age : sum;
    }, 0);
    return getSessionCountForDay(perDay, day) + Math.round(extra);
  };
  const sessions = days.flatMap(day => createSessions(sourceId, day, countForDay(day)));
  const events: EventData[] = sessions.flatMap(session =>
    generateEventsForSession(session, siteConfig, ['/']).events.map(event => ({
      ...event,
      eventType,
      pageTitle: null,
    })),
  );

  await prisma.session.createMany({ data: sessions });
  await prisma.websiteEvent.createMany({ data: events });
}
