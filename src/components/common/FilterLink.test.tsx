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

// The external link must have an accessible name and be keyboard reachable
// without hovering first (#5010).
test('renders external link with accessible name, visible on focus', () => {
  render(<FilterLink type="referrer" value="example.com" externalUrl="https://example.com" />);

  const link = screen.getByRole('link', { name: 'Open URL' });

  expect(link).toHaveAttribute('href', 'https://example.com');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveClass('focus-visible:opacity-100', 'group-focus-within:opacity-100');
});
