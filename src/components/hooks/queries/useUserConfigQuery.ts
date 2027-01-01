import { useQuery } from '@tanstack/react-query';
import { loadUserConfig } from '@/store/user-config';

/** Loads the signed-in user's saved settings once per session and applies them. */
export function useUserConfigQuery(userId?: string) {
  return useQuery({
    queryKey: ['user-config', userId],
    queryFn: async () => {
      await loadUserConfig(userId);

      return true;
    },
    enabled: !!userId,
    // Settings change through this app, so reloading them could only undo unsaved changes.
    staleTime: Infinity,
  });
}
