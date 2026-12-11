import { render } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { LAST_TEAM_CONFIG } from '@/lib/constants';
import { removeUserConfig, setUserConfig } from '@/store/user-config';
import { getTestRouter } from '@/test/navigation';
import RootPage from './page';

beforeEach(() => {
  localStorage.clear();
  removeUserConfig(LAST_TEAM_CONFIG);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// With no token the user can't be logged in, so going via /websites only flashes it before /login.
test('sends visitors without a token straight to login', () => {
  render(<RootPage />);

  expect(getTestRouter().replace).toHaveBeenCalledWith('/login');
});

test('sends logged-in users to their websites', () => {
  localStorage.setItem('umami.auth', JSON.stringify('token'));

  render(<RootPage />);

  expect(getTestRouter().replace).toHaveBeenCalledWith('/websites');
});

test('sends logged-in users back to their last team', () => {
  localStorage.setItem('umami.auth', JSON.stringify('token'));
  setUserConfig(LAST_TEAM_CONFIG, 'team-1');

  render(<RootPage />);

  expect(getTestRouter().replace).toHaveBeenCalledWith('/teams/team-1/websites');
});

// Cloud auth doesn't use the local token, so a missing token must not force /login.
test('keeps the normal flow in cloud mode', () => {
  vi.stubEnv('cloudMode', '1');

  render(<RootPage />);

  expect(getTestRouter().replace).toHaveBeenCalledWith('/websites');
});
