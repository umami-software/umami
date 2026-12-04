import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { type Config, ConfigContext } from '@/components/hooks/useConfig';
import type { Team } from '@/generated/prisma/client';
import { render, screen, waitFor, within } from '@/test/render';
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

const config = {
  pixelsUrl: 'https://default.example/p',
  linksUrl: 'https://default.example/q',
} as Config;
const team = {
  id: 'team-a',
  name: 'Marketing',
  publicUrl: null,
} as Team;
const hint =
  "Public base URL for this team's links, pixels, tracker and recorder snippets, and share URLs. Use the path /. Configure forwarding separately. Leave blank to use the defaults.";

function TeamForm({
  publicUrl = null,
  allowEdit = true,
}: {
  publicUrl?: string | null;
  allowEdit?: boolean;
}) {
  return (
    <ConfigContext.Provider value={config}>
      <TeamContext.Provider value={{ ...team, publicUrl }}>
        <TeamEditForm teamId={team.id} allowEdit={allowEdit} onSave={onSave} />
      </TeamContext.Provider>
    </ConfigContext.Provider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('basePath', '');
  delete config.collectApiEndpoint;
  mutateAsync.mockImplementation(async (_data, { onSuccess }) => onSuccess());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('an unset public URL shows a base URL example and an accessible forwarding hint', () => {
  render(<TeamForm />);

  const field = screen.getByRole('textbox', { name: 'Public URL' });
  expect(field).toHaveValue('');
  expect(field).toHaveAttribute('placeholder', 'https://analytics.example.com');
  expect(field).toHaveAttribute('maxlength', '500');
  expect(field).toHaveAccessibleDescription(hint);
});

test('saving a custom public URL updates the team and refreshes its cached settings', async () => {
  const { user } = render(<TeamForm />);

  await user.type(screen.getByRole('textbox', { name: 'Public URL' }), 'https://brand.example');
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => {
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ publicUrl: 'https://brand.example' }),
      expect.any(Object),
    );
  });
  expect(touch).toHaveBeenCalledWith('teams');
  expect(touch).toHaveBeenCalledWith('teams:team-a');
  expect(toast).toHaveBeenCalledWith('Saved.');
  expect(onSave).toHaveBeenCalledOnce();
});

