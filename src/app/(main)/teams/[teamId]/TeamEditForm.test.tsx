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
  "Default base URL for this team's tracker and recorder snippets, share URLs, links, and pixels. Link URL and Pixel URL can override their respective URLs. Use the path /. Configure forwarding separately. Leave blank to use the defaults.";

function TeamForm({
  publicUrl = null,
  linksUrl = null,
  pixelsUrl = null,
  allowEdit = true,
}: {
  publicUrl?: string | null;
  linksUrl?: string | null;
  pixelsUrl?: string | null;
  allowEdit?: boolean;
}) {
  return (
    <ConfigContext.Provider value={config}>
      <TeamContext.Provider value={{ ...team, publicUrl, linksUrl, pixelsUrl }}>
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

test('team members without edit access can view but cannot change the generated URL settings', async () => {
  const { user } = render(
    <TeamForm
      publicUrl="https://brand.example"
      linksUrl="https://example.com"
      pixelsUrl="https://pixel.example.com/p"
      allowEdit={false}
    />,
  );

  const field = screen.getByRole('textbox', { name: 'Public URL' });
  expect(field).toHaveAttribute('readonly');
  await user.type(field, 'changed');
  expect(field).toHaveValue('https://brand.example');
  expect(screen.getByRole('textbox', { name: 'Link URL' })).toHaveAttribute('readonly');
  expect(screen.getByRole('textbox', { name: 'Pixel URL' })).toHaveAttribute('readonly');
  expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  expect(mutateAsync).not.toHaveBeenCalled();
});

test('feature URL fields explain their independent scope and inherited defaults', () => {
  render(<TeamForm />);

  const link = screen.getByRole('textbox', { name: 'Link URL' });
  expect(link).toHaveValue('');
  expect(link).toHaveAttribute('placeholder', 'https://example.com/q');
  expect(link).toHaveAttribute('maxlength', '500');
  expect(link).toHaveAccessibleDescription(
    'Overrides generated link URLs only. Include the full path prefix. Leave blank to use Public URL or the default link URL. Configure forwarding separately.',
  );
  const pixel = screen.getByRole('textbox', { name: 'Pixel URL' });
  expect(pixel).toHaveValue('');
  expect(pixel).toHaveAttribute('placeholder', 'https://pixel.example.com/p');
  expect(pixel).toHaveAccessibleDescription(
    'Overrides generated pixel URLs only. Include the full path prefix. Leave blank to use Public URL or the default pixel URL. Configure forwarding separately.',
  );
});

test('feature URL overrides save independent full bases even when Public URL has a base path', async () => {
  vi.stubEnv('basePath', '/analytics');
  const { user } = render(<TeamForm publicUrl="https://analytics.example/analytics" />);

  await user.type(screen.getByRole('textbox', { name: 'Link URL' }), 'https://example.com');
  await user.type(
    screen.getByRole('textbox', { name: 'Pixel URL' }),
    'https://pixel.example.com/p',
  );
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() =>
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        publicUrl: 'https://analytics.example/analytics',
        linksUrl: 'https://example.com',
        pixelsUrl: 'https://pixel.example.com/p',
      }),
      expect.any(Object),
    ),
  );
});

test('clearing feature overrides restores inheritance without clearing Public URL', async () => {
  const { user } = render(
    <TeamForm
      publicUrl="https://analytics.example"
      linksUrl="https://example.com"
      pixelsUrl="https://pixel.example.com/p"
    />,
  );

  await user.clear(screen.getByRole('textbox', { name: 'Link URL' }));
  await user.clear(screen.getByRole('textbox', { name: 'Pixel URL' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() =>
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        publicUrl: 'https://analytics.example',
        linksUrl: '',
        pixelsUrl: '',
      }),
      expect.any(Object),
    ),
  );
});

test.each([
  ['Link URL', 'https://example.com/q?source=email'],
  ['Pixel URL', 'ftp://pixel.example.com/p'],
])('an invalid %s cannot be saved', async (label, value) => {
  const { user } = render(<TeamForm />);
  await user.type(screen.getByRole('textbox', { name: label }), value);
  await user.click(screen.getByRole('button', { name: 'Save' }));

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Enter an HTTP or HTTPS URL without credentials, a query string, or a fragment.',
  );
  expect(mutateAsync).not.toHaveBeenCalled();
});

