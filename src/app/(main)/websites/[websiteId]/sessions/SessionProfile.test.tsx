import { useState } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ShareContext } from '@/app/share/ShareProvider';
import { ENTITY_TYPE } from '@/lib/constants';
import { setSessions, useSessions } from '@/store/sessions';
import { render, screen, userEvent } from '@/test/render';
import { SessionProfile } from './SessionProfile';

const mockUseConfig = vi.fn();
const mockUseWebsiteSessionQuery = vi.fn();
const mockUseSessionDataQuery = vi.fn();
const mockRouter = { replace: vi.fn() };
let mockQuery: Record<string, string> = {};

beforeEach(() => {
  mockRouter.replace.mockClear();
  mockQuery = {};
  useSessions.setState({ websiteId: undefined, sessions: [] });
});

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    useConfig: () => mockUseConfig(),
    useFormat: () => ({
      formatValue: (value: string, type: string) => {
        if (type === 'country' && value === 'CN') return 'China';
        if (type === 'browser' && value === 'chrome') return 'Chrome';
        if (type === 'os' && value === 'Windows 10') return 'Windows 10';
        return value;
      },
    }),
    useMessages: () => ({
      t: (value: string) => value,
      labels: {
        activity: 'Activity',
        properties: 'Properties',
        replays: 'Replays',
        copy: 'Copy',
        close: 'Close',
        previous: 'Previous',
        next: 'Next',
        session: 'Session',
      },
    }),
    useMobile: () => ({ isMobile: false }),
    useNavigation: () => ({
      router: mockRouter,
      query: mockQuery,
      updateParams: (params: Record<string, string>) => `?${new URLSearchParams(params)}`,
    }),
    useSessionDataQuery: () => mockUseSessionDataQuery(),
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

vi.mock('./SessionActivity', () => ({
  SessionActivitySkeleton: () => <div>SessionActivitySkeleton</div>,
  SessionActivity: () => <div>SessionActivity</div>,
}));

vi.mock('./SessionDeleteButton', () => ({
  SessionDeleteButton: () => <div data-test="session-delete-button" />,
}));

vi.mock('./SessionData', () => ({
  SessionData: () => <div>SessionData</div>,
}));

vi.mock('./SessionInfo', () => ({
  SessionInfo: () => <div>SessionInfo</div>,
}));

vi.mock('./SessionReplaysDataTable', () => ({
  SessionReplaysDataTable: () => {
    const [isOpen, setIsOpen] = useState(false);

    return (
      <div>
        <button type="button" onClick={() => setIsOpen(true)}>
          Play replay
        </button>
        {isOpen && <div>Open replay</div>}
      </div>
    );
  },
}));

vi.mock('./SessionStats', () => ({
  SessionStats: () => <div>SessionStats</div>,
}));

function createSessionQueryResult(canDelete: boolean, overrides: Record<string, unknown> = {}) {
  return {
    data: {
      id: 'session-1',
      canDelete,
      firstAt: new Date('2026-07-24T00:00:00.000Z'),
      lastAt: new Date('2026-07-24T00:05:00.000Z'),
      distinctId: 'distinct-1',
      views: 3,
      events: 2,
      city: 'Hangzhou',
      country: 'CN',
      browser: 'chrome',
      os: 'Windows 10',
      ...overrides,
    },
    isLoading: false,
    error: undefined,
  };
}

test('hides the delete button on share routes', () => {
  mockUseConfig.mockReturnValue({ sessionDeletionEnabled: true });
  mockUseWebsiteSessionQuery.mockReturnValue(createSessionQueryResult(true));
  mockUseSessionDataQuery.mockReturnValue({ data: [] });

  render(
    <ShareContext.Provider
      value={{
        slug: 'slug',
        shareId: 'share-1',
        shareType: ENTITY_TYPE.website,
        token: 'token',
        parameters: { sessions: true },
      }}
    >
      <SessionProfile websiteId="website-1" sessionId="session-1" onClose={() => null} />
    </ShareContext.Provider>,
    {
      route: '/share/slug/sessions?session=session-1',
    },
  );

  expect(screen.queryByTestId('session-delete-button')).not.toBeInTheDocument();
});

test('shows the delete button on regular website routes when deletion is allowed', () => {
  mockUseConfig.mockReturnValue({ sessionDeletionEnabled: true });
  mockUseWebsiteSessionQuery.mockReturnValue(createSessionQueryResult(true));
  mockUseSessionDataQuery.mockReturnValue({ data: [] });

  render(<SessionProfile websiteId="website-1" sessionId="session-1" onClose={() => null} />, {
    route: '/websites/website-1/sessions?session=session-1',
  });

  expect(screen.getByTestId('session-delete-button')).toBeInTheDocument();
});

