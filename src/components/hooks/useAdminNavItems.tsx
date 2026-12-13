import { Globe, Server, ShieldCheck, User, Users } from '@/components/icons';
import { findSelectedNavKey } from '@/lib/url';
import { useMessages } from './useMessages';
import { useNavigation } from './useNavigation';

export function useAdminNavItems() {
  const { t, labels } = useMessages();
  const { pathname } = useNavigation();

  const items = [
    {
      items: [
        {
          id: 'users',
          label: t(labels.users),
          path: '/admin/users',
          icon: <User />,
        },
        {
          id: 'websites',
          label: t(labels.websites),
          path: '/admin/websites',
          icon: <Globe />,
        },
        {
          id: 'teams',
          label: t(labels.teams),
          path: '/admin/teams',
          icon: <Users />,
        },
        {
          id: 'security',
          label: t(labels.security),
          path: '/admin/security',
          icon: <ShieldCheck />,
        },
        {
          id: 'installation',
          label: t(labels.installation),
          path: '/admin/installation',
          icon: <Server />,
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
