import { Avatar } from '@/components/common/Avatar';
import styles from './SessionAvatar.module.css';

export interface SessionAvatarProps {
  seed: string;
  size?: number;
  className?: string;
}

/**
 * A session's avatar framed in a card-colored ring, with a soft neutral shadow.
 * Used by the session card and the session profile so a session looks the same in both places.
 */
export function SessionAvatar({ seed, size = 96, className }: SessionAvatarProps) {
  return (
    <div className={[styles.frame, styles.avatar, className].filter(Boolean).join(' ')}>
      {/* Avatar builds its image once, so a new seed needs a fresh instance. */}
      <Avatar key={seed} seed={seed} size={size} />
    </div>
  );
}
