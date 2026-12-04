import { Column, Row, Skeleton, Text } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { Avatar } from '@/components/common/Avatar';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { Panel } from '@/components/common/Panel';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages } from '@/components/hooks';
import { getColor } from '@/lib/colors';
import { formatLongNumber } from '@/lib/format';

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
 * A session profile as a card: a tinted banner in the session's own color, a large centered avatar
 * overlapping it, where they are, what they used, and how much they did. The whole card links to
 * the session.
 */
export function SessionCard({ session, href, scroll }: SessionCardProps) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  const color = `#${getColor(session.id)}`;
  const country = formatValue(session.country, 'country');
  const location = session.city ? `${session.city}, ${country}` : country;

  return (
    <Panel
      className="group overflow-hidden transition-[border-color,box-shadow] duration-150 hover:border-foreground/20 hover:shadow-sm has-[:focus-visible]:border-ring"
      paddingX="0"
      paddingY="0"
      gap="0"
    >
      <SessionCardBanner color={color} />

      <Column alignItems="center" paddingX="5" gap="3" style={{ marginTop: -AVATAR_SIZE / 2 }}>
        <div
          className="relative rounded-full bg-card p-1 shadow-sm transition-transform duration-200 group-hover:scale-[1.03]"
          style={{ boxShadow: `0 6px 20px -8px ${color}` }}
        >
          <Avatar seed={session.id} size={AVATAR_SIZE} />
        </div>

        <Column alignItems="center" gap="1" minWidth="0" className="w-full text-center">
          <Link
            href={href}
            scroll={scroll}
            aria-label={`${t(labels.session)}: ${location}`}
            className="block min-w-0 max-w-full outline-none after:absolute after:inset-0 after:rounded-[inherit]"
          >
            <Row alignItems="center" justifyContent="center" minWidth="0">
              <TypeIcon type="country" value={session.country ?? ''}>
                <Text weight="semibold" truncate title={location} className="leading-snug">
                  {location}
                </Text>
              </TypeIcon>
            </Row>
          </Link>
          {session.createdAt && (
            <div className="text-xs text-muted-foreground">
              <DateDistance date={new Date(session.createdAt)} />
            </div>
          )}
        </Column>

        <Row justifyContent="center" gap="2" wrap="wrap" className="w-full pb-1">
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

      <div className="mt-4 grid grid-cols-3 divide-x divide-border border-t border-border">
        <SessionCardStat label={t(labels.visits)} value={session.visits} />
        <SessionCardStat label={t(labels.views)} value={session.views} />
        <SessionCardStat label={t(labels.events)} value={session.events} />
      </div>
    </Panel>
  );
}

export function SessionCardSkeleton() {
  return (
    <Panel className="overflow-hidden" paddingX="0" paddingY="0" gap="0">
      <div className="bg-muted/40" style={{ height: BANNER_HEIGHT }} />
      <Column alignItems="center" paddingX="5" gap="3" style={{ marginTop: -AVATAR_SIZE / 2 }}>
        <div className="rounded-full bg-card p-1">
          <Skeleton style={{ width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: 9999 }} />
        </div>
        <Column alignItems="center" gap="2" className="w-full">
          <Skeleton style={{ width: '50%', height: 16 }} />
          <Skeleton style={{ width: '28%', height: 12 }} />
        </Column>
        <Row justifyContent="center" gap="2" className="w-full pb-1">
          {[72, 64, 68].map(width => (
            <Skeleton key={width} style={{ width, height: 26, borderRadius: 9999 }} />
          ))}
        </Row>
      </Column>
      <div className="mt-4 grid grid-cols-3 divide-x divide-border border-t border-border">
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

/** A soft wash of the session's color, so each card reads as its own person at a glance. */
function SessionCardBanner({ color }: { color: string }) {
  return (
    <div
      aria-hidden="true"
      className="relative overflow-hidden"
      style={{
        height: BANNER_HEIGHT,
        background: `linear-gradient(135deg, color-mix(in srgb, ${color} 34%, transparent), color-mix(in srgb, ${color} 10%, transparent))`,
      }}
    >
      <div
        className="absolute inset-0 opacity-60 transition-opacity duration-200 group-hover:opacity-100"
        style={{
          background: `radial-gradient(circle at 50% 120%, color-mix(in srgb, ${color} 45%, transparent), transparent 65%)`,
        }}
      />
    </div>
  );
}

function SessionCardChip({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-7 max-w-full items-center rounded-full border border-border bg-muted/40 px-2.5 text-xs text-muted-foreground [&_img]:shrink-0">
      {children}
    </div>
  );
}

function SessionCardStat({ label, value }: { label: string; value?: number | string }) {
  const count = Number(value) || 0;

  return (
    <Column alignItems="center" gap="0.5" paddingY="3" minWidth="0">
      <Text
        size="lg"
        weight="bold"
        color={count === 0 ? 'muted' : undefined}
        className="tabular-nums leading-tight tracking-tight"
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
