import {
  Button,
  Icon,
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  Row,
  Text,
} from '@umami/react-zen';
import { Fragment } from 'react';
import { useLoginQuery, useMessages, useNavigation } from '@/components/hooks';
import { LockKeyhole, LogOut, UserCircle } from '@/components/icons';

export function ProfileButton() {
  const { t, labels } = useMessages();
  const { user } = useLoginQuery();
  const { router } = useNavigation();

  const items = [
    user.isAdmin &&
      !process.env.cloudMode && {
        id: 'admin',
        label: t(labels.admin),
        path: '/admin',
        icon: <LockKeyhole />,
      },
    {
      id: 'logout',
      label: t(labels.logout),
      path: '/logout',
      icon: <LogOut />,
      separator: true,
    },
  ].filter(n => n);

  return (
    <Menu>
      <MenuTrigger render={<Button data-test="button-profile" variant="ghost" />}>
        <Icon>
          <UserCircle />
        </Icon>
      </MenuTrigger>
      <MenuContent side="bottom" align="end" style={{ width: 'auto' }}>
        <MenuGroup>
          <MenuGroupLabel>{user.username}</MenuGroupLabel>
          <MenuSeparator />
          {items.map(({ id, path, label, icon, separator }, index) => {
            return (
              <Fragment key={id}>
                {separator && index > 0 && <MenuSeparator />}
                <MenuItem onSelect={() => router.push(path)}>
                  <Row alignItems="center" gap>
                    <Icon>{icon}</Icon>
                    <Text>{label}</Text>
                  </Row>
                </MenuItem>
              </Fragment>
            );
          })}
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
