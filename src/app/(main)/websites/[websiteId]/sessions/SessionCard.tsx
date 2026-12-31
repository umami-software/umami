import { Column, Row, Skeleton, Text } from '@umami/react-zen';
import type { ReactNode } from 'react';
import cardStyles from '@/app/(main)/websites/LinkedCard.module.css';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { Panel } from '@/components/common/Panel';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages } from '@/components/hooks';
import { formatLongNumber } from '@/lib/format';
import { SessionAvatar } from './SessionAvatar';
import avatarStyles from './SessionAvatar.module.css';

const AVATAR_SIZE = 96;
const BANNER_HEIGHT = 84;

export interface SessionCardProps {
  session: {
    id: string;
    visits?: number | string;
    views?: number | string;
    events?: number | string;
    country?: string;
    city?: string;
    browser?: string;
    os?: string;
    device?: string;
    createdAt?: string;
  };
  href: string;
  /** Opening the session in place (a modal) keeps the scroll position. */
  scroll?: boolean;
}

/**
 * A session profile as a card: a light gray banner, a large centered avatar
 * overlapping it, where they are, what they used, and how much they did. The whole card links to
 * the session.
 */
export function SessionCard({ session, href, scroll }: SessionCardProps) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  const country = formatValue(session.country, 'country');
  const location = session.city ? `${session.city}, ${country}` : country;

  return (
    <Panel overflow="hidden" className={cardStyles.activity} paddingX="0" paddingY="0" gap="0">
      <SessionCardBanner />

      <Column alignItems="center" paddingX="5" gap="3" style={{ marginTop: -AVATAR_SIZE / 2 }}>
        <SessionAvatar seed={session.id} size={AVATAR_SIZE} className={cardStyles.avatar} />

        <Column alignItems="center" gap="1" minWidth="0" width="100%" textAlign="center">
          <Link
            href={href}
            scroll={scroll}
            aria-label={`${t(labels.session)}: ${location}`}
            className={cardStyles.link}
          >
            <Row alignItems="center" justifyContent="center" minWidth="0">
              <TypeIcon type="country" value={session.country ?? ''}>
                <Text weight="semibold" truncate title={location} lineHeight="snug">
                  {location}
                </Text>
              </TypeIcon>
            </Row>
          </Link>
          {session.createdAt && (
            <div
              style={{
                fontSize: 'var(--font-size-xs)',
                lineHeight: 'var(--font-leading-xs)',
                color: 'var(--text-muted)',
              }}
            >
              <DateDistance date={new Date(session.createdAt)} />
            </div>
          )}
        </Column>

        <Row justifyContent="center" gap="2" wrap="wrap" width="100%" paddingBottom="1">
          <SessionCardChip>
            <TypeIcon type="browser" value={session.browser ?? ''}>
              {formatValue(session.browser, 'browser')}
            </TypeIcon>
          </SessionCardChip>
          <SessionCardChip>
            <TypeIcon type="os" value={session.os ?? ''}>
              {formatValue(session.os, 'os')}
            </TypeIcon>
          </SessionCardChip>
          <SessionCardChip>
            <TypeIcon type="device" value={session.device ?? ''}>
              {formatValue(session.device, 'device')}
            </TypeIcon>
          </SessionCardChip>
        </Row>
      </Column>

      <div className={cardStyles.stats}>
        <SessionCardStat label={t(labels.visits)} value={session.visits} />
        <SessionCardStat label={t(labels.views)} value={session.views} />
        <SessionCardStat label={t(labels.events)} value={session.events} />
      </div>
    </Panel>
  );
}

export function SessionCardSkeleton() {
  return (
    <Panel overflow="hidden" paddingX="0" paddingY="0" gap="0">
      <SessionCardBanner />
      <Column alignItems="center" paddingX="5" gap="3" style={{ marginTop: -AVATAR_SIZE / 2 }}>
        <div className={avatarStyles.frame}>
          <Skeleton style={{ width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: 9999 }} />
        </div>
        <Column alignItems="center" gap="2" width="100%">
          <Skeleton style={{ width: '50%', height: 16 }} />
          <Skeleton style={{ width: '28%', height: 12 }} />
        </Column>
        <Row justifyContent="center" gap="2" width="100%" paddingBottom="1">
          {[72, 64, 68].map(width => (
            <Skeleton key={width} style={{ width, height: 26, borderRadius: 9999 }} />
          ))}
        </Row>
      </Column>
      <div className={cardStyles.stats}>
        {[0, 1, 2].map(index => (
          <Column key={index} alignItems="center" gap="2" paddingY="3">
            <Skeleton style={{ width: 32, height: 20 }} />
            <Skeleton style={{ width: 44, height: 10 }} />
          </Column>
        ))}
      </div>
    </Panel>
  );
}

/** A neutral light gray band behind the top half of the avatar. */
export function SessionCardBanner() {
  return (
    <div
      aria-hidden="true"
      style={{ backgroundColor: 'var(--surface-secondary)', height: BANNER_HEIGHT }}
    />
  );
}

export function SessionCardChip({ children }: { children: ReactNode }) {
  return <div className={cardStyles.device}>{children}</div>;
}

function SessionCardStat({ label, value }: { label: string; value?: number | string }) {
  const count = Number(value) || 0;

  return (
    <Column alignItems="center" gap="0.5" paddingY="3" minWidth="0">
      <Text
        size="lg"
        weight="bold"
        color={count === 0 ? 'muted' : undefined}
        lineHeight="tight"
        spacing="tight"
        style={{ fontVariantNumeric: 'tabular-nums' }}
        title={count.toLocaleString()}
      >
        {formatLongNumber(count)}
      </Text>
      <Text size="xs" color="muted" transform="lowercase">
        {label}
      </Text>
    </Column>
  );
}