test('clearing a custom public URL submits an empty value to restore the default', async () => {
  const { user } = render(<TeamForm publicUrl="https://brand.example" />);

  await user.clear(screen.getByRole('textbox', { name: 'Public URL' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => {
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ publicUrl: '' }),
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
])('invalid public URL %s is explained and cannot be saved', async value => {
  const { user } = render(<TeamForm />);

  const field = screen.getByRole('textbox', { name: 'Public URL' });
  await user.type(field, value);
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter an HTTP or HTTPS URL without credentials, a query string, or a fragment. Use the path /.',
  );
  expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(mutateAsync).not.toHaveBeenCalled();
});

test('team members without edit access can view but cannot change the public URL', async () => {
  const { user } = render(<TeamForm publicUrl="https://brand.example" allowEdit={false} />);

  const field = screen.getByRole('textbox', { name: 'Public URL' });
  expect(field).toHaveAttribute('readonly');
  await user.type(field, 'changed');
  expect(field).toHaveValue('https://brand.example');
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  expect(mutateAsync).not.toHaveBeenCalled();
});

test('the forwarding guide uses the unsaved URL and the actual collector with its base path', async () => {
  vi.stubEnv('basePath', '/analytics');
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected request'));
  const { user } = render(<TeamForm publicUrl="https://saved.example/analytics" />);

  const field = screen.getByRole('textbox', { name: 'Public URL' });
  await user.clear(field);
  await user.type(field, 'https://brand.example/analytics');
  await user.click(screen.getByRole('button', { name: 'Set up forwarding' }));

  const dialog = within(await screen.findByRole('dialog', { name: 'Set up forwarding' }));
  expect(dialog.getByRole('textbox', { name: 'URL mapping' })).toHaveValue(
    `https://brand.example/analytics/{path}\n→ ${window.location.origin}/analytics/{path}`,
  );
  expect(dialog.getByRole('textbox', { name: 'Nginx configuration' })).not.toHaveValue('');
  expect(fetch).not.toHaveBeenCalled();
  expect(mutateAsync).not.toHaveBeenCalled();

  await user.click(dialog.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Set up forwarding' })).toHaveFocus();
  expect(field).toHaveValue('https://brand.example/analytics');
});

test('the forwarding guide exposes copyable provider snippets without requesting a link or pixel', async () => {
  config.collectApiEndpoint = '/ingest-events';
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected request'));
  const { user } = render(<TeamForm publicUrl="https://brand.example" />);

  await user.click(screen.getByRole('button', { name: 'Set up forwarding' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Set up forwarding' }));
  const nginxPanel = within(dialog.getByRole('tabpanel', { name: 'Nginx' }));
  const nginx = nginxPanel.getByRole('textbox', { name: 'Nginx configuration' });
  expect((nginx as HTMLTextAreaElement).value).toContain('/ingest-events/?');
  await user.click(nginxPanel.getByRole('button', { name: 'Copy' }));
  expect(await navigator.clipboard.readText()).toBe((nginx as HTMLTextAreaElement).value);

  await user.click(dialog.getByRole('tab', { name: 'Cloudflare' }));
  const cloudflarePanel = within(dialog.getByRole('tabpanel', { name: 'Cloudflare' }));
  expect(cloudflarePanel.getByText(/add brand\.example as a Custom Domain/)).toBeInTheDocument();
  expect(cloudflarePanel.getByRole('textbox', { name: 'Worker route' })).toHaveValue(
    'https://brand.example/*',
  );
  const worker = cloudflarePanel.getByRole('textbox', { name: 'Cloudflare Worker' });
  expect(worker).not.toHaveValue('');
  expect((worker as HTMLTextAreaElement).value).toContain('/ingest-events/?');
  expect(worker).toHaveAttribute('readonly');
  expect(fetch).not.toHaveBeenCalled();
  expect(mutateAsync).not.toHaveBeenCalled();
});

test.each([
  ['', 'Enter a Public URL in the form to generate setup instructions.'],
  [
    'https://brand.example/p?source=email',
    'Enter a valid Public URL before generating setup instructions.',
  ],
  [
    'https://brand.example/track%20pixel',
    'This path needs a manual forwarding configuration. To generate examples, use letters, numbers, dots, underscores, tildes, or hyphens separated by single slashes.',
  ],
])(
  'the forwarding guide explains an incomplete draft (%s) without generating configuration',
  async (value, message) => {
    const { user } = render(<TeamForm />);
    if (value) {
      await user.type(screen.getByRole('textbox', { name: 'Public URL' }), value);
    }

    await user.click(screen.getByRole('button', { name: 'Set up forwarding' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Set up forwarding' }));

    expect(dialog.getByText(message)).toBeInTheDocument();
    expect(dialog.queryByRole('tab')).not.toBeInTheDocument();
    expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  },
);

test('the forwarding guide explains that the current Umami URL needs no forwarding', async () => {
  const { user } = render(<TeamForm publicUrl={window.location.origin} />);

  await user.click(screen.getByRole('button', { name: 'Set up forwarding' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Set up forwarding' }));

  expect(
    dialog.getByText('This is already your Umami instance URL. No forwarding is needed.'),
  ).toBeInTheDocument();
  expect(dialog.queryByRole('tab')).not.toBeInTheDocument();
  expect(mutateAsync).not.toHaveBeenCalled();
});

test('the forwarding guide limits Cloudflare examples to supported DNS hostnames', async () => {
  const { user } = render(<TeamForm publicUrl="http://localhost:4400" />);

  await user.click(screen.getByRole('button', { name: 'Set up forwarding' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Set up forwarding' }));
  expect(dialog.getByRole('textbox', { name: 'Nginx configuration' })).not.toHaveValue('');
  await user.click(dialog.getByRole('tab', { name: 'Cloudflare' }));

  const panel = within(dialog.getByRole('tabpanel', { name: 'Cloudflare' }));
  expect(
    panel.getByText(
      'Cloudflare requires a separate DNS hostname with a standard HTTP or HTTPS port. Use the Nginx instructions for this address or choose a dedicated hostname in your Cloudflare zone.',
    ),
  ).toBeInTheDocument();
  expect(panel.queryByRole('textbox')).not.toBeInTheDocument();
  expect(mutateAsync).not.toHaveBeenCalled();
});

test('the public URL must preserve the instance base path for scripts and share pages', async () => {
  vi.stubEnv('basePath', '/analytics');
  const { user } = render(<TeamForm publicUrl="https://brand.example/other" />);

  const field = screen.getByRole('textbox', { name: 'Public URL' });
  expect(field).toHaveAttribute('placeholder', 'https://analytics.example.com/analytics');
  await user.click(screen.getByRole('button', { name: 'Set up forwarding' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Set up forwarding' }));
  expect(
    dialog.getByText(
      'Use the same path as your Umami instance: /analytics. Scripts, assets, and shared pages require this path to stay unchanged.',
    ),
  ).toBeInTheDocument();
  expect(dialog.queryByRole('tab')).not.toBeInTheDocument();
  expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();

  await user.click(dialog.getByRole('button', { name: 'Close' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Use the path /analytics.');
  expect(mutateAsync).not.toHaveBeenCalled();

  await user.clear(field);
  await user.type(field, 'https://brand.example/analytics');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => {
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ publicUrl: 'https://brand.example/analytics' }),
      expect.any(Object),
    );
  });
});
