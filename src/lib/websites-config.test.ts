import { beforeEach, describe, expect, test, vi } from 'vitest';
import { isEntityIdInUse } from '@/lib/entity';
import {
  createWebsite,
  findWebsite,
  getUserByUsername,
  getWebsiteByDomain,
  updateWebsite,
} from '@/queries/prisma';
import {
  getConfigWebsiteId,
  parseWebsitesConfig,
  provisionWebsites,
  provisionWebsitesFromFile,
} from './websites-config';

vi.mock('@/queries/prisma', () => ({
  createWebsite: vi.fn(),
  findWebsite: vi.fn(),
  getUserByUsername: vi.fn(),
  getWebsiteByDomain: vi.fn(),
  updateWebsite: vi.fn(),
}));

vi.mock('@/lib/entity', () => ({
  isEntityIdInUse: vi.fn(),
}));

const SITE_ID = '11111111-2222-4333-8444-555555555555';
const TEAM_ID = '22222222-3333-4444-8555-666666666666';

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(getUserByUsername).mockResolvedValue({ id: 'user-1' } as any);
  vi.mocked(findWebsite).mockResolvedValue(null);
  vi.mocked(getWebsiteByDomain).mockResolvedValue(null);
  vi.mocked(isEntityIdInUse).mockResolvedValue(false);
  vi.mocked(createWebsite).mockImplementation(async (data: any) => data);
});

describe('parseWebsitesConfig', () => {
  test('parses YAML and applies defaults', () => {
    const config = parseWebsitesConfig(`
websites:
  - id: ${SITE_ID}
    name: Docs
    domain: Docs.Example.com
`);

    expect(config).toEqual({
      mode: 'create',
      websites: [{ id: SITE_ID, name: 'Docs', domain: 'docs.example.com', owner: 'admin' }],
    });
  });

  test('parses JSON', () => {
    expect(
      parseWebsitesConfig(
        '{"mode":"manage","websites":[{"name":"Blog","domain":"blog.example.com"}]}',
      ),
    ).toMatchObject({ mode: 'manage', websites: [{ name: 'Blog' }] });
  });

  test('treats an empty file as no websites', () => {
    expect(parseWebsitesConfig('')).toEqual({ mode: 'create', websites: [] });
  });

  test('rejects invalid entries with the path to the problem', () => {
    expect(() => parseWebsitesConfig('mode: sync')).toThrow(/mode/);
    expect(() => parseWebsitesConfig('websites: [{ name: Docs }]')).toThrow(/websites\.0\.domain/);
    expect(() =>
      parseWebsitesConfig('websites: [{ name: Docs, domain: docs.example.com, id: nope }]'),
    ).toThrow(/websites\.0\.id/);
    expect(() =>
      parseWebsitesConfig(
        'websites: [{ name: Docs, domain: docs.example.com, replayConfig: { sampleRate: 2 } }]',
      ),
    ).toThrow(/sampleRate/);
  });

  test('rejects duplicate ids', () => {
    expect(() =>
      parseWebsitesConfig(`
websites:
  - { id: ${SITE_ID}, name: A, domain: a.example.com }
  - { id: ${SITE_ID}, name: B, domain: b.example.com }
`),
    ).toThrow(/more than once/);
  });

  test('rejects entries without an id that share a domain and owner', () => {
    expect(() =>
      parseWebsitesConfig(`
websites:
  - { name: A, domain: docs.example.com }
  - { name: B, domain: DOCS.example.com, owner: ADMIN }
`),
    ).toThrow(/docs\.example\.com is listed more than once/);
  });

  test('ignores case in ids', () => {
    const id = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

    expect(() =>
      parseWebsitesConfig(`
websites:
  - { id: ${id}, name: A, domain: a.example.com }
  - { id: ${id.toUpperCase()}, name: B, domain: b.example.com }
`),
    ).toThrow(/more than once/);

    const { websites } = parseWebsitesConfig(
      `websites: [{ name: A, domain: a.example.com, teamId: ${id.toUpperCase()} }]`,
    );

    expect(websites[0].teamId).toBe(id);
  });

  test('allows the same domain for different owners', () => {
    const config = parseWebsitesConfig(`
websites:
  - { name: A, domain: docs.example.com }
  - { name: B, domain: docs.example.com, owner: jane }
`);

    expect(config.websites).toHaveLength(2);
  });
});

