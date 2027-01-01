import { Button, Tooltip, TooltipContent, TooltipTrigger } from '@umami/react-zen';
import type { ComponentProps, ReactNode } from 'react';
import Link from '@/components/common/Link';
import { useLocale } from '@/components/hooks';

export interface LinkButtonProps extends ComponentProps<typeof Button> {
  href: string;
  target?: string;
  scroll?: boolean;
  prefetch?: boolean;
  asAnchor?: boolean;
  tooltip?: ReactNode;
  children?: ReactNode;
}

export function LinkButton({
  href,
  variant = 'outline',
  scroll = true,
  target,
  prefetch,
  children,
  asAnchor,
  tooltip,
  ...props
}: LinkButtonProps) {
  const { dir } = useLocale();

  const linkElement = asAnchor ? (
    <a href={href} target={target}>
      {children}
    </a>
  ) : (
    <Link href={href} dir={dir} scroll={scroll} target={target} prefetch={prefetch}>
      {children}
    </Link>
  );

  const button = <Button {...props} variant={variant} render={linkElement} />;

  if (!tooltip) {
    return button;
  }

  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}
