import { Grid } from '@umami/react-zen';

/**
 * The standard space between panels and between sections, in both directions, so a heading or
 * its tabs never run into the section beside or below it.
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
  className?: string;
  children?: any;
}) {
  const { layout = 'two', children, ...otherProps } = props;
  return (
    <Grid gap={SECTION_GAP} {...LAYOUTS[layout]} {...otherProps}>
      {children}
    </Grid>
  );
}
