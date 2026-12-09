import type { CSSProperties } from 'react';
import { useMobile } from '@/components/hooks';

/** The height of the panel holding the filters, on desktop. */
export const FILTER_PANEL_HEIGHT = 'min(480px, 50dvh)';

/**
 * The layout shared by the filter, segment and cohort forms, so their dialogs look and behave the
 * same. On desktop the form is 800px wide and the panel holding the filters has a fixed height,
 * so adding a filter or switching tabs doesn't resize the dialog; the field list and the filters
 * each scroll inside the panel. On mobile the dialog is full screen and the panel fills it.
 *
 * Put the filters straight into the panel, without a scroll area or a form field wrapped around
 * them, or they can't scroll on their own.
 *
 * A form with fields above the panel passes a shorter `panelHeight`, so the dialog still fits on
 * screen instead of scrolling as a whole.
 */
export function useFilterFormLayout({ panelHeight = FILTER_PANEL_HEIGHT } = {}) {
  const { isMobile } = useMobile();

  const formStyle: CSSProperties = {
    width: isMobile ? 'auto' : '800px',
    flex: 1,
    minHeight: 0,
  };

  const panelStyle: CSSProperties = {
    display: 'grid',
    // The grid row stretches the content (including a loading state) to fill the panel.
    gridTemplateRows: 'minmax(0, 1fr)',
    minHeight: 0,
    // A tab panel is `flex-1`, whose zero flex-basis would override the height.
    ...(isMobile ? { flex: 1 } : { flex: 'none', height: panelHeight }),
  };

  return { formStyle, panelStyle };
}
