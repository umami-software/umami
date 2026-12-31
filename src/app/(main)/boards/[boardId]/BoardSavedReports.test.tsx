import { beforeEach, describe, expect, test, vi } from 'vitest';
import { BoardFunnel } from '@/app/(main)/websites/[websiteId]/(reports)/funnels/BoardFunnel';
import { BoardGoal } from '@/app/(main)/websites/[websiteId]/(reports)/goals/BoardGoal';
import { render, screen } from '@/test/render';

const query = vi.hoisted(() => ({ result: {} as any }));

vi.mock('@/components/hooks/queries/useSavedDefinitionsQuery', () => ({
  useFunnelDefinitionQuery: () => query.result,
  useGoalDefinitionQuery: () => query.result,
}));

function setError(status: number) {
  query.result = {
    data: undefined,
    isLoading: false,
    isFetching: false,
    error: Object.assign(new Error('failed'), { status }),
  };
}

describe.each([
  ['Funnel', BoardFunnel],
  ['Goal', BoardGoal],
])('Board %s', (name, Component) => {
  beforeEach(() => {
    query.result = {};
  });

  test('explains that the saved report is unavailable after switching websites', () => {
    setError(404);
    render(<Component websiteId="website-2" reportId="report-1" />);
    expect(screen.getByText(`${name} unavailable`)).toBeInTheDocument();
    expect(screen.queryByText('Something went wrong.')).toBeNull();
  });

  test('still reports real failures as errors', () => {
    setError(500);
    render(<Component websiteId="website-1" reportId="report-1" />);
    expect(screen.queryByText(`${name} unavailable`)).toBeNull();
    expect(screen.getByText('Something went wrong.')).toBeInTheDocument();
  });
});
