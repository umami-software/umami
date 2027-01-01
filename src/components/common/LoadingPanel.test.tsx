import { expect, test } from 'vitest';
import { render, screen } from '@/test/render';
import { LoadingPanel } from './LoadingPanel';

test('preserves sizing props and grows to fill its parent when empty', () => {
  render(
    <LoadingPanel data={[]} minHeight="300px">
      <div>Content</div>
    </LoadingPanel>,
  );

  const empty = screen.getByText('No data available.');
  expect(empty.parentElement).toHaveStyle({
    '--zen-base-min-height': '300px',
    flexGrow: '1',
    '--zen-base-height': '100%',
    '--zen-base-width': '100%',
  });
});
