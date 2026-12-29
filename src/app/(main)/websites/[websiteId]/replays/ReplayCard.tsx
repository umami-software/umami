import { Column, Icon, Row, Text } from '@umami/react-zen';
import { Play } from 'lucide-react';
import { SessionAvatar } from '@/app/(main)/websites/[websiteId]/sessions/SessionAvatar';
import {
  SessionCardBanner,
  SessionCardChip,
} from '@/app/(main)/websites/[websiteId]/sessions/SessionCard';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { Panel } from '@/components/common/Panel';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages } from '@/components/hooks';
import { formatLongNumber } from '@/lib/format';

const AVATAR_SIZE = 96;

export function formatDuration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

export interface ReplayCardProps {
  replay: {
    id: string;
    sessionId: string;
    duration?: number;
    eventCount?: number | string;
    country?: string;
    city?: string;
    browser?: string;
    os?: string;
    device?: string;
    createdAt?: string;
  };
  href: string;
  sessionHref: string;
}

/**
 * A replay laid out like a session card, so the two lists read the same on mobile.
 * The whole card opens the replay; the avatar opens the visitor's session, as in the table.
 */
export function ReplayCard({ replay, href, sessionHref }: ReplayCardProps) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  const country = formatValue(replay.country, 'country');
  const location = replay.city ? `${replay.city}, ${country}` : country;
  const eventCount = Number(replay.eventCount) || 0;

  return (
    <Panel
      className="group relative overflow-hidden transition-[border-color,box-shadow] duration-150 hover:border-(--text-default)/20 hover:shadow-sm has-[:focus-visible]:border-focus"
      paddingX="0"
      paddingY="0"
      gap="0"
    >
      <SessionCardBanner />
      <Icon size="sm" color="muted" className="absolute top-3 right-3">
        <Play />
      </Icon>

      <Column alignItems="center" paddingX="5" gap="3" style={{ marginTop: -AVATAR_SIZE / 2 }}>
        {/* Sits above the card-wide replay link so a tap on the avatar opens the session. */}
        <Link
          href={sessionHref}
          scroll={false}
          aria-label={t(labels.session)}
          className="relative z-10 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <SessionAvatar seed={replay.sessionId} size={AVATAR_SIZE} />
        </Link>

        <Column alignItems="center" gap="1" minWidth="0" className="w-full text-center">
          <Link
            href={href}
            scroll={false}
            aria-label={`${t(labels.play)}: ${location}`}
            className="block min-w-0 max-w-full outline-none after:absolute after:inset-0 after:rounded-[inherit]"
          >
            <Row alignItems="center" justifyContent="center" minWidth="0">
              <TypeIcon type="country" value={replay.country ?? ''}>
                <Text weight="semibold" truncate title={location} className="leading-snug">
                  {location}
                </Text>
              </TypeIcon>
            </Row>
          </Link>
          {replay.createdAt && (
            <div className="text-xs text-muted">
              <DateDistance date={new Date(replay.createdAt)} />
            </div>
          )}
        </Column>

        <Row justifyContent="center" gap="2" wrap="wrap" className="w-full pb-1">
          <SessionCardChip>
            <TypeIcon type="browser" value={replay.browser ?? ''}>
              {formatValue(replay.browser, 'browser')}
            </TypeIcon>
          </SessionCardChip>
          <SessionCardChip>
            <TypeIcon type="os" value={replay.os ?? ''}>
              {formatValue(replay.os, 'os')}
            </TypeIcon>
          </SessionCardChip>
          <SessionCardChip>
            <TypeIcon type="device" value={replay.device ?? ''}>
              {formatValue(replay.device, 'device')}
            </TypeIcon>
          </SessionCardChip>
        </Row>
      </Column>

      <div className="mt-4 grid grid-cols-2 divide-x divide-(--border-default) border-t border-default">
        <ReplayCardStat label={t(labels.duration)} value={formatDuration(replay.duration || 0)} />
        <ReplayCardStat
          label={t(labels.actions)}
          value={formatLongNumber(eventCount)}
          title={eventCount.toLocaleString()}
        />
      </div>
    </Panel>
  );
}

function ReplayCardStat({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <Column alignItems="center" gap="0.5" paddingY="3" minWidth="0">
      <Text
        size="lg"
        weight="bold"
        className="tabular-nums leading-tight tracking-tight"
        title={title}
      >
        {value}
      </Text>
      <Text size="xs" color="muted" transform="lowercase">
        {label}
      </Text>
    </Column>
  );
}
