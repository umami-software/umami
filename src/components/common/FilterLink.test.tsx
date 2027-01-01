import { expect, test, vi } from 'vitest';
import { parseFilterValue } from '@/lib/params';
import { render, screen } from '@/test/render';
import { FilterLink } from './FilterLink';

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({ t: (key: string) => key, labels: {} }),
  useNavigation: () => ({
    query: {},
    updateParams: (params: Record<string, string>) => `/?${new URLSearchParams(params)}`,
  }),
}));

vi.mock('@/components/common/Link', () => ({
  default: ({ href, children }: any) => <a href={href}>{children}</a>,
}));

// Clicking a table row must filter by that row, also when its value has a comma (#4926).
test('links to a filter for exactly the clicked value', () => {
  render(<FilterLink type="title" value="Shoes, Bags & More" />);

  const href = screen.getByRole('link').getAttribute('href') as string;

  expect(parseFilterValue(new URLSearchParams(href.slice(2)).get('title'))).toEqual({
    operator: 'eq',
    value: ['Shoes, Bags & More'],
  });
});

// The external-link icon must be reachable and identifiable by keyboard and
// assistive technology, not only on hover.
test('external link has an accessible name and is keyboard focusable', () => {
  render(
    <FilterLink type="url" value="/pricing" externalUrl="https://example.com/pricing" />,
  );

  const link = screen.getByRole('link', { name: 'Open URL' });

  expect(link.getAttribute('href')).toBe('https://example.com/pricing');
  expect(link.getAttribute('target')).toBe('_blank');

  link.focus();

  expect(document.activeElement).toBe(link);
});
