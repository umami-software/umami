/* eslint-disable no-console */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { type Prisma, PrismaClient } from '../../src/generated/prisma/client.js';
import { getSessionCountForDay } from './distributions/temporal.js';
import { clearFixtures, createFixtures } from './fixtures.js';
import {
  type ErrorConfig,
  type ErrorEventData,
  type ErrorIssueData,
  generateErrorsForSession,
} from './generators/errors.js';
import {
  type EventData,
  type EventDataEntry,
  generateEventsForSession,
} from './generators/events.js';
import {
  identifySession,
  type SessionDataEntry,
  type SessionLinkEntry,
} from './generators/identity.js';
import { generatePerformanceEvents } from './generators/performance.js';
import {
  generateRevenueForEvents,
  type RevenueConfig,
  type RevenueData,
} from './generators/revenue.js';
import { createSessions, type SessionData } from './generators/sessions.js';
import {
  BLOG_SESSIONS_PER_DAY,
  BLOG_WEBSITE_DOMAIN,
  BLOG_WEBSITE_NAME,
  getBlogJourney,
  getBlogSiteConfig,
} from './sites/blog.js';
import {
  getSaasJourney,
  getSaasSiteConfig,
  SAAS_SESSIONS_PER_DAY,
  SAAS_WEBSITE_DOMAIN,
  SAAS_WEBSITE_NAME,
  saasErrorConfigs,
  saasIdentifyEvents,
  saasRevenueConfigs,
} from './sites/saas.js';
import {
  addHours,
  formatNumber,
  generateDatesBetween,
  progressBar,
  random,
  randomInt,
  setSeed,
  subDays,
  uuid,
} from './utils.js';

const BATCH_SIZE = 1000;

// Share of sessions whose visitor comes back on a later day, which retention reports count.
const RETURN_RATE = 0.15;

// Daily traffic growth, so each period beats the one before it and comparisons show gains.
// The last day gets the full sessionsPerDay; earlier days get less.
const DAILY_GROWTH = 1.005;

type SessionCreateInput = Prisma.SessionCreateManyInput;
type WebsiteEventCreateInput = Prisma.WebsiteEventCreateManyInput;
type EventDataCreateInput = Prisma.EventDataCreateManyInput;
type RevenueCreateInput = Prisma.RevenueCreateManyInput;
type ErrorIssueCreateInput = Prisma.ErrorIssueCreateManyInput;
type ErrorEventCreateInput = Prisma.ErrorEventCreateManyInput;
type SessionDataCreateInput = Prisma.SessionDataCreateManyInput;

export interface SeedConfig {
  days: number;
  clear: boolean;
  verbose: boolean;
  seed?: number;
  endDate?: Date;
  fixtures?: boolean;
}

export interface SeedResult {
  websites: number;
  sessions: number;
  events: number;
  eventData: number;
  revenue: number;
  segments: number;
  shares: number;
  errors: number;
}

async function batchInsertSessions(
  prisma: PrismaClient,
  data: SessionCreateInput[],
  verbose: boolean,
): Promise<void> {
  for (let i = 0; i < data.length; i += BATCH_SIZE) {
    const batch = data.slice(i, i + BATCH_SIZE);
    await prisma.session.createMany({ data: batch, skipDuplicates: true });
    if (verbose) {
      console.log(
        `  Inserted ${Math.min(i + BATCH_SIZE, data.length)}/${data.length} session records`,
      );
    }
  }
}

async function batchInsertEvents(
  prisma: PrismaClient,
  data: WebsiteEventCreateInput[],
  verbose: boolean,
): Promise<void> {
  for (let i = 0; i < data.length; i += BATCH_SIZE) {
    const batch = data.slice(i, i + BATCH_SIZE);
    await prisma.websiteEvent.createMany({ data: batch, skipDuplicates: true });
    if (verbose) {
      console.log(
        `  Inserted ${Math.min(i + BATCH_SIZE, data.length)}/${data.length} event records`,
      );
    }
  }
}

async function batchInsertEventData(
  prisma: PrismaClient,
  data: EventDataCreateInput[],
  verbose: boolean,
): Promise<void> {
  for (let i = 0; i < data.length; i += BATCH_SIZE) {
    const batch = data.slice(i, i + BATCH_SIZE);
    await prisma.eventData.createMany({ data: batch, skipDuplicates: true });
    if (verbose) {
      console.log(
        `  Inserted ${Math.min(i + BATCH_SIZE, data.length)}/${data.length} eventData records`,
      );
    }
  }
}

