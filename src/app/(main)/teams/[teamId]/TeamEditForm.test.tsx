import { beforeEach, expect, test, vi } from 'vitest';
import { type Config, ConfigContext } from '@/components/hooks/useConfig';
import type { Team } from '@/generated/prisma/client';
import { render, screen, waitFor } from '@/test/render';
import { TeamContext } from '../TeamProvider';
import { TeamEditForm } from './TeamEditForm';

const { mutateAsync, touch, toast, onSave } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  touch: vi.fn(),
  toast: vi.fn(),
  onSave: vi.fn(),
}));

vi.mock('@/components/hooks/queries/useUpdateQuery', () => ({
  useUpdateQuery: () => ({ mutateAsync, touch, toast, error: null, isPending: false }),
}));

const config = { pixelsUrl: 'https://default.example/p' } as Config;
const team = {
  id: 'team-a',
  name: 'Marketing',
  pixelsUrl: null,
} as Team;
const hint =
  "Base URL for this team's pixels, including the pixel path. Configure this address to forward pixel requests to your Umami instance. Leave blank to use the default URL.";

function TeamForm({
  pixelsUrl = null,
  allowEdit = true,
}: {
  pixelsUrl?: string | null;
  allowEdit?: boolean;
}) {
  return (
    <ConfigContext.Provider value={config}>
      <TeamContext.Provider value={{ ...team, pixelsUrl }}>
        <TeamEditForm teamId={team.id} allowEdit={allowEdit} onSave={onSave} />
      </TeamContext.Provider>
    </ConfigContext.Provider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mutateAsync.mockImplementation(async (_data, { onSuccess }) => onSuccess());
});

test('an unset pixel URL shows the instance default and an accessible forwarding hint', () => {
  render(<TeamForm />);

  const field = screen.getByRole('textbox', { name: 'Pixel URL' });
  expect(field).toHaveValue('');
  expect(field).toHaveAttribute('placeholder', 'https://default.example/p');
  expect(field).toHaveAttribute('maxlength', '500');
  expect(field).toHaveAccessibleDescription(hint);
});

test('saving a custom pixel URL updates the team and refreshes its cached settings', async () => {
  const { user } = render(<TeamForm />);

  await user.type(
    screen.getByRole('textbox', { name: 'Pixel URL' }),
    'https://brand.example/track/p',
  );
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => {
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ pixelsUrl: 'https://brand.example/track/p' }),
      expect.any(Object),
    );
  });
  expect(touch).toHaveBeenCalledWith('teams');
  expect(touch).toHaveBeenCalledWith('teams:team-a');
  expect(toast).toHaveBeenCalledWith('Saved.');
  expect(onSave).toHaveBeenCalledOnce();
});

test('clearing a custom pixel URL submits an empty value to restore the default', async () => {
  const { user } = render(<TeamForm pixelsUrl="https://brand.example/p" />);

  await user.clear(screen.getByRole('textbox', { name: 'Pixel URL' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => {
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ pixelsUrl: '' }),
      expect.any(Object),
    );
  });
});

test.each([
  'brand.example/p',
  'ftp://brand.example/p',
  'https://user:password@brand.example/p',
  'https://brand.example/p?source=mail',
  'https://brand.example/p#pixel',
])('invalid pixel URL %s is explained and cannot be saved', async value => {
  const { user } = render(<TeamForm />);

  const field = screen.getByRole('textbox', { name: 'Pixel URL' });
  await user.type(field, value);
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter an HTTP or HTTPS URL without credentials, a query string, or a fragment.',
  );
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(mutateAsync).not.toHaveBeenCalled();
});

test('team members without edit access can view but cannot change the pixel URL', async () => {
  const { user } = render(<TeamForm pixelsUrl="https://brand.example/p" allowEdit={false} />);

  const field = screen.getByRole('textbox', { name: 'Pixel URL' });
  expect(field).toHaveAttribute('readonly');
  await user.type(field, 'changed');
  expect(field).toHaveValue('https://brand.example/p');
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  expect(mutateAsync).not.toHaveBeenCalled();
});
