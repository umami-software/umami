import type { Metadata } from 'next';
import { ReplayPlayback } from './ReplayPlayback';

export default async function ({
  params,
}: {
  params: Promise<{ websiteId: string; replayId: string }>;
}) {
  const { websiteId, replayId } = await params;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: 'min(calc(100dvh - 160px), 840px)',
        minHeight: '560px',
        border: '1px solid var(--border-default)',
        borderRadius: 'var(--radius-lg, 8px)',
        backgroundColor: 'var(--surface-card)',
        overflow: 'clip',
      }}
    >
      <ReplayPlayback websiteId={websiteId} replayId={replayId} />
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Session Replay',
};
