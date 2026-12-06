import { Grid } from '@umami/react-zen';

/**
 * The space above a section whose heading sits over its panel: twice the 12px between panels, so
 * the heading reads as the start of its section rather than the end of the one above it.
 */
export const SECTION_GAP = '6';

const LAYOUTS = {
  one: { columns: '1fr' },
  two: {
    columns: {
      base: '1fr',
      md: 'repeat(auto-fill, minmax(560px, 1fr))',
    },
  },
  three: {
    columns: {
      base: '1fr',
      md: 'repeat(auto-fill, minmax(360px, 1fr))',
    },
  },
  'one-two': { columns: { base: '1fr', md: 'repeat(3, 1fr)' } },
  'two-one': { columns: { base: '1fr', md: 'repeat(3, 1fr)' } },
};

export function GridRow(props: {
  layout?: 'one' | 'two' | 'three' | 'one-two' | 'two-one' | 'compare';
  /** Each item has a heading above its panel. Stacked on narrow screens, they get SECTION_GAP. */
  sections?: boolean;
  className?: string;
  children?: any;
}) {
  const { layout = 'two', sections, children, ...otherProps } = props;
  return (
    <Grid gap="3" gapY={sections ? SECTION_GAP : undefined} {...LAYOUTS[layout]} {...otherProps}>
      {children}
    </Grid>
  );
}
