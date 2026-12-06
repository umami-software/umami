import { expect, test } from 'vitest';
import { FilterLink } from '@/components/common/FilterLink';
import { ChangeLabel } from '@/components/metrics/ChangeLabel';
import { render, screen } from '@/test/render';
import { ListTable } from './ListTable';

test('renders long labels and change badges with shrinkable grid tracks', () => {
  const longPath = '/posts/graduate-entrance/english/2027-essay/big-essay-very-long-slug/';

  render(
    <ListTable
      animate={false}
      data={[{ label: longPath, count: 48, percent: 23 }]}
      renderLabel={row => <FilterLink type="path" value={row.label} />}
      renderChange={() => <ChangeLabel value={4}>9%</ChangeLabel>}
    />,
  );

  const link = screen.getByRole('link', { name: longPath });
  const filterText = link.parentElement;
  const listText = filterText?.parentElement?.parentElement;
  const rowGrid = listText?.parentElement?.parentElement as HTMLElement | null;

  expect(link).toBeInTheDocument();
  expect(screen.getByText('9%')).toBeInTheDocument();
  expect(screen.getByText('48')).toBeInTheDocument();
  expect(screen.getByText('23%')).toBeInTheDocument();
  expect(filterText).toHaveStyle({ minWidth: '0px' });
  expect(listText).toHaveStyle({ minWidth: '0px', width: '100%', maxWidth: '100%' });
  expect(rowGrid?.style.gridTemplateColumns).toBe('minmax(0, 1fr) minmax(50px, auto) 50px');
});
