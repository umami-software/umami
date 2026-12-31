import { renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { ShareContext } from '@/app/share/ShareProvider';
import { ENTITY_TYPE } from '@/lib/constants';
import { setTestUrl } from '@/test/navigation';
import { useMetricsNavItems } from './useMetricsNavItems';
import { useWebsiteNavItems } from './useWebsiteNavItems';

vi.mock('./useMessages', async () => {
  const { labels } = await import('@/components/messages');
  return { useMessages: () => ({ labels, t: (key: string) => key }) };
});

const share = {
  shareType: ENTITY_TYPE.website,
  websiteId: 'abc',
  shareId: 'share-1',
  slug: 'slug',
  token: 'token',
  parameters: { overview: true, funnels: true },
};

test.each(['/share/slug', '/share/slug/overview', '/share/slug/example.org/'])(
  'selects the overview on %s',
  path => {
    setTestUrl(path);
    const { result } = renderHook(() => useWebsiteNavItems('abc', share));
    expect(result.current.selectedKey).toBe('overview');
  },
);

test('team and share links use the same section id and clear table state', () => {
  for (const context of [share, undefined]) {
    const base = context ? '/share/slug' : '/teams/abc/websites/abc';
    setTestUrl(`${base}/funnels?date=7day&country=US&search=query&page=2`);
    const { result } = renderHook(() => useWebsiteNavItems('abc', context));
    const items = result.current.items.flatMap(group => group.items);
    expect(result.current.selectedKey).toBe('funnels');
    expect(items.find(item => item.id === 'funnels')?.path).toBe(
      `${base}/funnels?date=7day&country=US`,
    );
    expect(items.some(item => item.id === 'replays')).toBe(!context);
  }
});

test('returning from a metrics drill-down preserves overview filters and comparisons', () => {
  setTestUrl('/share/slug/metrics?view=browser&compare=prev&unit=day&excludeBounce=1');
  const { result } = renderHook(() => useMetricsNavItems(), {
    wrapper: ({ children }) => (
      <ShareContext.Provider value={share}>{children}</ShareContext.Provider>
    ),
  });
  expect(result.current.backItem.path).toBe('/share/slug?compare=prev&unit=day&excludeBounce=1');
});
