import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { getTestRouter } from '@/test/navigation';
import { render, screen } from '@/test/render';
import { SessionReplaysDataTable } from './SessionReplaysDataTable';

vi.mock('@/components/hooks/useDateParameters', () => ({
  useDateParameters: () => ({ startAt: 1000, endAt: 2000, unit: 'day', timezone: 'UTC' }),
}));

test('replay paging is independent of the sessions list', async () => {
  const requests: URLSearchParams[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async url => {
    const params = new URL(String(url), window.location.href).searchParams;
    requests.push(params);
    const page = Number(params.get('page') || 1);
    return Response.json({
      count: 2,
      page,
      pageSize: 1,
      data: [{ id: `replay-${page}`, createdAt: '2026-01-01', duration: 1000, eventCount: 1 }],
    });
  });

  render(<SessionReplaysDataTable websiteId="abc" sessionId="def" />, {
    route: '/websites/abc/sessions?page=3&search=example&session=def',
  });

  expect(await screen.findByText('replay-1')).toBeInTheDocument();
  expect(requests[0].has('search')).toBe(false);
  expect(requests[0].get('startAt')).toBe('1000');

  const [, nextPage] = screen.getAllByRole('button', { name: '' });
  fireEvent.click(nextPage);
  expect(await screen.findByText('replay-2')).toBeInTheDocument();
  expect(getTestRouter().push).not.toHaveBeenCalled();
});
