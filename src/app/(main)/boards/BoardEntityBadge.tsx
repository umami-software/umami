import { Badge, Icon } from '@umami/react-zen';
import { Favicon } from '@/components/common/Favicon';
import Link from '@/components/common/Link';
import { Grid2x2, Link as LinkIcon } from '@/components/icons';
import type { BoardEntityType } from '@/lib/boards';

export function BoardEntityBadge({
  type,
  name,
  domain,
  href,
}: {
  type: BoardEntityType;
  name: string;
  domain?: string;
  href?: string;
}) {
  return (
    <Badge
      render={href ? <Link href={href} /> : undefined}
      variant="outline"
      className="h-6 shrink-0 gap-1.5 bg-foreground/5 px-2.5 text-xs font-medium text-muted-foreground [a]:hover:text-foreground"
    >
      {type === 'website' ? (
        <Favicon domain={domain} width={14} height={14} className="shrink-0 rounded-xs" />
      ) : (
        <Icon size="xs">{type === 'pixel' ? <Grid2x2 /> : <LinkIcon />}</Icon>
      )}
      {name}
    </Badge>
  );
}
