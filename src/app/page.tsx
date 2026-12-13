'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { getClientAuthToken } from '@/lib/client';
import { LAST_TEAM_CONFIG } from '@/lib/constants';
import { getUserConfig } from '@/store/user-config';

export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    const lastTeam = getUserConfig(LAST_TEAM_CONFIG);

    // Without a token we already know the user is logged out; skip the /websites.
    if (!process.env.cloudMode && !getClientAuthToken()) {
      router.replace('/login');
    } else if (lastTeam) {
      router.replace(`/teams/${lastTeam}/websites`);
    } else {
      router.replace(`/websites`);
    }
  }, [router]);

  return null;
}
