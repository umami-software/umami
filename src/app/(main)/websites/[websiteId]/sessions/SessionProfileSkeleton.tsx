import { Skeleton } from '@umami/react-zen';
import type { CSSProperties, ReactNode } from 'react';
import { useMessages, useMobile } from '@/components/hooks';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { SessionActivitySkeleton } from './SessionActivity';
import infoStyles from './SessionInfo.module.css';
import styles from './SessionProfile.module.css';
import skeletonStyles from './SessionProfileSkeleton.module.css';

const line = (width: CSSProperties['width'], height = '14px'): CSSProperties => ({
  width,
  height,
});

const SECTIONS = [
  { rows: 3, labelWidth: '72px' },
  { rows: 1, labelWidth: '56px' },
  { rows: 5, labelWidth: '64px' },
];

/** Placeholder with the same layout as `SessionProfile`, shown while the session loads. */
export function SessionProfileSkeleton({ actions }: { actions?: ReactNode }) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const avatarSize = isMobile ? 72 : 96;

  return (
    <div className={styles.profile} aria-busy="true" data-test="session-profile-skeleton">
      <div className={styles.sidebar}>
        <aside className={styles.sidebarContent}>
          <div className={styles.identity}>
            <Skeleton
              className={skeletonStyles.sidebarBone}
              style={{ width: avatarSize, height: avatarSize, borderRadius: '9999px' }}
            />
            <div className={styles.identityText} style={{ gap: '8px' }}>
              <Skeleton className={skeletonStyles.sidebarBone} style={line('220px', '16px')} />
              <Skeleton className={skeletonStyles.sidebarBone} style={line('180px')} />
            </div>
          </div>

          <div className={infoStyles.sidebar}>
            {SECTIONS.map(({ rows, labelWidth }, sectionIndex) => (
              <div key={sectionIndex} className={infoStyles.section}>
                <Skeleton className={skeletonStyles.sidebarBone} style={line('80px', '16px')} />
                <div className={infoStyles.rows}>
                  {Array.from({ length: rows }, (_, rowIndex) => (
                    <div key={rowIndex} className={infoStyles.row}>
                      <Skeleton className={skeletonStyles.sidebarBone} style={line(labelWidth)} />
                      <Skeleton className={skeletonStyles.sidebarBone} style={line('96px')} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>

      <div className={styles.main}>
        <div className={styles.mainContent}>
          {actions && <div className={styles.actions}>{actions}</div>}
          <MetricsBar>
            <MetricCard label={t(labels.visits)} value={0} loading />
            <MetricCard label={t(labels.views)} value={0} loading />
            <MetricCard label={t(labels.events)} value={0} loading />
            <MetricCard label={t(labels.visitDuration)} value={0} loading />
          </MetricsBar>

          <Skeleton style={{ width: '300px', height: '36px', borderRadius: '8px' }} />

          <SessionActivitySkeleton />
        </div>
      </div>
    </div>
  );
}
