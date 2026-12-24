import { describe, expect, test, vi } from 'vitest';
import { labels, messages } from '@/components/messages';
import { SHARE_GROUPS } from '@/lib/share-sections';
import { render, screen, waitFor } from '@/test/render';
import { ShareEditForm } from './ShareEditForm';

const mockPost = vi.fn();
const mockGet = vi.fn();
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

describe('ShareEditForm', () => {
  test('renders skeleton while loading an existing share', () => {
    mockGet.mockReturnValueOnce(new Promise(() => {}));

    const { container } = render(<ShareEditForm shareId="share-1" />);

    expect(container.querySelector('[data-test="share-edit-form-skeleton"]')).toBeInTheDocument();
  });

  test('renders settings rows, pages header, and all sections', () => {
    render(<ShareEditForm websiteId="website-1" />);

    expect(screen.getByLabelText(labels.name)).toBeInTheDocument();
    expect(screen.getByText(labels.theme)).toBeInTheDocument();
    expect(screen.getByText(messages.shareThemeDescription)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: labels.filters })).toBeInTheDocument();
    expect(screen.getByText(messages.shareFiltersDescription)).toBeInTheDocument();
    expect(screen.getByText(labels.pages)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: labels.selectAll })).toBeInTheDocument();

    for (const section of SHARE_GROUPS) {
      expect(screen.getByText(labels[section.section])).toBeInTheDocument();
    }
  });

  test('editing a sparse share keeps omitted sections disabled', async () => {
    mockGet.mockResolvedValueOnce({
      name: 'Goals only',
      slug: 'slug',
      parameters: { goals: true },
    });
    render(<ShareEditForm shareId="share-1" />);
    expect(await screen.findByRole('checkbox', { name: labels.goals })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: labels.overview })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: labels.events })).not.toBeChecked();
  });

  test('toggles all pages between Select all and Clear all', async () => {
    const { user } = render(<ShareEditForm websiteId="website-1" />);

    await user.type(screen.getByLabelText(labels.name), 'Public dashboard');

    const saveButton = screen.getByRole('button', { name: labels.save });
    expect(saveButton).toBeEnabled();

    await user.click(screen.getByRole('button', { name: labels.selectAll }));
    expect(screen.getByRole('button', { name: labels.clearAll })).toBeInTheDocument();

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(14);
    for (const checkbox of checkboxes) {
      expect(checkbox).toBeChecked();
    }

    await user.click(screen.getByRole('button', { name: labels.clearAll }));
    expect(screen.getByRole('button', { name: labels.selectAll })).toBeInTheDocument();
    expect(saveButton).toBeDisabled();

    for (const checkbox of checkboxes) {
      expect(checkbox).not.toBeChecked();
    }
  });

  test('submits selected name, theme, filters, and pages', async () => {
    mockPost.mockResolvedValueOnce({});
    const onSave = vi.fn();
    const onClose = vi.fn();

    const { user } = render(
      <ShareEditForm websiteId="website-1" onSave={onSave} onClose={onClose} />,
    );

    await user.type(screen.getByLabelText(labels.name), 'Client report');
    await user.click(screen.getByRole('button', { name: labels.dark }));
    await user.click(screen.getByRole('switch', { name: labels.filters }));
    await user.click(screen.getByRole('checkbox', { name: labels.realtime }));
    await user.click(screen.getByRole('button', { name: labels.save }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith('/websites/website-1/shares', {
        name: 'Client report',
        parameters: expect.objectContaining({
          overview: true,
          events: true,
          realtime: true,
          performance: false,
          allowFilter: false,
          theme: 'dark',
        }),
      });
    });

    expect(mockTouch).toHaveBeenCalledWith('shares');
    expect(onSave).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});
