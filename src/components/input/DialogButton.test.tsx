import { expect, test } from 'vitest';
import { Trash } from '@/components/icons';
import { render, screen } from '@/test/render';
import { DialogButton } from './DialogButton';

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
