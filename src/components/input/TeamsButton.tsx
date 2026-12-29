import {
  Button,
  Icon,
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
  Row,
  Text,
} from '@umami/react-zen';
import { IconLabel } from '@/components/common/IconLabel';
import { useConfig, useLoginQuery, useMessages, useNavigation } from '@/components/hooks';
import { ArrowRight, ChevronDown, User, Users } from '@/components/icons';
import { LAST_TEAM_CONFIG } from '@/lib/constants';
import { removeUserConfig } from '@/store/user-config';

export function TeamsButton() {
  const { user } = useLoginQuery();
  const { t, labels } = useMessages();
  const { teamId, router } = useNavigation();
  const { settingsEnabled } = useConfig();
  const team = user?.teams?.find(({ id }) => id === teamId);
  const selectedKey = teamId || 'user';
  const label = teamId ? team?.name : user.username;

  const cloudMode = !!process.env.cloudMode;

  const handleNavigate = (url: string, external = cloudMode) => {
    if (external) {
      window.location.href = `${process.env.cloudUrl}${url}`;
    } else {
      router.push(url);
    }
  };

  const handleUserSelect = () => {
    removeUserConfig(LAST_TEAM_CONFIG);
    if (cloudMode) {
      window.location.href = '/';
    } else {
      router.push('/');
    }
  };

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 max-md:min-w-0 max-md:shrink max-w-[220px] hover:bg-hover-strong"
          />
        }
      >
        <Icon className="shrink-0">{teamId ? <Users /> : <User />}</Icon>
        <Text truncate>{label}</Text>
        <ChevronDown className="pointer-events-none size-4 shrink-0 text-muted" />
      </MenuTrigger>
      <MenuContent className="w-auto" style={{ minWidth: 300 }}>
        <MenuGroup>
          <MenuGroupLabel>{t(labels.myAccount)}</MenuGroupLabel>
          <MenuRadioGroup value={selectedKey} onValueChange={handleUserSelect}>
            <MenuRadioItem value="user" closeOnSelect>
              <IconLabel icon={<User />} label={user.username} />
            </MenuRadioItem>
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>{t(labels.teams)}</MenuGroupLabel>
          <MenuRadioGroup value={selectedKey} onValueChange={id => handleNavigate(`/teams/${id}`)}>
            {user?.teams?.map(({ id, name, billingStatus }) => (
              <MenuRadioItem
                key={id}
                value={id}
                closeOnSelect
                style={billingStatus === 'past_due' ? { opacity: 0.5 } : undefined}
              >
                <IconLabel icon={<Users />}>
                  <Text wrap="nowrap">{name}</Text>
                </IconLabel>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
          <MenuSeparator />
          <MenuItem onSelect={() => handleNavigate('/settings/teams', !settingsEnabled)}>
            <Row alignItems="center" justifyContent="flex-end" gap="2" width="100%">
              <Text>Manage teams</Text>
              <Icon>
                <ArrowRight />
              </Icon>
            </Row>
          </MenuItem>
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