test.each([
  {
    label: 'Link URL',
    action: 'Set up link forwarding',
    type: 'link',
    path: 'q',
    value: 'https://example.com',
    route: 'https://example.com/*',
    root: true,
  },
  {
    label: 'Pixel URL',
    action: 'Set up pixel forwarding',
    type: 'pixel',
    path: 'p',
    value: 'https://pixel.example.com/p',
    route: 'https://pixel.example.com/p/*',
    root: false,
  },
])(
  '$label forwarding uses its unsaved full base and only its collector path',
  async ({ label, action, path, value, route, root }) => {
    vi.stubEnv('basePath', '/analytics');
    const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected request'));
    const { user } = render(
      <TeamForm
        publicUrl="https://analytics.example/analytics"
        linksUrl="https://saved.example/q"
        pixelsUrl="https://saved.example/p"
      />,
    );

    const field = screen.getByRole('textbox', { name: label });
    await user.clear(field);
    await user.type(field, value);
    await user.click(screen.getByRole('button', { name: action }));
    const dialog = within(await screen.findByRole('dialog', { name: action }));
    expect(dialog.getByRole('textbox', { name: 'URL mapping' })).toHaveValue(
      `${value}/{slug}\n→ ${window.location.origin}/analytics/${path}/{slug}`,
    );
    const nginxPanel = within(dialog.getByRole('tabpanel', { name: 'Nginx' }));
    const nginx = nginxPanel.getByRole('textbox', { name: 'Nginx configuration' });
    await user.click(nginxPanel.getByRole('button', { name: 'Copy' }));
    expect(await navigator.clipboard.readText()).toBe((nginx as HTMLTextAreaElement).value);
    if (root) {
      expect(
        dialog.getByText(
          'This URL has no path prefix. Use a dedicated hostname so forwarding does not replace existing website routes.',
        ),
      ).toBeInTheDocument();
    }
    await user.click(dialog.getByRole('tab', { name: 'Cloudflare' }));
    expect(dialog.getByRole('textbox', { name: 'Worker route' })).toHaveValue(route);
    if (!root) {
      expect(
        dialog.getByText(
          /For an existing website, use the route below with its proxied DNS record/,
        ),
      ).toBeInTheDocument();
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();
  },
);

test.each([
  ['Link URL', 'Set up link forwarding'],
  ['Pixel URL', 'Set up pixel forwarding'],
])(
  'an empty %s guide asks for that field instead of generating a default configuration',
  async (label, action) => {
    const { user } = render(<TeamForm publicUrl="https://analytics.example" />);
    await user.click(screen.getByRole('button', { name: action }));
    const dialog = within(await screen.findByRole('dialog', { name: action }));

    expect(
      dialog.getByText(`Enter a ${label} in the form to generate setup instructions.`),
    ).toBeInTheDocument();
    expect(dialog.queryByRole('tab')).not.toBeInTheDocument();
    expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  },
);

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

test.each([
  [
    '',
    'This path would also forward the Umami endpoint it needs to reach. Use a different hostname or a separate path.',
  ],
  ['/q', 'This is already the Umami endpoint for this feature. No forwarding is needed.'],
])(
  'a same-origin link endpoint at %s distinguishes overlapping paths from the existing endpoint',
  async (path, message) => {
    const { user } = render(<TeamForm linksUrl={`${window.location.origin}${path}`} />);
    await user.click(screen.getByRole('button', { name: 'Set up link forwarding' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Set up link forwarding' }));

    expect(dialog.getByText(message)).toBeInTheDocument();
    expect(dialog.queryByRole('tab')).not.toBeInTheDocument();
    expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();
  },
);

test('a feature path on the Umami hostname offers a narrow Worker Route without a Custom Domain', async () => {
  vi.stubGlobal('location', { origin: 'https://analytics.example' });
  const { user } = render(<TeamForm linksUrl="https://analytics.example/go" />);
  await user.click(screen.getByRole('button', { name: 'Set up link forwarding' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Set up link forwarding' }));
  await user.click(dialog.getByRole('tab', { name: 'Cloudflare' }));
  const panel = within(dialog.getByRole('tabpanel', { name: 'Cloudflare' }));

  expect(panel.getByRole('textbox', { name: 'Worker route' })).toHaveValue(
    'https://analytics.example/go/*',
  );
  expect(panel.getByText(/add the route below for analytics\.example/)).toBeInTheDocument();
  expect(panel.queryByText(/Custom Domain/)).not.toBeInTheDocument();
});
