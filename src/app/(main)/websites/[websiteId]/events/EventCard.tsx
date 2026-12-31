import { Column, Icon, Row, Text } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { SessionAvatar } from '@/app/(main)/websites/[websiteId]/sessions/SessionAvatar';
import {
  SessionCardBanner,
  SessionCardChip,
} from '@/app/(main)/websites/[websiteId]/sessions/SessionCard';
import cardStyles from '@/app/(main)/websites/LinkedCard.module.css';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { Panel } from '@/components/common/Panel';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages } from '@/components/hooks';
import { Eye } from '@/components/icons';
import { Lightning } from '@/components/svg';
import styles from './EventCard.module.css';

const AVATAR_SIZE = 96;
const NAME_END_LENGTH = 16;

export interface EventCardProps {
  event: {
    sessionId: string;
    eventName?: string;
    urlPath?: string;
    hostname?: string;
    country?: string;
    city?: string;
    browser?: string;
    os?: string;
    device?: string;
    createdAt?: string;
  };
  sessionHref: string;
  /** Shown at the top right, e.g. a button that opens the event's properties. */
  action?: ReactNode;
}

/**
 * An event laid out like a session card, with what happened in place of the session's stats.
 * The whole card opens the visitor's session; a viewed page links to the page, as in the table.
 */
export function EventCard({ event, sessionHref, action }: EventCardProps) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  const country = formatValue(event.country, 'country');
  const location = event.city ? `${event.city}, ${country}` : country;

  return (
    <Panel overflow="hidden" className={cardStyles.activity} paddingX="0" paddingY="0" gap="0">
      <SessionCardBanner />
      {action && <div className={styles.action}>{action}</div>}

      <Column alignItems="center" paddingX="5" gap="3" style={{ marginTop: -AVATAR_SIZE / 2 }}>
        <SessionAvatar seed={event.sessionId} size={AVATAR_SIZE} className={cardStyles.avatar} />

        <Column alignItems="center" gap="1" minWidth="0" width="100%" textAlign="center">
          <Link
            href={sessionHref}
            scroll={false}
            aria-label={`${t(labels.session)}: ${location}`}
            className={cardStyles.link}
          >
            <Row alignItems="center" justifyContent="center" minWidth="0">
              <TypeIcon type="country" value={event.country ?? ''}>
                <Text weight="semibold" truncate title={location} lineHeight="snug">
                  {location}
                </Text>
              </TypeIcon>
            </Row>
          </Link>
          {event.createdAt && (
            <div
              style={{
                fontSize: 'var(--font-size-xs)',
                lineHeight: 'var(--font-leading-xs)',
                color: 'var(--text-muted)',
              }}
            >
              <DateDistance date={new Date(event.createdAt)} />
            </div>
          )}
        </Column>

        <Row justifyContent="center" gap="2" wrap="wrap" width="100%" paddingBottom="1">
          <SessionCardChip>
            <TypeIcon type="browser" value={event.browser ?? ''}>
              {formatValue(event.browser, 'browser')}
            </TypeIcon>
          </SessionCardChip>
          <SessionCardChip>
            <TypeIcon type="os" value={event.os ?? ''}>
              {formatValue(event.os, 'os')}
            </TypeIcon>
          </SessionCardChip>
          <SessionCardChip>
            <TypeIcon type="device" value={event.device ?? ''}>
              {formatValue(event.device, 'device')}
            </TypeIcon>
          </SessionCardChip>
        </Row>
      </Column>

      <div className={styles.event}>
        <Row alignItems="center" gap="1.5">
          <Icon size="xs" color="muted">
            {event.eventName ? <Lightning /> : <Eye />}
          </Icon>
          <Text size="xs" color="muted">
            {t(event.eventName ? labels.triggeredEvent : labels.viewedPage)}
          </Text>
        </Row>
        {event.eventName ? (
          <span className={styles.name} dir="auto" title={event.eventName}>
            <EventName name={event.eventName} />
          </span>
        ) : (
          <a
            className={styles.name}
            dir="auto"
            href={`//${event.hostname}${event.urlPath}`}
            title={event.urlPath}
            aria-label={event.urlPath}
            target="_blank"
            rel="noreferrer noopener"
          >
            <EventName name={event.urlPath} />
          </a>
        )}
      </div>
    </Panel>
  );
}

/** Shortens a long name in the middle, because similar paths usually differ at the end. */
function EventName({ name = '' }: { name?: string }) {
  const characters = Array.from(name);

  return (
    <>
      <span className={styles.nameStart}>{characters.slice(0, -NAME_END_LENGTH).join('')}</span>
      <span className={styles.nameEnd}>{characters.slice(-NAME_END_LENGTH).join('')}</span>
    </>
  );
}
