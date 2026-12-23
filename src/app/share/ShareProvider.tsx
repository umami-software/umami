'use client';
import { Loading } from '@umami/react-zen';
import { createContext, type ReactNode, useEffect } from 'react';
import { useShareTokenQuery } from '@/components/hooks';
import type { ShareParameters, WhiteLabel } from '@/lib/types';
import { setShareData, useApp } from '@/store/app';

export interface ShareData {
  shareId: string;
  slug: string;
  shareType: number;
  websiteId?: string;
  websiteIds?: string[];
  boardId?: string;
  pixelId?: string;
  pixelIds?: string[];
  linkId?: string;
  linkIds?: string[];
  parameters: ShareParameters;
  token: string;
  whiteLabel?: WhiteLabel;
}

export const ShareContext = createContext<ShareData>(null);

const selector = (state: { shareToken: { token?: string } | null }) => state.shareToken;

export function ShareProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const { share, isLoading, isFetching } = useShareTokenQuery(slug);
  const shareToken = useApp(selector);
  const isShareReady = !!share?.token && shareToken?.token === share.token;

  useEffect(() => {
    return () => {
      setShareData(null, null);
    };
  }, [slug]);

  if ((isFetching && isLoading) || (share && !isShareReady)) {
    return <Loading placement="absolute" />;
  }

  if (!share || !isShareReady) {
    return null;
  }

  return <ShareContext.Provider value={{ ...share, slug }}>{children}</ShareContext.Provider>;
}
