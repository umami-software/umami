import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { z } from 'zod';
import { replayConfigInputSchema } from '@/app/api/websites/request-schema';
import type { Website } from '@/generated/prisma/client';
import { DOMAIN_REGEX } from '@/lib/constants';
import { uuid } from '@/lib/crypto';
import { isEntityIdInUse } from '@/lib/entity';
import { getRecorderConfig, getRecorderEnabled } from '@/lib/recorder';
import {
  createWebsite,
  findWebsite,
  getUserByUsername,
  getWebsiteByDomain,
  updateWebsite,
} from '@/queries/prisma';

const LOG_PREFIX = '[websites-config]';

const websiteSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(100),
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(DOMAIN_REGEX, 'Must be a domain like example.com')
    .max(500),
  owner: z.string().trim().min(1).default('admin'),
  teamId: z.uuid().optional(),
  replayConfig: replayConfigInputSchema.optional(),
});

export const websitesConfigSchema = z.object({
  mode: z.enum(['create', 'manage']).default('create'),
  websites: z.array(websiteSchema).default([]),
});

export type WebsitesConfig = z.infer<typeof websitesConfigSchema>;
export type WebsiteConfig = z.infer<typeof websiteSchema>;

export interface ProvisionSummary {
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
}

/** Parses and validates a YAML (or JSON) websites config. Throws with a readable message. */
export function parseWebsitesConfig(text: string): WebsitesConfig {
  const result = websitesConfigSchema.safeParse(parse(text) ?? {});

  if (!result.success) {
    throw new Error(
      result.error.issues
        .map(issue => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
        .join('; '),
    );
  }

  const ids = new Set<string>();

  for (const site of result.data.websites) {
    if (site.id) {
      if (ids.has(site.id)) {
        throw new Error(`Website id ${site.id} is listed more than once.`);
      }
      ids.add(site.id);
    }
  }

  return result.data;
}

// Postgres stores JSON with its own key order, so compare sorted entries.
function sameConfig(a: object, b: object) {
  const sorted = (value: object) => JSON.stringify(Object.entries(value).sort());

  return sorted(a) === sorted(b);
}

function getChanges(website: Website, site: WebsiteConfig) {
  const data: Record<string, any> = {};

  if (website.name !== site.name) data.name = site.name;
  if (website.domain !== site.domain) data.domain = site.domain;

  if (
    site.replayConfig &&
    !sameConfig(getRecorderConfig(website.replayConfig), site.replayConfig)
  ) {
    data.replayConfig = site.replayConfig;
    data.recorderEnabled = getRecorderEnabled(site.replayConfig);
  }

  return data;
}

async function provisionWebsite(
  site: WebsiteConfig,
  mode: WebsitesConfig['mode'],
): Promise<keyof ProvisionSummary> {
  const user = await getUserByUsername(site.owner);

  if (!user) {
    console.warn(`${LOG_PREFIX} Skipping ${site.domain}: owner "${site.owner}" does not exist.`);
    return 'skipped';
  }

  const existing = site.id
    ? await findWebsite({ where: { id: site.id } })
    : await getWebsiteByDomain(site.domain, { userId: user.id, teamId: site.teamId });

  if (existing?.deletedAt) {
    console.warn(`${LOG_PREFIX} Skipping ${site.domain}: website ${existing.id} was deleted.`);
    return 'skipped';
  }

  if (existing) {
    const data = mode === 'manage' ? getChanges(existing, site) : {};

    if (!Object.keys(data).length) {
      return 'unchanged';
    }

    await updateWebsite(existing.id, data);
    console.log(`${LOG_PREFIX} Updated ${site.domain} (${existing.id}): ${Object.keys(data)}.`);
    return 'updated';
  }

  if (site.id && (await isEntityIdInUse(site.id))) {
    console.warn(`${LOG_PREFIX} Skipping ${site.domain}: id ${site.id} is already in use.`);
    return 'skipped';
  }

  const website = await createWebsite({
    id: site.id ?? uuid(),
    name: site.name,
    domain: site.domain,
    userId: site.teamId ? null : user.id,
    teamId: site.teamId ?? null,
    createdBy: user.id,
    ...(site.replayConfig && {
      replayConfig: site.replayConfig,
      recorderEnabled: getRecorderEnabled(site.replayConfig),
    }),
  });

  console.log(`${LOG_PREFIX} Created ${site.domain} (${website.id}).`);
  return 'created';
}

/**
 * Creates the listed websites that don't exist yet. In `manage` mode it also updates the
 * name, domain and replay settings of listed websites. Websites that are not in the config
 * are never changed or deleted, and a failing entry does not stop the others.
 */
export async function provisionWebsites(config: WebsitesConfig): Promise<ProvisionSummary> {
  const summary: ProvisionSummary = { created: 0, updated: 0, unchanged: 0, skipped: 0 };

  for (const site of config.websites) {
    try {
      summary[await provisionWebsite(site, config.mode)]++;
    } catch (error) {
      console.error(`${LOG_PREFIX} Failed to provision ${site.domain}:`, error);
      summary.skipped++;
    }
  }

  return summary;
}

/** Reads the config at `path` and provisions it. Logs errors instead of throwing. */
export async function provisionWebsitesFromFile(path: string) {
  try {
    const config = parseWebsitesConfig(await readFile(path, 'utf8'));
    const { created, updated, unchanged, skipped } = await provisionWebsites(config);

    console.log(
      `${LOG_PREFIX} ${path}: ${created} created, ${updated} updated, ${unchanged} unchanged, ${skipped} skipped.`,
    );
  } catch (error) {
    console.error(
      `${LOG_PREFIX} Could not apply ${path}, no websites were changed:`,
      error instanceof Error ? error.message : error,
    );
  }
}