describe('provisionWebsites', () => {
  test('creates missing websites with the given id and owner', async () => {
    const config = parseWebsitesConfig(`
websites:
  - id: ${SITE_ID}
    name: Docs
    domain: docs.example.com
    replayConfig: { replayEnabled: true, sampleRate: 0.5 }
  - name: Team site
    domain: team.example.com
    teamId: ${TEAM_ID}
`);

    expect(await provisionWebsites(config)).toEqual({
      created: 2,
      updated: 0,
      unchanged: 0,
      skipped: 0,
    });
    expect(createWebsite).toHaveBeenCalledWith({
      id: SITE_ID,
      name: 'Docs',
      domain: 'docs.example.com',
      userId: 'user-1',
      teamId: null,
      createdBy: 'user-1',
      replayConfig: { replayEnabled: true, sampleRate: 0.5 },
      recorderEnabled: true,
    });
    expect(createWebsite).toHaveBeenLastCalledWith(
      expect.objectContaining({ userId: null, teamId: TEAM_ID, createdBy: 'user-1' }),
    );
    expect(getWebsiteByDomain).toHaveBeenCalledWith('team.example.com', {
      userId: 'user-1',
      teamId: TEAM_ID,
    });
  });

  test('leaves existing websites alone in create mode', async () => {
    vi.mocked(findWebsite).mockResolvedValue({ id: SITE_ID, name: 'Renamed in UI' } as any);
    const config = parseWebsitesConfig(
      `websites: [{ id: ${SITE_ID}, name: Docs, domain: docs.example.com }]`,
    );

    expect(await provisionWebsites(config)).toMatchObject({ created: 0, unchanged: 1 });
    expect(updateWebsite).not.toHaveBeenCalled();
    expect(createWebsite).not.toHaveBeenCalled();
  });

  test('manage mode updates only changed fields and is a no-op when in sync', async () => {
    const existing = {
      id: SITE_ID,
      name: 'Old name',
      domain: 'docs.example.com',
      replayConfig: null,
      deletedAt: null,
    };
    vi.mocked(findWebsite).mockResolvedValue(existing as any);
    const config = parseWebsitesConfig(`
mode: manage
websites:
  - { id: ${SITE_ID}, name: Docs, domain: docs.example.com }
`);

    expect(await provisionWebsites(config)).toMatchObject({ updated: 1 });
    expect(updateWebsite).toHaveBeenCalledWith(SITE_ID, { name: 'Docs' });

    vi.mocked(findWebsite).mockResolvedValue({ ...existing, name: 'Docs' } as any);
    vi.mocked(updateWebsite).mockClear();

    expect(await provisionWebsites(config)).toMatchObject({ updated: 0, unchanged: 1 });
    expect(updateWebsite).not.toHaveBeenCalled();
  });

  test('manage mode ignores key order in stored replay settings', async () => {
    vi.mocked(findWebsite).mockResolvedValue({
      id: SITE_ID,
      name: 'Docs',
      domain: 'docs.example.com',
      replayConfig: { sampleRate: 0.5, replayEnabled: true },
    } as any);
    const config = parseWebsitesConfig(`
mode: manage
websites:
  - id: ${SITE_ID}
    name: Docs
    domain: docs.example.com
    replayConfig: { replayEnabled: true, sampleRate: 0.5 }
`);

    expect(await provisionWebsites(config)).toMatchObject({ unchanged: 1 });
    expect(updateWebsite).not.toHaveBeenCalled();
  });

  test('manage mode treats explicit false flags as unchanged', async () => {
    vi.mocked(findWebsite).mockResolvedValue({
      id: SITE_ID,
      name: 'Docs',
      domain: 'docs.example.com',
      // Stored by the API with false flags dropped.
      replayConfig: { sampleRate: 0.5 },
    } as any);
    const config = parseWebsitesConfig(`
mode: manage
websites:
  - id: ${SITE_ID}
    name: Docs
    domain: docs.example.com
    replayConfig: { replayEnabled: false, heatmapEnabled: false, sampleRate: 0.5 }
`);

    expect(await provisionWebsites(config)).toMatchObject({ unchanged: 1 });
    expect(updateWebsite).not.toHaveBeenCalled();
  });

  test('gives entries without id a stable id from domain and owner', async () => {
    const config = parseWebsitesConfig('websites: [{ name: Blog, domain: Blog.Example.com }]');
    const id = getConfigWebsiteId('blog.example.com', { userId: 'user-1' });

    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(getConfigWebsiteId(' BLOG.example.com ', { userId: 'user-1' })).toBe(id);
    expect(getConfigWebsiteId('blog.example.com', { userId: 'user-2' })).not.toBe(id);
    expect(getConfigWebsiteId('blog.example.com', { userId: 'user-1', teamId: TEAM_ID })).not.toBe(
      id,
    );

    await provisionWebsites(config);

    expect(findWebsite).toHaveBeenCalledWith({ where: { id } });
    expect(createWebsite).toHaveBeenCalledWith(expect.objectContaining({ id }));
  });

  test('still matches a website created earlier with the same domain', async () => {
    vi.mocked(getWebsiteByDomain).mockResolvedValue({
      id: 'created-in-ui',
      name: 'Blog',
      domain: 'blog.example.com',
    } as any);
    const config = parseWebsitesConfig('websites: [{ name: Blog, domain: blog.example.com }]');

    expect(await provisionWebsites(config)).toMatchObject({ unchanged: 1 });
    expect(createWebsite).not.toHaveBeenCalled();
  });

  test('treats a concurrent create of the same website as unchanged', async () => {
    vi.mocked(createWebsite).mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }),
    );
    const config = parseWebsitesConfig(`
websites:
  - { name: Blog, domain: blog.example.com }
  - { id: ${SITE_ID}, name: Docs, domain: docs.example.com }
`);

    expect(await provisionWebsites(config)).toEqual({
      created: 0,
      updated: 0,
      unchanged: 2,
      skipped: 0,
    });
    expect(console.error).not.toHaveBeenCalled();
  });

  test('recreates a hard-deleted website with the same id', async () => {
    const config = parseWebsitesConfig('websites: [{ name: Blog, domain: blog.example.com }]');

    await provisionWebsites(config);
    await provisionWebsites(config);

    const [first, second] = vi.mocked(createWebsite).mock.calls.map(([data]: any) => data.id);
    expect(second).toBe(first);
  });

  test('never recreates a soft-deleted website', async () => {
    vi.mocked(findWebsite).mockResolvedValue({ id: SITE_ID, deletedAt: new Date() } as any);
    const config = parseWebsitesConfig(
      `mode: manage\nwebsites: [{ id: ${SITE_ID}, name: Docs, domain: docs.example.com }]`,
    );

    expect(await provisionWebsites(config)).toMatchObject({ skipped: 1 });
    expect(createWebsite).not.toHaveBeenCalled();
    expect(updateWebsite).not.toHaveBeenCalled();
  });

  test('skips entries with an unknown owner or an id used by something else', async () => {
    vi.mocked(getUserByUsername).mockImplementation(async (username: string) =>
      username === 'admin' ? ({ id: 'user-1' } as any) : null,
    );
    vi.mocked(isEntityIdInUse).mockResolvedValue(true);
    const config = parseWebsitesConfig(`
websites:
  - { name: A, domain: a.example.com, owner: nobody }
  - { id: ${SITE_ID}, name: B, domain: b.example.com }
`);

    expect(await provisionWebsites(config)).toMatchObject({ created: 0, skipped: 2 });
    expect(createWebsite).not.toHaveBeenCalled();
  });

  test('keeps going when one entry fails', async () => {
    vi.mocked(createWebsite)
      .mockRejectedValueOnce(new Error('db down'))
      .mockImplementation(async (data: any) => data);
    const config = parseWebsitesConfig(`
websites:
  - { name: A, domain: a.example.com }
  - { name: B, domain: b.example.com }
`);

    expect(await provisionWebsites(config)).toMatchObject({ created: 1, skipped: 1 });
  });
});

describe('provisionWebsitesFromFile', () => {
  test('logs and returns when the file is missing', async () => {
    await expect(provisionWebsitesFromFile('/does/not/exist.yaml')).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalled();
    expect(createWebsite).not.toHaveBeenCalled();
  });
});