async function batchInsertRevenue(
  prisma: PrismaClient,
  data: RevenueCreateInput[],
  verbose: boolean,
): Promise<void> {
  for (let i = 0; i < data.length; i += BATCH_SIZE) {
    const batch = data.slice(i, i + BATCH_SIZE);
    await prisma.revenue.createMany({ data: batch, skipDuplicates: true });
    if (verbose) {
      console.log(
        `  Inserted ${Math.min(i + BATCH_SIZE, data.length)}/${data.length} revenue records`,
      );
    }
  }
}

async function findAdminUser(prisma: PrismaClient): Promise<string> {
  const adminUser = await prisma.user.findFirst({
    where: { role: 'admin' },
    select: { id: true },
  });

  if (!adminUser) {
    throw new Error(
      'No admin user found in the database.\n' +
        'Please ensure you have run the initial setup and created an admin user.\n' +
        'The default admin user is created during first build (username: admin, password: umami).',
    );
  }

  return adminUser.id;
}

async function createWebsite(
  prisma: PrismaClient,
  name: string,
  domain: string,
  adminUserId: string,
  createdAt: Date,
): Promise<string> {
  const websiteId = uuid();

  await prisma.website.create({
    data: {
      id: websiteId,
      name,
      domain,
      userId: adminUserId,
      createdBy: adminUserId,
      createdAt,
    },
  });

  return websiteId;
}

async function clearDemoData(prisma: PrismaClient): Promise<void> {
  console.log('Clearing existing demo data...');

  await clearFixtures(prisma);

  const demoWebsites = await prisma.website.findMany({
    where: {
      OR: [{ name: BLOG_WEBSITE_NAME }, { name: SAAS_WEBSITE_NAME }],
    },
    select: { id: true },
  });

  const websiteIds = demoWebsites.map(w => w.id);

  if (websiteIds.length === 0) {
    console.log('  No existing demo websites found');
    return;
  }

  console.log(`  Found ${websiteIds.length} demo website(s)`);

  // Delete in correct order due to foreign key constraints
  await prisma.errorEvent.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.errorIssue.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.annotation.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.heatmapEvent.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.sessionReplaySaved.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.sessionReplay.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.revenue.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.eventData.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.sessionData.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.sessionLink.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.websiteEvent.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.session.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.segment.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.share.deleteMany({ where: { entityId: { in: websiteIds } } });
  await prisma.report.deleteMany({ where: { websiteId: { in: websiteIds } } });
  await prisma.website.deleteMany({ where: { id: { in: websiteIds } } });

  console.log('  Cleared existing demo data');
}

interface SiteGeneratorConfig {
  name: string;
  domain: string;
  sessionsPerDay: number;
  getSiteConfig: () => ReturnType<typeof getBlogSiteConfig>;
  getJourney: () => string[];
  revenueConfigs?: RevenueConfig[];
  segmentFilter?: { name: string; pathPrefix: string };
  errorConfigs?: ErrorConfig[];
  identifyEvents?: string[];
  performance?: boolean;
}

