import { SidebarProvider } from '@umami/react-zen';
import type { ReactElement } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { ACCENT_COLOR_CONFIG, BASE_COLOR_CONFIG } from '@/lib/constants';
import { getUserConfig, removeUserConfig } from '@/store/user-config';
import { render, screen, waitFor } from '@/test/render';
import { UserButton } from './UserButton';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/components/hooks', () => ({
  useConfig: () => ({ cloudMode: false }),
  useLocale: () => ({ locale: 'en-US', saveLocale: vi.fn() }),
  useLoginQuery: () => ({ user: { username: 'admin', isAdmin: false } }),
  useMessages: () => ({
    t: (value: string) => value,
    labels: {
      accentColor: 'Accent color',
      admin: 'Admin',
      appearance: 'Appearance',
      baseColor: 'Base color',
      dark: 'Dark',
      documentation: 'Documentation',
      language: 'Language',
      light: 'Light',
      logout: 'Logout',
      settings: 'Settings',
      support: 'Support',
      system: 'System',
      theme: 'Theme',
    },
  }),
  useMobile: () => ({ isMobile: false }),
}));

// The trigger is a SidebarMenuButton, which needs a SidebarProvider (App provides it).
function renderButton(ui: ReactElement) {
  return render(<SidebarProvider>{ui}</SidebarProvider>);
}

afterEach(() => {
  localStorage.removeItem('theme');
  removeUserConfig(BASE_COLOR_CONFIG);
  removeUserConfig(ACCENT_COLOR_CONFIG);
  document.documentElement.removeAttribute('data-base-color');
  document.documentElement.removeAttribute('data-accent-color');
});

test('renders as a sidebar menu button and opens its menu', async () => {
  const { user } = renderButton(<UserButton />);
  const button = screen.getByRole('button', { name: 'admin' });

  expect(button).toHaveAttribute('data-sidebar', 'menu-button');

  button.focus();
  await user.keyboard('{Enter}');

  expect(screen.getByRole('menuitem', { name: 'Logout' })).toBeInTheDocument();
});

test('does not include settings, which lives in the sidebar', async () => {
  const { user } = renderButton(<UserButton />);
  const button = screen.getByRole('button', { name: 'admin' });

  button.focus();
  await user.keyboard('{Enter}');

  expect(screen.getByRole('menuitem', { name: 'Logout' })).toBeInTheDocument();
  expect(screen.queryByRole('menuitem', { name: 'Settings' })).not.toBeInTheDocument();
});

test('keeps the collapsed sidebar control accessible and interactive', async () => {
  const { user } = renderButton(<UserButton showText={false} />);
  const button = screen.getByRole('button', { name: 'admin' });

  button.focus();
  await user.keyboard('{Enter}');

  expect(screen.getByRole('menuitem', { name: 'Logout' })).toBeInTheDocument();
});

test('closes the menu after selecting logout', async () => {
  const { user } = renderButton(<UserButton />);
  const button = screen.getByRole('button', { name: 'admin' });

  button.focus();
  await user.keyboard('{Enter}');
  await user.click(screen.getByRole('menuitem', { name: 'Logout' }));

  await waitFor(() =>
    expect(screen.queryByRole('menuitem', { name: 'Logout' })).not.toBeInTheDocument(),
  );
});

test('selects and remembers System even when the device is already using the saved theme', async () => {
  localStorage.setItem('theme', 'light');
  const { user } = renderButton(<UserButton />);
  const button = screen.getByRole('button', { name: 'admin' });

  button.focus();
  await user.keyboard('{Enter}');
  screen.getByRole('menuitem', { name: 'Appearance' }).focus();
  await user.keyboard('{ArrowRight}');

  const system = await screen.findByRole('button', { name: 'System' });
  expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'false');
  expect(system).toHaveAttribute('aria-pressed', 'false');

  await user.click(system);

  expect(localStorage.getItem('theme')).toBeNull();
  expect(system).toHaveAttribute('aria-pressed', 'true');

  // Close the submenu and menu, then reopen to verify the selection persists.
  await user.keyboard('{Escape}{Escape}');
  await waitFor(() =>
    expect(screen.queryByRole('menuitem', { name: 'Appearance' })).not.toBeInTheDocument(),
  );

  button.focus();
  await user.keyboard('{Enter}');
  screen.getByRole('menuitem', { name: 'Appearance' }).focus();
  await user.keyboard('{ArrowRight}');

  expect(await screen.findByRole('button', { name: 'System' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('selects theme, base color, and accent color inside the single appearance submenu', async () => {
  const { user } = renderButton(<UserButton />);
  const button = screen.getByRole('button', { name: 'admin' });

  button.focus();
  await user.keyboard('{Enter}');

  expect(screen.queryByRole('menuitem', { name: 'Base color' })).not.toBeInTheDocument();
  expect(screen.queryByRole('menuitem', { name: 'Accent color' })).not.toBeInTheDocument();

  screen.getByRole('menuitem', { name: 'Appearance' }).focus();
  await user.keyboard('{ArrowRight}');

  const dark = await screen.findByRole('button', { name: 'Dark' });
  const zinc = screen.getByRole('radio', { name: 'Zinc' });
  const pink = screen.getByRole('radio', { name: 'Pink' });

  await user.click(dark);
  expect(localStorage.getItem('theme')).toBe('dark');
  expect(dark).toHaveAttribute('aria-pressed', 'true');

  await user.click(zinc);
  expect(document.documentElement).toHaveAttribute('data-base-color', 'zinc');
  expect(getUserConfig(BASE_COLOR_CONFIG)).toBe('zinc');

  await user.click(pink);
  expect(document.documentElement).toHaveAttribute('data-accent-color', 'pink');
  expect(getUserConfig(ACCENT_COLOR_CONFIG)).toBe('pink');
});
