import { beforeEach, describe, expect, test, vi } from 'vitest';
import { labels, messages } from '@/components/messages';
import { render, screen, waitFor } from '@/test/render';
import { WebsiteEditForm } from './WebsiteEditForm';

const mutateAsync = vi.fn();
let website: { id: string; name: string; domain: string };

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (value: string) => value,
    labels,
    messages,
    getErrorMessage: () => undefined,
  }),
  useUpdateQuery: () => ({ mutateAsync, error: null, touch: vi.fn(), toast: vi.fn() }),
  useWebsite: () => website,
}));

beforeEach(() => {
  mutateAsync.mockReset();
  mutateAsync.mockResolvedValue({});
});

describe('WebsiteEditForm', () => {
  test.each([
    ['xn--bcher-kva.example', 'bücher.example'],
    ['example.com', 'example.com'],
    // Saving the decoded form would change the stored domain
    ['xn--BCHER-kva.example', 'xn--BCHER-kva.example'],
  ])('shows stored domain %s as %s', (domain, expected) => {
    website = { id: 'website-1', name: 'Site', domain };
    render(<WebsiteEditForm websiteId="website-1" />);

    expect(screen.getByLabelText(labels.domain)).toHaveValue(expected);
  });

  test('saves a Unicode domain', async () => {
    website = { id: 'website-1', name: 'Site', domain: 'example.com' };
    const { user } = render(<WebsiteEditForm websiteId="website-1" />);

    const input = screen.getByLabelText(labels.domain);
    await user.clear(input);
    await user.type(input, 'bücher.example');
    await user.click(screen.getByTestId('button-submit'));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ domain: 'bücher.example' }),
        expect.anything(),
      ),
    );
  });
});
