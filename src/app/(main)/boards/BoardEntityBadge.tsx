import { Badge, Icon } from '@umami/react-zen';
import { Favicon } from '@/components/common/Favicon';
import { Grid2x2, Link } from '@/components/icons';
import type { BoardEntityType } from '@/lib/boards';

export function BoardEntityBadge({
  type,
  name,
  domain,
}: {
  type: BoardEntityType;
  name: string;
  domain?: string;
}) {
  return (
    <Badge
      variant="outline"
      className="h-6 shrink-0 gap-1.5 bg-foreground/5 px-2.5 text-xs font-medium text-muted-foreground"
    >
      {type === 'website' ? (
        <Favicon domain={domain} width={14} height={14} className="shrink-0 rounded-xs" />
      ) : (
        <Icon size="xs">{type === 'pixel' ? <Grid2x2 /> : <Link />}</Icon>
      )}
      {name}
    </Badge>
  );
}
