import { Badge, Icon } from '@umami/react-zen';
import { Favicon } from '@/components/common/Favicon';
import Link from '@/components/common/Link';
import { Grid2x2, Link as LinkIcon } from '@/components/icons';
import type { BoardEntityType } from '@/lib/boards';
import styles from './BoardEntityBadge.module.css';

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
      className={styles.badge}
    >
      {type === 'website' ? (
        <Favicon domain={domain} width={14} height={14} className={styles.favicon} />
      ) : (
        <Icon size="xs">{type === 'pixel' ? <Grid2x2 /> : <LinkIcon />}</Icon>
      )}
      {name}
    </Badge>
  );
}
