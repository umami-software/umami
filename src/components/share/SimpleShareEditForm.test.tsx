import { describe, expect, test, vi } from 'vitest';
import { labels, messages } from '@/components/messages';
import { render } from '@/test/render';
import { SimpleShareEditForm } from './SimpleShareEditForm';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockTouch = vi.fn();

vi.mock('@/components/hooks', () => ({
  useApi: () => ({ get: mockGet, post: mockPost }),
  useConfig: () => ({ cloudMode: false }),
  useMessages: () => ({
    t: (value: string) => value,
    labels,
    messages,
    getErrorMessage: () => null,
  }),
  useModified: () => ({
    touch: mockTouch,
    modified: 0,
  }),
}));

describe('SimpleShareEditForm', () => {
  test('renders skeleton while loading share details', () => {
    mockGet.mockReturnValueOnce(new Promise(() => {}));

    const { container } = render(<SimpleShareEditForm shareId="share-1" entityType="website" />);

    expect(
      container.querySelector('[data-test="simple-share-edit-form-skeleton"]'),
    ).toBeInTheDocument();
  });
});
