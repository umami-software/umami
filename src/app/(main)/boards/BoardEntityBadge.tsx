import { Icon, Row, Text } from '@umami/react-zen';
import Link from 'next/link';
import { Favicon } from '@/components/common/Favicon';
import { useNavigation } from '@/components/hooks';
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
  const { renderUrl, pathname } = useNavigation();
  const isSharePage = pathname.startsWith('/share');

  const badge = (
    <Row padding borderRadius="full" backgroundColor="surface" border gap="2" alignItems="center">
      <Icon>
        {type === 'pixel' ? (
          <Grid2x2 />
        ) : type === 'link' ? (
          <LinkIcon />
        ) : (
          <Favicon domain={domain} />
        )}
      </Icon>
      <Text size="sm">{name}</Text>
    </Row>
  );

  if (href && !isSharePage) {
    return <Link href={renderUrl(href)}>{badge}</Link>;
  }

  return badge;
}
