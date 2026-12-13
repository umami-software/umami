import { PageHeader } from '@/components/common/PageHeader';
import { useNavigation, useWebsite } from '@/components/hooks';
import { Globe } from '@/components/icons';
import { decodePunycodeDomain } from '@/lib/format';

export function WebsiteSettingsHeader() {
  const website = useWebsite();
  const { renderUrl } = useNavigation();

  return (
    <PageHeader
      title={website?.name}
      description={decodePunycodeDomain(website?.domain)}
      icon={<Globe />}
      titleHref={website?.id ? renderUrl(`/websites/${website.id}`, false) : undefined}
    />
  );
}
