import { within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { BOARD_ENTITY_TYPES, BOARD_TYPES } from '@/lib/boards';
import { render, screen } from '@/test/render';
import { getComponentDefinitions } from '../boardComponentRegistry';
import { BoardComponentPreview } from './BoardComponentPreview';
import { BoardComponentSelect } from './BoardComponentSelect';

vi.mock('@/components/input/WebsiteSelect', () => ({
  WebsiteSelect: ({
    websiteId,
    onChange,
  }: {
    websiteId?: string;
    onChange?: (id: string) => void;
  }) => (
    <button type="button" data-test="website-select" onClick={() => onChange?.('site-1')}>
      {websiteId || 'Select website'}
    </button>
  ),
}));

vi.mock('@/components/input/PixelSelect', () => ({
  PixelSelect: ({ pixelId, onChange }: { pixelId?: string; onChange?: (id: string) => void }) => (
    <button type="button" data-test="pixel-select" onClick={() => onChange?.('pixel-1')}>
      {pixelId || 'Select pixel'}
    </button>
  ),
}));

vi.mock('@/components/input/LinkSelect', () => ({
  LinkSelect: ({ linkId, onChange }: { linkId?: string; onChange?: (id: string) => void }) => (
    <button type="button" data-test="link-select" onClick={() => onChange?.('link-1')}>
      {linkId || 'Select link'}
    </button>
  ),
}));

vi.mock('@/components/metrics/WorldMap', () => ({
  WorldMap: ({ data }: { data?: unknown[] }) => (
    <div data-testid="mock-world-map">WorldMap ({data?.length ?? 0})</div>
  ),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('BoardComponentPreview', () => {
  test('renders every registered component with mock data and zero API queries', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    for (const def of getComponentDefinitions()) {
      const { unmount } = render(
        <BoardComponentPreview
          config={{ type: def.type, props: def.defaultProps }}
          title={def.name}
          description="Mock preview description"
          fallbackTitle={def.name}
          entityType={BOARD_ENTITY_TYPES.website}
        />,
      );

      expect(screen.getByRole('heading', { name: def.name })).toBeInTheDocument();
      expect(screen.getByText('Mock preview description')).toBeInTheDocument();
      expect(screen.queryByText('Sample data')).not.toBeInTheDocument();

      unmount();
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('renders EventProperties preview with DataTable and without an outer panel container', () => {
    const { container } = render(
      <BoardComponentPreview
        config={{ type: 'EventProperties', props: { limit: 10 } }}
        title="Event properties"
        fallbackTitle="Event properties"
        entityType={BOARD_ENTITY_TYPES.website}
      />,
    );

    const table = container.querySelector('[data-slot="table-container"]') as HTMLElement;
    expect(table).toBeInTheDocument();
    expect(table.parentElement).toHaveClass('items-start');
    // Surface is 'none', so no outer card container wraps the DataTable.
    expect(table.parentElement?.closest('.bg-card')).toBeNull();
    expect(within(table).getByText('Pro plan')).toBeInTheDocument();
    expect(within(table).getByText('37%')).toBeInTheDocument();
    expect(within(table).getByText('1.78k')).toBeInTheDocument();
  });

  test('renders 20 rows when limit is 20 for MetricsTable, UTM, and EventProperties previews', () => {
    for (const type of ['MetricsTable', 'UTM', 'EventProperties'] as const) {
      const { container, unmount } = render(
        <BoardComponentPreview
          config={{ type, props: { limit: 20 } }}
          title={type}
          fallbackTitle={type}
          entityType={BOARD_ENTITY_TYPES.website}
        />,
      );

      expect(container.querySelectorAll('tbody [data-slot="table-row"]')).toHaveLength(20);
      unmount();
    }
  });
});

describe('BoardComponentSelect', () => {
  test('filters components, updates live mock preview, and saves on a scoped website board without querying live preview data', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const onSelect = vi.fn();
    const onClose = vi.fn();

    const { user } = render(
      <BoardComponentSelect
        boardType={BOARD_TYPES.website}
        boardEntityType={BOARD_ENTITY_TYPES.website}
        boardEntityId="site-1"
        onSelect={onSelect}
        onClose={onClose}
      />,
    );

    // Scoped website boards do not render the open-board source selector bar.
    expect(screen.queryByTestId('website-select')).not.toBeInTheDocument();

    // Search narrows the component catalog.
    const searchInput = screen.getByPlaceholderText('Search');
    await user.type(searchInput, 'Metrics table');
    expect(screen.getByRole('button', { name: /^Metrics table/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /World map/i })).not.toBeInTheDocument();

    // Selecting a component renders the mock preview immediately.
    await user.click(screen.getByRole('button', { name: /^Metrics table/i }));
    expect(screen.getByRole('heading', { name: 'Metrics table' })).toBeInTheDocument();

    // Updating title and description updates the preview card live.
    const titleInput = screen.getByPlaceholderText('Metrics table');
    await user.clear(titleInput);
    await user.type(titleInput, 'Top pages');
    expect(screen.getByRole('heading', { name: 'Top pages' })).toBeInTheDocument();

    const descInput = screen.getByPlaceholderText('Add description');
    expect(descInput.tagName).toBe('TEXTAREA');
    await user.type(descInput, 'Most visited routes');
    expect(screen.getAllByText('Most visited routes').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSelect).toHaveBeenCalledWith({
      type: 'MetricsTable',
      title: 'Top pages',
      description: 'Most visited routes',
      props: { type: 'path', limit: 10 },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('allows adding a Text component on an open board without selecting a source first', async () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();

    const { user } = render(
      <BoardComponentSelect boardType={BOARD_TYPES.mixed} onSelect={onSelect} onClose={onClose} />,
    );

    await user.click(screen.getByRole('button', { name: /Free-form text content/i }));

    expect(screen.getByText('No source required')).toBeInTheDocument();

    const textarea = document.querySelector(
      'textarea:not([placeholder="Add description"])',
    ) as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();
    await user.type(textarea, 'Board notes');

    // Text appears in the live preview card.
    expect(screen.getAllByText('Board notes').length).toBeGreaterThanOrEqual(1);

    const saveButton = screen.getByRole('button', { name: 'Save' });
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);

    expect(onSelect).toHaveBeenCalledWith({
      type: 'TextBlock',
      title: 'Text',
      description: '',
      props: { text: 'Board notes' },
    });
  });

  test('preserves compatible component and normalizes metric type when switching source type on an open board', async () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();

    const { user } = render(
      <BoardComponentSelect
        boardType={BOARD_TYPES.mixed}
        initialConfig={{
          type: 'MetricsTable',
          entityType: BOARD_ENTITY_TYPES.website,
          entityId: 'site-1',
          title: 'Top paths',
          description: '',
          props: { type: 'path', limit: 10 },
        }}
        onSelect={onSelect}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Top paths' })).toBeInTheDocument();

    // Switch source type to Pixel via top segmented control.
    await user.click(screen.getByRole('button', { name: 'Pixel' }));

    // Compatible MetricsTable stays selected, pixel picker appears, Save waits for pixel selection.
    expect(screen.getByRole('button', { name: /Metrics table/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    // Select a pixel and save: metric type should normalize from 'path' to 'referrer'.
    await user.click(screen.getByTestId('pixel-select'));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSelect).toHaveBeenCalledWith({
      type: 'MetricsTable',
      entityType: BOARD_ENTITY_TYPES.pixel,
      entityId: 'pixel-1',
      title: 'Top paths',
      description: '',
      props: { type: 'referrer', limit: 10 },
    });
  });

  test('excludes Funnel and Goal on switchable website boards and allows saving without an active website', async () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();

    const { user } = render(
      <BoardComponentSelect
        boardType={BOARD_TYPES.website}
        boardEntityType={BOARD_ENTITY_TYPES.website}
        onSelect={onSelect}
        onClose={onClose}
      />,
    );

    expect(screen.queryByRole('button', { name: /^Funnel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Goal/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Metrics table/i }));

    const saveButton = screen.getByRole('button', { name: 'Save' });
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);

    expect(onSelect).toHaveBeenCalledWith({
      type: 'MetricsTable',
      title: 'Metrics table',
      description: '',
      props: { type: 'path', limit: 10 },
    });
  });

  test('pins a segment from a later page to a website metrics bar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        const page = Number(new URL(url, 'http://localhost').searchParams.get('page') || 1);
        const data =
          page === 1
            ? Array.from({ length: 20 }, (_, i) => ({ id: String(i), name: `Audience ${i}` }))
            : [{ id: 'segment-21', name: 'Readers' }];
        return { ok: true, json: async () => ({ data, page, pageSize: 20, count: 21 }) };
      }),
    );
    const onSelect = vi.fn();
    const { user } = render(
      <BoardComponentSelect boardType={BOARD_TYPES.mixed} onSelect={onSelect} onClose={vi.fn()} />,
    );

    await user.click(screen.getByTestId('website-select'));
    await user.click(screen.getByRole('button', { name: /^Metrics bar/i }));
    await user.click(await screen.findByText('None'));
    await user.click(await screen.findByText('Readers'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        entityId: 'site-1',
        props: { segmentId: 'segment-21' },
      }),
    );
  });

  test('renders standard field labels and shows empty saved-goal message inside the SearchSelect menu', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [] }),
      }),
    );

    const { user } = render(
      <BoardComponentSelect boardType={BOARD_TYPES.mixed} onSelect={vi.fn()} onClose={vi.fn()} />,
    );

    await user.click(screen.getByTestId('website-select'));
    await user.click(screen.getByRole('button', { name: /^Goal/i }));

    // Config fields and Title/Description use standard FieldLabel
    expect(screen.getByText('Saved goal')).toHaveAttribute('data-slot', 'field-label');
    expect(screen.getByText('Title')).toHaveAttribute('data-slot', 'field-label');
    expect(screen.getByText('Description')).toHaveAttribute('data-slot', 'field-label');

    // Empty message is not rendered outside the dropdown
    expect(screen.queryByText('No saved items found.')).not.toBeInTheDocument();
    expect(screen.queryByText('No results found.')).not.toBeInTheDocument();

    // Opening the SearchSelect menu shows the empty message inside the menu
    await user.click(screen.getByText('Select'));
    expect(await screen.findByText('No results found.')).toBeInTheDocument();
  });

  test('switches Metrics table row count via the Rows segmented control', async () => {
    const onSelect = vi.fn();

    const { user } = render(
      <BoardComponentSelect
        boardType={BOARD_TYPES.website}
        boardEntityType={BOARD_ENTITY_TYPES.website}
        boardEntityId="site-1"
        onSelect={onSelect}
        onClose={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /^Metrics table/i }));

    expect(screen.getByRole('button', { name: '10' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: '20' }));
    expect(screen.getByRole('button', { name: '20' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSelect).toHaveBeenCalledWith({
      type: 'MetricsTable',
      title: 'Metrics table',
      description: '',
      props: { type: 'path', limit: '20' },
    });
  });
});