async function generateSiteData(
  prisma: PrismaClient,
  config: SiteGeneratorConfig,
  days: Date[],
  adminUserId: string,
  verbose: boolean,
): Promise<{
  websiteId: string;
  sessions: number;
  events: number;
  eventData: number;
  revenue: number;
  segments: number;
  shares: number;
  errors: number;
}> {
  console.log(`\nGenerating data for ${config.name}...`);

  const websiteId = await createWebsite(prisma, config.name, config.domain, adminUserId, days[0]);
  console.log(`  Created website: ${config.name} (${websiteId})`);

  const siteConfig = config.getSiteConfig();

  const allSessions: SessionData[] = [];
  const allEvents: EventData[] = [];
  const allEventData: EventDataEntry[] = [];
  const allRevenue: RevenueData[] = [];
  const allIssues = new Map<string, ErrorIssueData>();
  const allErrorEvents: ErrorEventData[] = [];
  const allSessionData: SessionDataEntry[] = [];
  const allSessionLinks: SessionLinkEntry[] = [];

  for (let dayIndex = 0; dayIndex < days.length; dayIndex++) {
    const day = days[dayIndex];
    const growth = DAILY_GROWTH ** (dayIndex - (days.length - 1));
    const sessionCount = getSessionCountForDay(config.sessionsPerDay * growth, day);
    const sessions = createSessions(websiteId, day, sessionCount);

    for (const session of sessions) {
      const journey = config.getJourney();
      const { events, eventDataEntries } = generateEventsForSession(session, siteConfig, journey);

      if (random() < RETURN_RATE) {
        const lastDay = addHours(days[days.length - 1], 24);
        const visits = randomInt(1, 3);
        for (let visit = 0; visit < visits; visit++) {
          const createdAt = addHours(session.createdAt, 24 * randomInt(1, 14));
          if (createdAt >= lastDay) break;
          const returnVisit = generateEventsForSession(
            { ...session, createdAt },
            siteConfig,
            config.getJourney(),
          );
          events.push(...returnVisit.events);
          eventDataEntries.push(...returnVisit.eventDataEntries);
        }
      }

      allSessions.push(session);
      allEvents.push(...events);
      allEventData.push(...eventDataEntries);

      if (config.performance) {
        allEvents.push(...generatePerformanceEvents(events));
      }

      if (config.identifyEvents) {
        const identity = identifySession(session, events, config.identifyEvents);
        if (identity) {
          allSessionData.push(...identity.sessionData);
          allSessionLinks.push(identity.sessionLink);
        }
      }

      if (config.revenueConfigs) {
        const revenueEntries = generateRevenueForEvents(events, config.revenueConfigs);
        allRevenue.push(...revenueEntries);
      }

      if (config.errorConfigs) {
        const { issues, errorEvents } = generateErrorsForSession(
          session,
          events,
          config.domain,
          config.errorConfigs,
        );
        for (const issue of issues) {
          // Keep the first occurrence; a resolved issue is resolved at its last one.
          const existing = allIssues.get(issue.id);
          if (existing) {
            existing.resolvedAt = issue.resolvedAt;
          } else {
            allIssues.set(issue.id, issue);
          }
        }
        allErrorEvents.push(...errorEvents);
      }
    }

    // Show progress (every day in verbose mode, otherwise every 2 days)
    const shouldShowProgress = verbose || dayIndex % 2 === 0 || dayIndex === days.length - 1;
    if (shouldShowProgress) {
      process.stdout.write(
        `\r  ${progressBar(dayIndex + 1, days.length)} Day ${dayIndex + 1}/${days.length}`,
      );
    }
  }

  console.log(''); // New line after progress bar

  // Batch insert all data
  console.log(`  Inserting ${formatNumber(allSessions.length)} sessions...`);
  await batchInsertSessions(prisma, allSessions as SessionCreateInput[], verbose);

  console.log(`  Inserting ${formatNumber(allEvents.length)} events...`);
  await batchInsertEvents(prisma, allEvents as WebsiteEventCreateInput[], verbose);

  if (allEventData.length > 0) {
    console.log(`  Inserting ${formatNumber(allEventData.length)} event data entries...`);
    await batchInsertEventData(prisma, allEventData as EventDataCreateInput[], verbose);
  }

  if (allRevenue.length > 0) {
    console.log(`  Inserting ${formatNumber(allRevenue.length)} revenue entries...`);
    await batchInsertRevenue(prisma, allRevenue as RevenueCreateInput[], verbose);
  }

  if (allSessionLinks.length > 0) {
    console.log(`  Inserting ${formatNumber(allSessionLinks.length)} identified sessions...`);
    await prisma.sessionData.createMany({ data: allSessionData as SessionDataCreateInput[] });
    await prisma.sessionLink.createMany({ data: allSessionLinks, skipDuplicates: true });
  }

  if (allErrorEvents.length > 0) {
    console.log(`  Inserting ${formatNumber(allErrorEvents.length)} errors...`);
    await prisma.errorIssue.createMany({
      data: [...allIssues.values()] as ErrorIssueCreateInput[],
      skipDuplicates: true,
    });
    await prisma.errorEvent.createMany({
      data: allErrorEvents as ErrorEventCreateInput[],
      skipDuplicates: true,
    });
  }

  let segments = 0;
  let shares = 0;

  if (config.segmentFilter) {
    const segmentId = uuid();
    const filter = { name: 'path', operator: 'c', value: config.segmentFilter.pathPrefix };

    await prisma.segment.create({
      data: {
        id: segmentId,
        websiteId,
        type: 'segment',
        name: config.segmentFilter.name,
        parameters: { filters: [filter] },
      },
    });
    segments += 1;

    const filterShareSlug = uuid().replace(/-/g, '').slice(0, 16);
    await prisma.share.create({
      data: {
        id: uuid(),
        entityId: websiteId,
        shareType: 1,
        name: `${config.segmentFilter.name} (Locked Filter)`,
        slug: filterShareSlug,
        parameters: {
          overview: true,
          events: true,
          allowFilter: true,
          filters: [filter],
        },
      },
    });
    shares += 1;
    console.log(`  Created share (locked filter): /share/${filterShareSlug}`);

    const segmentShareSlug = uuid().replace(/-/g, '').slice(0, 16);
    await prisma.share.create({
      data: {
        id: uuid(),
        entityId: websiteId,
        shareType: 1,
        name: `${config.segmentFilter.name} (Locked Segment)`,
        slug: segmentShareSlug,
        parameters: {
          overview: true,
          events: true,
          allowFilter: false,
          segment: segmentId,
        },
      },
    });
    shares += 1;
    console.log(`  Created share (locked segment): /share/${segmentShareSlug}`);
  }

  return {
    websiteId,
    sessions: allSessions.length,
    events: allEvents.length,
    eventData: allEventData.length,
    revenue: allRevenue.length,
    segments,
    shares,
    errors: allErrorEvents.length,
  };
}

