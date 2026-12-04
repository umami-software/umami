import { useMutation, useQuery } from '@tanstack/react-query';
import { act } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { type Config, ConfigContext } from '@/components/hooks/useConfig';
import { render, screen, waitFor, within } from '@/test/render';
import { BoardEditPage } from './edit/BoardEditPage';

const { get, post, del } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  del: vi.fn(),
}));

vi.mock('@/components/hooks/useApi', () => ({
  useApi: () => ({ get, post, del, useQuery, useMutation }),
}));

const boardId = '11111111-1111-1111-1111-111111111111';
const teamId = '22222222-2222-2222-2222-222222222222';
const routeTeamId = '33333333-3333-3333-3333-333333333333';
const board = {
  id: boardId,
  teamId,
  name: 'Campaign board',
  description: '',
  type: 'mixed',
  parameters: { rows: [] },
};
const share = { id: 'share-1', name: 'Campaign', slug: 'campaign', parameters: {} };
const config = { cloudMode: false } as Config;

function EditPage() {
  return (
    <ConfigContext.Provider value={config}>
      <BoardEditPage boardId={boardId} />
    </ConfigContext.Provider>
  );
}

beforeEach(() => {
  vi.stubEnv('basePath', '');
  get.mockReset().mockImplementation(async path => {
    if (path === `/boards/${boardId}`) return board;
    if (path === `/boards/${boardId}/shares`) return { data: [share] };
    if (path === `/teams/${teamId}`) return { id: teamId, publicUrl: 'https://public.example' };
    if (path === '/share/id/share-1') return share;
    throw new Error(`Unexpected request: ${path}`);
  });
  post.mockReset();
  del.mockReset();
});

afterEach(() => vi.unstubAllEnvs());

test('the board edit page loads and edits shares without a BoardProvider', async () => {
  let resolveBoard!: (value: typeof board) => void;
  const boardRequest = new Promise(resolve => {
    resolveBoard = resolve;
  });
  const getResponse = get.getMockImplementation();
  get.mockImplementation((path, ...args) =>
    path === `/boards/${boardId}` ? boardRequest : getResponse(path, ...args),
  );
  const { user } = render(<EditPage />, {
    route: `/teams/${routeTeamId}/boards/${boardId}/edit`,
  });

  await waitFor(() => expect(get).toHaveBeenCalledWith(`/boards/${boardId}`));
  expect(screen.queryByRole('heading', { name: 'Share' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy URL' })).not.toBeInTheDocument();

  await act(async () => resolveBoard(board));
  expect(await screen.findByRole('heading', { name: 'Share' })).toBeInTheDocument();

  const url = 'https://public.example/share/campaign';
  expect(await screen.findByRole('link', { name: url })).toHaveAttribute('href', url);
  await user.click(screen.getByRole('button', { name: 'Copy URL' }));
  expect(await navigator.clipboard.readText()).toBe(url);

  await user.click(screen.getByRole('button', { name: 'Edit' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Share' }));
  expect(await dialog.findByRole('textbox', { name: 'Share URL' })).toHaveValue(url);
  expect(get).toHaveBeenCalledWith(`/teams/${teamId}`);
  expect(get).not.toHaveBeenCalledWith(`/teams/${routeTeamId}`);
  expect(get.mock.calls.filter(([path]) => path === `/boards/${boardId}`)).toHaveLength(1);
  expect(post).not.toHaveBeenCalled();
  expect(del).not.toHaveBeenCalled();
});

test('a failed board lookup shows an error instead of leaving shares loading indefinitely', async () => {
  const getResponse = get.getMockImplementation();
  get.mockImplementation((path, ...args) =>
    path === `/boards/${boardId}`
      ? Promise.reject(new Error('Board unavailable'))
      : getResponse(path, ...args),
  );
  render(<EditPage />, { route: `/boards/${boardId}/edit` });

  expect(await screen.findByText('Something went wrong.')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Share' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy URL' })).not.toBeInTheDocument();
  expect(get.mock.calls.some(([path]) => path.startsWith('/teams/'))).toBe(false);
  expect(post).not.toHaveBeenCalled();
});
