import { Avatar } from '@/components/common/Avatar';
import { getColor } from '@/lib/colors';

export interface SessionAvatarProps {
  seed: string;
  size?: number;
  className?: string;
}

/**
 * A session's avatar framed in a card-colored ring, with a soft shadow in the session's own color.
 * Used by the session card and the session profile so a session looks the same in both places.
 */
export function SessionAvatar({ seed, size = 96, className }: SessionAvatarProps) {
  const color = `#${getColor(seed)}`;

  return (
    <div
      className={`relative shrink-0 rounded-full bg-card p-1 ${className ?? ''}`}
      style={{ boxShadow: `0 6px 20px -8px ${color}` }}
    >
      {/* Avatar builds its image once, so a new seed needs a fresh instance. */}
      <Avatar key={seed} seed={seed} size={size} />
    </div>
  );
}
