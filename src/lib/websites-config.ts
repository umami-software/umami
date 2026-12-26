import { readFile } from 'node:fs/promises';
import { v5 } from 'uuid';
import { parse } from 'yaml';
import { z } from 'zod';
import { replayConfigInputSchema } from '@/app/api/websites/request-schema';
import type { Website } from '@/generated/prisma/client';
import { DOMAIN_REGEX } from '@/lib/constants';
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

// Fixed namespace for ids of entries without an `id`. Never change it, or those ids change too.
const WEBSITE_ID_NAMESPACE = '5b0d8f5e-7c1a-4d0e-9f6b-2e4a1c3d8b70';

const websiteSchema = z.object({
  id: z.uuid().toLowerCase().optional(),
  name: z.string().trim().min(1).max(100),
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(DOMAIN_REGEX, 'Must be a domain like example.com')
    .max(500),
  owner: z.string().trim().toLowerCase().min(1).default('admin'),
  teamId: z.uuid().toLowerCase().optional(),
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

  const seen = new Set<string>();

  for (const site of result.data.websites) {
    // Without an id, the domain and its team or owner identify the website.
    const scope = site.teamId ? `team:${site.teamId}` : `user:${site.owner}`;
    const key = site.id ?? `${scope}/${site.domain}`;

    if (seen.has(key)) {
      throw new Error(
        site.id
          ? `Website id ${site.id} is listed more than once.`
          : `Website ${site.domain} is listed more than once. Give each entry its own id.`,
      );
    }
    seen.add(key);
  }

  return result.data;
}

// Postgres stores JSON with its own key order, so compare sorted entries.
function sameConfig(a: object, b: object) {
  const sorted = (value: object) => JSON.stringify(Object.entries(value).sort());

  return sorted(a) === sorted(b);
}

/**
 * A stable id for an entry without `id`, so every instance (and every rebuild) picks the same
 * one. Two instances starting together then collide on the primary key instead of each
 * creating its own copy.
 */
export function getConfigWebsiteId(domain: string, owner: { userId: string; teamId?: string }) {
  const scope = owner.teamId ? `team:${owner.teamId}` : `user:${owner.userId}`;

  return v5(`${scope}/${domain.trim().toLowerCase()}`, WEBSITE_ID_NAMESPACE);
}

function isUniqueViolation(error: unknown) {
  return (error as { code?: string })?.code === 'P2002';
}

function getChanges(website: Website, site: WebsiteConfig) {
  const data: Record<string, any> = {};

  if (website.name !== site.name) data.name = site.name;
  if (website.domain !== site.domain) data.domain = site.domain;

  // Normalize both sides the same way, so `replayEnabled: false` matches a stored config
  // where getRecorderConfig drops false flags.
  if (
    site.replayConfig &&
    !sameConfig(getRecorderConfig(website.replayConfig), getRecorderConfig(site.replayConfig))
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

  const id = site.id ?? getConfigWebsiteId(site.domain, { userId: user.id, teamId: site.teamId });

  // Entries without `id` also match a website with the same domain and owner that was
  // created before, for example in the UI.
  const existing =
    (await findWebsite({ where: { id } })) ??
    (site.id
      ? null
      : await getWebsiteByDomain(site.domain, { userId: user.id, teamId: site.teamId }));

  // With CLOUD_MODE a deleted website is kept with `deletedAt` set, so it is not brought back.
  // Otherwise the row is gone, and the website is created again on the next start.
  if (existing?.deletedAt) {
    console.warn(
      `${LOG_PREFIX} Skipping ${site.domain}: website ${existing.id} was deleted. Remove it from the config file.`,
    );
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

  let website: Website;

  try {
    website = await createWebsite({
      id,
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
  } catch (error) {
    // Another instance created the same website a moment ago.
    if (isUniqueViolation(error)) {
      console.log(`${LOG_PREFIX} ${site.domain} (${id}) was just created elsewhere.`);
      return 'unchanged';
    }

    throw error;
  }

  console.log(`${LOG_PREFIX} Created ${site.domain} (${website.id}).`);
  return 'created';
}

/**
 * Creates the listed websites that don't exist yet. In `manage` mode it also updates the
 * name, domain and replay settings of listed websites. The file is the source of truth: a
 * listed website deleted in the UI is created again (same id) on the next start, unless
 * CLOUD_MODE keeps it as deleted. Websites that are not in the config are never changed or
 * deleted, and a failing entry does not stop the others.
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