test('shows the session id as the header title, the summary subtitle, and shows tab counts', () => {
  mockUseConfig.mockReturnValue({ sessionDeletionEnabled: false });
  mockUseWebsiteSessionQuery.mockReturnValue(createSessionQueryResult(false));
  mockUseSessionDataQuery.mockReturnValue({ data: [{ dataKey: 'plan' }, { dataKey: 'role' }] });

  render(<SessionProfile websiteId="website-1" sessionId="session-1" />, {
    route: '/websites/website-1/sessions/session-1',
  });

  expect(screen.getByText('session-1')).toHaveAttribute('title', 'session-1');
  // The distinct id lives in the session section (SessionInfo), not the header.
  expect(screen.queryByText('distinct-1')).not.toBeInTheDocument();
  expect(screen.getByText('Hangzhou, China · Chrome · Windows 10')).toBeInTheDocument();
  expect(screen.getByText('5')).toBeInTheDocument();
  expect(screen.getByText('2')).toBeInTheDocument();
});

describe('session navigation', () => {
  beforeEach(() => {
    mockUseConfig.mockReturnValue({ sessionDeletionEnabled: false });
    mockUseWebsiteSessionQuery.mockReturnValue(createSessionQueryResult(false));
    mockUseSessionDataQuery.mockReturnValue({ data: [] });
    setSessions('website-1', [{ id: 'session-1' }, { id: 'session-2' }, { id: 'session-3' }]);
  });

  test('navigates to the adjacent session pages with the buttons', async () => {
    const user = userEvent.setup();
    render(<SessionProfile websiteId="website-1" sessionId="session-2" />);

    expect(screen.getByText('2 / 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Previous session' }));
    expect(mockRouter.replace).toHaveBeenLastCalledWith('/websites/website-1/sessions/session-1', {
      scroll: false,
    });

    await user.click(screen.getByRole('button', { name: 'Next session' }));
    expect(mockRouter.replace).toHaveBeenLastCalledWith('/websites/website-1/sessions/session-3', {
      scroll: false,
    });
  });

  test('updates the session query param when opened from the sessions list', async () => {
    mockQuery = { session: 'session-2' };
    const user = userEvent.setup();
    render(<SessionProfile websiteId="website-1" sessionId="session-2" />);

    await user.click(screen.getByRole('button', { name: 'Next session' }));

    expect(mockRouter.replace).toHaveBeenCalledExactlyOnceWith('?session=session-3', {
      scroll: false,
    });
  });

  test.each([
    ['session-1', 'Previous session', 'Next session', '{ArrowLeft}'],
    ['session-3', 'Next session', 'Previous session', '{ArrowRight}'],
  ])('disables navigation past the end at %s', async (sessionId, disabled, enabled, key) => {
    const user = userEvent.setup();
    render(<SessionProfile websiteId="website-1" sessionId={sessionId} />);

    expect(screen.getByRole('button', { name: disabled })).toBeDisabled();
    expect(screen.getByRole('button', { name: enabled })).toBeEnabled();

    await user.keyboard(key);
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  test('navigates with arrow keys except while typing in an input', async () => {
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="Search" />
        <SessionProfile websiteId="website-1" sessionId="session-2" />
      </>,
    );

    await user.type(screen.getByLabelText('Search'), 'a{ArrowLeft}{ArrowRight}');
    expect(mockRouter.replace).not.toHaveBeenCalled();

    await user.click(document.body);
    await user.keyboard('{ArrowLeft}');
    expect(mockRouter.replace).toHaveBeenLastCalledWith('/websites/website-1/sessions/session-1', {
      scroll: false,
    });

    await user.keyboard('{ArrowRight}');
    expect(mockRouter.replace).toHaveBeenLastCalledWith('/websites/website-1/sessions/session-3', {
      scroll: false,
    });
  });

  test('keeps navigation available while the next session loads', async () => {
    mockUseWebsiteSessionQuery.mockReturnValue({ data: undefined, isLoading: true, error: null });
    const user = userEvent.setup();
    render(<SessionProfile websiteId="website-1" sessionId="session-2" />);

    expect(screen.getByText('2 / 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next session' }));
    expect(mockRouter.replace).toHaveBeenCalledExactlyOnceWith(
      '/websites/website-1/sessions/session-3',
      { scroll: false },
    );
  });

  test('leaves arrow keys to the tabs when a tab is focused', async () => {
    const user = userEvent.setup();
    render(<SessionProfile websiteId="website-1" sessionId="session-2" />);

    await user.click(screen.getByRole('tab', { name: /Activity/ }));
    await user.keyboard('{ArrowRight}');

    expect(screen.getByRole('tab', { name: /Properties/ })).toHaveFocus();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  test('closes the open replay when the session changes', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<SessionProfile websiteId="website-1" sessionId="session-1" />);

    await user.click(screen.getByRole('tab', { name: 'Replays' }));
    await user.click(screen.getByRole('button', { name: 'Play replay' }));
    expect(screen.getByText('Open replay')).toBeInTheDocument();

    rerender(<SessionProfile websiteId="website-1" sessionId="session-2" />);

    expect(screen.getByRole('button', { name: 'Play replay' })).toBeInTheDocument();
    expect(screen.queryByText('Open replay')).not.toBeInTheDocument();
  });
});
