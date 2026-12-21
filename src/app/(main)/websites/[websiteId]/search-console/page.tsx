import type { Metadata } from 'next';
import { SearchConsolePage } from './SearchConsolePage';

export default async function Page({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <SearchConsolePage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Searches',
};
