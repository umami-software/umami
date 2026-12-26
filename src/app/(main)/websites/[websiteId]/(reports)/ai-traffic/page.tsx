import { AiTrafficPage } from './AiTrafficPage';

export const metadata = { title: 'AI traffic' };

export default async function Page({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;
  return <AiTrafficPage key={websiteId} websiteId={websiteId} />;
}
