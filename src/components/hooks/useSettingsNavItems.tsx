import { KeyRound, Settings2, ShieldCheck, Users } from '@/components/icons';
import { findSelectedNavKey } from '@/lib/url';
import { useMessages } from './useMessages';
import { useNavigation } from './useNavigation';

export function useSettingsNavItems() {
  const { t, labels } = useMessages();
  const { pathname, renderUrl } = useNavigation();

  const items = [
    {
      items: [
        {
          id: 'preferences',
          label: t(labels.preferences),
          path: renderUrl('/settings/preferences'),
          icon: <Settings2 />,
        },
        {
          id: 'teams',
          label: t(labels.teams),
          path: renderUrl('/settings/teams'),
          icon: <Users />,
        },
        {
          id: 'security',
          label: t(labels.security),
          path: renderUrl('/settings/security'),
          icon: <ShieldCheck />,
        },
        {
          id: 'api-keys',
          label: t(labels.apiKeys),
          path: renderUrl('/settings/api-keys'),
          icon: <KeyRound />,
        },
      ],
    },
  ];

  const selectedKey = findSelectedNavKey(
    items.flatMap(e => e.items),
    pathname,
  );

  return { items, selectedKey };
}