function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL environment variable is not set.\n' +
        'Please set DATABASE_URL in your .env file or environment.\n' +
        'Example: DATABASE_URL=postgresql://user:password@localhost:5432/umami',
    );
  }

  let schema: string | undefined;
  try {
    const connectionUrl = new URL(url);
    schema = connectionUrl.searchParams.get('schema') ?? undefined;
  } catch {
    throw new Error(
      'DATABASE_URL is not a valid URL.\n' +
        'Expected format: postgresql://user:password@host:port/database\n' +
        `Received: ${url.substring(0, 30)}...`,
    );
  }

  const adapter = new PrismaPg({ connectionString: url }, { schema });

  return new PrismaClient({
    adapter,
    errorFormat: 'pretty',
  });
}

export async function seed(config: SeedConfig): Promise<SeedResult> {
  if (config.seed !== undefined) {
    // Local-time date math would otherwise shift the data by the machine's time zone.
    process.env.TZ = 'UTC';
    setSeed(config.seed);
  }

  const prisma = createPrismaClient();

  try {
    const endDate = config.endDate ?? new Date();
    const startDate = subDays(endDate, config.days);
    const days = generateDatesBetween(startDate, endDate);

    console.log(`\nSeed Configuration:`);
    console.log(
      `  Date range: ${startDate.toISOString().split('T')[0]} to ${endDate.toISOString().split('T')[0]}`,
    );
    console.log(`  Days: ${days.length}`);
    console.log(`  Clear existing: ${config.clear}`);

    if (config.clear) {
      await clearDemoData(prisma);
    }

    // Find admin user to own the demo websites
    const adminUserId = await findAdminUser(prisma);
    console.log(`  Using admin user: ${adminUserId}`);

    // Generate Blog site (low traffic)
    const blogResults = await generateSiteData(
      prisma,
      {
        name: BLOG_WEBSITE_NAME,
        domain: BLOG_WEBSITE_DOMAIN,
        sessionsPerDay: BLOG_SESSIONS_PER_DAY,
        getSiteConfig: getBlogSiteConfig,
        getJourney: getBlogJourney,
        segmentFilter: { name: 'Blog Posts', pathPrefix: '/blog' },
      },
      days,
      adminUserId,
      config.verbose,
    );

    // Generate SaaS site (high traffic)
    const saasResults = await generateSiteData(
      prisma,
      {
        name: SAAS_WEBSITE_NAME,
        domain: SAAS_WEBSITE_DOMAIN,
        sessionsPerDay: SAAS_SESSIONS_PER_DAY,
        getSiteConfig: getSaasSiteConfig,
        getJourney: getSaasJourney,
        revenueConfigs: saasRevenueConfigs,
        segmentFilter: { name: 'Documentation', pathPrefix: '/docs' },
        errorConfigs: saasErrorConfigs,
        identifyEvents: saasIdentifyEvents,
        performance: true,
      },
      days,
      adminUserId,
      config.verbose,
    );

    if (config.fixtures) {
      await createFixtures(prisma, {
        adminUserId,
        saasWebsiteId: saasResults.websiteId,
        days,
        endDate,
      });
    }

    const result: SeedResult = {
      websites: 2,
      sessions: blogResults.sessions + saasResults.sessions,
      events: blogResults.events + saasResults.events,
      eventData: blogResults.eventData + saasResults.eventData,
      revenue: blogResults.revenue + saasResults.revenue,
      segments: blogResults.segments + saasResults.segments,
      shares: blogResults.shares + saasResults.shares,
      errors: blogResults.errors + saasResults.errors,
    };

    console.log(`\n${'─'.repeat(50)}`);
    console.log(`Seed Complete!`);
    console.log(`${'─'.repeat(50)}`);
    console.log(`  Websites:   ${formatNumber(result.websites)}`);
    console.log(`  Sessions:   ${formatNumber(result.sessions)}`);
    console.log(`  Events:     ${formatNumber(result.events)}`);
    console.log(`  Event Data: ${formatNumber(result.eventData)}`);
    console.log(`  Revenue:    ${formatNumber(result.revenue)}`);
    console.log(`  Segments:   ${formatNumber(result.segments)}`);
    console.log(`  Shares:     ${formatNumber(result.shares)}`);
    console.log(`  Errors:     ${formatNumber(result.errors)}`);
    console.log(`${'─'.repeat(50)}\n`);

    return result;
  } finally {
    await prisma.$disconnect();
  }
}
