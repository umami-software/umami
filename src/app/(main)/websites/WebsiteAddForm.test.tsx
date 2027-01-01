import { beforeEach, describe, expect, test, vi } from 'vitest';
import { labels, messages } from '@/components/messages';
import { render, screen, waitFor } from '@/test/render';
import { WebsiteAddForm } from './WebsiteAddForm';

const mutateAsync = vi.fn();

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({ t: (value: string) => value, labels, messages }),
  useUpdateQuery: () => ({ mutateAsync, error: null, isPending: false }),
}));

beforeEach(() => {
  mutateAsync.mockReset();
  mutateAsync.mockResolvedValue({ id: 'website-1' });
});

describe('WebsiteAddForm', () => {
  test.each(['bücher.example', 'xn--bcher-kva.example', 'example.com'])(
    'accepts %s',
    async domain => {
      const { user } = render(<WebsiteAddForm />);

      await user.type(screen.getByLabelText(labels.name), 'Site');
      await user.type(screen.getByLabelText(labels.domain), domain);
      await user.click(screen.getByTestId('button-submit'));

      await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ name: 'Site', domain }));
    },
  );

  test.each(['https://bücher.example', 'bücher.example/path'])('rejects %s', async domain => {
    const { user } = render(<WebsiteAddForm />);

    await user.type(screen.getByLabelText(labels.name), 'Site');
    await user.type(screen.getByLabelText(labels.domain), domain);
    await user.click(screen.getByTestId('button-submit'));

    expect(await screen.findByText(messages.invalidDomain)).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });
});
