import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ToggleTabs } from './ToggleTabs';

const items = [
  { id: 'a', label: 'Alpha', content: <p>alpha content</p> },
  { id: 'b', label: 'Beta', content: <p>beta content</p> },
];

test('shows the first item, then the one picked in the toggle group', () => {
  render(<ToggleTabs title="Things" items={items} />);

  expect(screen.getByText('Things')).toBeInTheDocument();
  expect(screen.getByText('alpha content')).toBeInTheDocument();
  expect(screen.queryByText('beta content')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Beta' }));

  expect(screen.getByText('beta content')).toBeInTheDocument();
  expect(screen.queryByText('alpha content')).not.toBeInTheDocument();
});

test('follows the value it is given, and reports picks', () => {
  const onChange = vi.fn();
  render(<ToggleTabs title="Things" items={items} value="b" onChange={onChange} />);

  expect(screen.getByText('beta content')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Alpha' }));

  expect(onChange).toHaveBeenCalledWith('a');
  // Controlled: nothing changes until the caller passes the new value.
  expect(screen.getByText('beta content')).toBeInTheDocument();
});
