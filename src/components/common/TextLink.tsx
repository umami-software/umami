import { cn } from '@umami/react-zen';
import Link, { type LinkProps } from '@/components/common/Link';

/**
 * Text that links somewhere: always underlined so it reads as clickable, and the underline darkens
 * on hover. Use it for a link in a table cell or a sentence, such as the name in a list's first
 * column. A link styled as a button is a LinkButton.
 */
export const TEXT_LINK_CLASS =
  'underline decoration-muted-foreground/50 underline-offset-4 transition-colors hover:decoration-foreground';

export function TextLink({ className, ...props }: LinkProps) {
  return <Link {...props} className={cn(TEXT_LINK_CLASS, className)} />;
}
