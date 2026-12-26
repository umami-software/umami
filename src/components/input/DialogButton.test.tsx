import { beforeEach, expect, test, vi } from 'vitest';
import { Trash } from '@/components/icons';
import { render, screen, waitFor } from '@/test/render';
import { DialogButton } from './DialogButton';

const { mobile } = vi.hoisted(() => ({ mobile: { isMobile: false } }));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useMobile: () => ({ isMobile: mobile.isMobile, isPhone: mobile.isMobile }),
}));

beforeEach(() => {
  mobile.isMobile = false;
});

test('shows a tooltip on hover and opens the dialog on click', async () => {
  const { user } = render(
    <DialogButton icon={<Trash />} title="Confirm" aria-label="Delete" tooltip="Delete">
      {() => <div>Are you sure?</div>}
    </DialogButton>,
  );

  const button = screen.getByRole('button', { name: 'Delete' });

  await user.hover(button);
  expect(await screen.findByText('Delete')).toBeInTheDocument();

  await user.click(button);
  expect(await screen.findByText('Are you sure?')).toBeInTheDocument();
});

// On mobile the dialog fills the screen, so a read-only dialog (no Cancel of its own) needs a
// close button or the only way out is leaving the page.
test('shows a close button on mobile that closes the dialog', async () => {
  mobile.isMobile = true;
  const { user } = render(
    <DialogButton label="More" title="Entry pages">
      {() => <div>Full list</div>}
    </DialogButton>,
  );

  await user.click(screen.getByRole('button', { name: 'More' }));
  expect(await screen.findByText('Full list')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByText('Full list')).not.toBeInTheDocument());
});

test('leaves the close button out on desktop, where clicking outside closes the dialog', async () => {
  const { user } = render(
    <DialogButton label="More" title="Entry pages">
      {() => <div>Full list</div>}
    </DialogButton>,
  );

  await user.click(screen.getByRole('button', { name: 'More' }));
  expect(await screen.findByText('Full list')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
});
