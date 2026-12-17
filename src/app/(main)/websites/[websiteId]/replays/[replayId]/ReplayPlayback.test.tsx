import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ReplayPlayback } from './ReplayPlayback';

const mockUseConfig = vi.fn();
const mockUseWebsiteSessionQuery = vi.fn();

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    useConfig: () => mockUseConfig(),
    useMessages: () => ({
      t: (value: string) => value,
      labels: {
        actions: 'Actions',
        continue: 'Continue',
        previous: 'Previous',
        replay: 'Replay',
        saveReplay: 'Save replay',
      },
    }),
    useMobile: () => ({ isMobile: false }),
    useReplayQuery: () => ({
      data: { sessionId: 'session-1', events: [], eventCount: 4 },
      isLoading: false,
      error: undefined,
    }),
    useReplaySavedQuery: () => ({ data: { isSaved: false } }),
    useUpdateQuery: () => ({ mutate: vi.fn() }),
    useWebsiteSessionQuery: () => mockUseWebsiteSessionQuery(),
  };
});

vi.mock('@/components/common/Avatar', () => ({
  Avatar: () => <div>Avatar</div>,
}));

vi.mock('@/components/common/LoadingPanel', () => ({
  LoadingPanel: ({ children, data }: { children: React.ReactNode; data: unknown }) =>
    data ? <div>{children}</div> : null,
}));

vi.mock('@/app/(main)/websites/[websiteId]/sessions/SessionInfo', () => ({
  SessionInfo: () => <div>SessionInfo</div>,
}));

vi.mock('./ReplayPlayer', () => ({
  ReplayPlayer: () => <div>ReplayPlayer</div>,
}));

vi.mock('./ReplayDeleteButton', () => ({
  ReplayDeleteButton: () => <div data-test="replay-delete-button" />,
}));

beforeEach(() => {
  mockUseConfig.mockReset();
  mockUseWebsiteSessionQuery.mockReset();
});

function renderPlayback(route: string) {
  render(<ReplayPlayback websiteId="website-1" replayId="replay-1" />, { route });
}

test('shows the delete button when deletion is allowed', () => {
  mockUseConfig.mockReturnValue({ sessionDeletionEnabled: true });
  mockUseWebsiteSessionQuery.mockReturnValue({ data: { id: 'session-1', canDelete: true } });

  renderPlayback('/websites/website-1/replays/replay-1');

  expect(screen.getByTestId('replay-delete-button')).toBeInTheDocument();
});

test('hides the delete button when the user cannot delete', () => {
  mockUseConfig.mockReturnValue({ sessionDeletionEnabled: true });
  mockUseWebsiteSessionQuery.mockReturnValue({ data: { id: 'session-1', canDelete: false } });

  renderPlayback('/websites/website-1/replays/replay-1');

  expect(screen.queryByTestId('replay-delete-button')).not.toBeInTheDocument();
});

test('hides the delete button without relational storage', () => {
  mockUseConfig.mockReturnValue({ sessionDeletionEnabled: false });
  mockUseWebsiteSessionQuery.mockReturnValue({ data: { id: 'session-1', canDelete: true } });

  renderPlayback('/websites/website-1/replays/replay-1');

  expect(screen.queryByTestId('replay-delete-button')).not.toBeInTheDocument();
});

test('hides the delete button on share routes', () => {
  mockUseConfig.mockReturnValue({ sessionDeletionEnabled: true });
  mockUseWebsiteSessionQuery.mockReturnValue({ data: { id: 'session-1', canDelete: true } });

  renderPlayback('/share/slug/replays?replay=replay-1');

  expect(screen.queryByTestId('replay-delete-button')).not.toBeInTheDocument();
});
