import { Column, Tabs, TabsList, TabsPanel, TabsTab } from '@umami/react-zen';
import { Panel } from '@/components/common/Panel';
import { useMessages } from '@/components/hooks';
import { UserEditForm } from './UserEditForm';
import { UserTwoFactorSettings } from './UserTwoFactorSettings';
import { UserWebsites } from './UserWebsites';

export function UserSettings({ userId }: { userId: string }) {
  const { t, labels } = useMessages();

  return (
    <Column gap="6">
      <Tabs>
        <TabsList>
          <TabsTab value="details">{t(labels.details)}</TabsTab>
          <TabsTab value="websites">{t(labels.websites)}</TabsTab>
          <TabsTab value="security">{t(labels.security)}</TabsTab>
        </TabsList>
        <TabsPanel value="details">
          <Panel>
            <Column maxWidth="500px">
              <UserEditForm userId={userId} />
            </Column>
          </Panel>
        </TabsPanel>
        <TabsPanel value="websites">
          <UserWebsites userId={userId} />
        </TabsPanel>
        <TabsPanel value="security">
          <Panel>
            <Column maxWidth="500px">
              <UserTwoFactorSettings userId={userId} />
            </Column>
          </Panel>
        </TabsPanel>
      </Tabs>
    </Column>
  );
}
