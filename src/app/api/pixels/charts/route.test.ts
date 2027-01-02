import { beforeEach, expect, test, vi } from 'vitest';
import { ENTITY_TYPE } from '@/lib/constants';
import { getEntity } from '@/lib/entity';
import { parseRequest } from '@/lib/request';
import { getWebsiteListCharts } from '@/queries/sql';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  default: { client: {} },
}));

vi.mock('@/lib/entity', () => ({
  getEntity: vi.fn(),
}));

vi.mock('@/queries/sql', () => ({
  getWebsiteListCharts: vi.fn(),
}));

const pixelId = '00000000-0000-0000-0000-000000000001';
const otherPixelId = '00000000-0000-0000-0000-000000000002';

async function getChartIds(auth: any) {
  vi.mocked(parseRequest).mockResolvedValue({
    auth,
    query: { ids: [pixelId, otherPixelId], timezone: 'UTC' },
    error: undefined,
  } as any);

  await GET(new Request('http://localhost/api/pixels/charts'));

  return vi.mocked(getWebsiteListCharts).mock.calls[0][0];
}

beforeEach(() => {
  vi.mocked(getWebsiteListCharts).mockReset().mockResolvedValue({});
  vi.mocked(getEntity)
    .mockReset()
    .mockImplementation(async id => ({ id, userId: id === pixelId ? 'user' : 'other' }) as any);
});

// The charts return traffic totals, so hiding the pages that show them must hide the charts too
test.each([
  ['no traffic sections', { overview: false, compare: false, events: true }, []],
  ['overview', { overview: true }, [pixelId]],
  ['compare', { overview: false, compare: true }, [pixelId]],
  ['no section flags', {}, [pixelId]],
])('GET applies the share sections: %s', async (_name, parameters, expected) => {
  const shareToken = { shareType: ENTITY_TYPE.pixel, pixelId, parameters };

  await expect(getChartIds({ shareToken })).resolves.toEqual(expected);
});

test('GET returns only the pixels a signed-in user can view', async () => {
  await expect(getChartIds({ user: { id: 'user' } })).resolves.toEqual([pixelId]);
});
