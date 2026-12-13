'use client';
import { Column, Grid, Loading, Row, SidebarProvider, Text } from '@umami/react-zen';
import Script from 'next/script';
import { useEffect } from 'react';
import { MobileNav } from '@/app/(main)/MobileNav';
import { SideNav } from '@/app/(main)/SideNav';
import { TopNav } from '@/app/(main)/TopNav';
import { CommandPalette } from '@/components/common/CommandPalette';
import {
  useCommandPalette,
  useConfig,
  useLoginQuery,
  useNavigation,
  useSubscription,
  useTeamQuery,
  useTwoFactorStatusQuery,
  useUserConfigQuery,
} from '@/components/hooks';
import { useSystemTheme } from '@/components/hooks/useThemeMode';
import { PasswordChangeRequiredModal } from '@/components/modals/PasswordChangeRequiredModal';
import { TwoFactorSetupModal } from '@/components/modals/TwoFactorSetupModal';
import { LAST_TEAM_CONFIG } from '@/lib/constants';
import { removeUserConfig, setUserConfig } from '@/store/user-config';
import { UpdateNotice } from './UpdateNotice';

export function App({ children }) {
  useCommandPalette();
  useSystemTheme();
  const { user, isLoading, error } = useLoginQuery();
  const { isLoading: isConfigLoading } = useUserConfigQuery(user?.id);
  const isConfigReady = !!user && !isConfigLoading;
  const config = useConfig();
  const { pathname, router, teamId } = useNavigation();
  const { billingStatus, isOwner, isLoading: isSubscriptionLoading } = useSubscription(teamId);
  const isBillingPastDue = config.cloudMode && billingStatus === 'past_due';
  const isBlockedTeam = !!teamId && isBillingPastDue;
  const { isLoading: isTeamLoading, error: teamError } = useTeamQuery(teamId, {
    enabled: !!teamId && (!config.cloudMode || (!isSubscriptionLoading && !isBlockedTeam)),
  });
  const { data: twoFactorStatus } = useTwoFactorStatusQuery(!!user && !config.cloudMode);
  const needsTwoFactorSetup = !!(twoFactorStatus?.isRequired && !twoFactorStatus?.isEnabled);
  const passwordChangeRequired = !!user?.passwordChangeRequired && !config.cloudMode;
  const accessBlocked = needsTwoFactorSetup || passwordChangeRequired;

  // Waits for the saved settings, which would otherwise overwrite the team chosen here.
  useEffect(() => {
    if (!isConfigReady) {
      return;
    }

    if (teamId) {
      setUserConfig(LAST_TEAM_CONFIG, teamId);
    } else {
      removeUserConfig(LAST_TEAM_CONFIG);
    }
  }, [teamId, isConfigReady]);

  useEffect(() => {
    if (teamId && teamError) {
      removeUserConfig(LAST_TEAM_CONFIG);
      router.replace('/');
    }
  }, [teamId, teamError, router]);

  useEffect(() => {
    if (isBillingPastDue && (!teamId || isOwner)) {
      window.location.href = `${process.env.cloudUrl}/settings/billing`;
    }
  }, [isBillingPastDue, isOwner, teamId]);

  if (
    isLoading ||
    isConfigLoading ||
    (config.cloudMode && isSubscriptionLoading) ||
    (teamId && isTeamLoading)
  ) {
    return <Loading placement="absolute" />;
  }

  if (error) {
    window.location.href = config.cloudMode
      ? `${process.env.cloudUrl}/login`
      : `${process.env.basePath || ''}/login`;
    return null;
  }

  if (!user) {
    return null;
  }

  if (teamId && teamError) {
    return null;
  }

  if (isBlockedTeam) {
    return (
      <SidebarProvider>
        <Grid
          columns={{ base: '1fr', lg: 'auto 1fr' }}
          rows={{ base: 'auto 1fr', lg: '1fr' }}
          height="screen"
          flexGrow="1"
          minWidth="0"
        >
          <Row display={{ base: 'flex', lg: 'none' }} alignItems="center" gap padding="3">
            <MobileNav />
          </Row>
          <Column
            display={{ base: 'none', lg: 'flex' }}
            minHeight="0"
            style={{ overflow: 'hidden' }}
          >
            <SideNav />
          </Column>
          <Column
            alignItems="center"
            justifyContent="center"
            padding="6"
            textAlign="center"
            gap="2"
          >
            <Text size="lg" weight="bold">
              This team is temporarily unavailable.
            </Text>
            <Text color="muted">
              This team&apos;s subscription payment is overdue. Please contact the team owner to
              restore access.
            </Text>
          </Column>
        </Grid>
      </SidebarProvider>
    );
  }

  return (
    <SidebarProvider>
      <Grid
        columns={{ base: '1fr', lg: 'auto 1fr' }}
        rows={{ base: 'auto 1fr', lg: '1fr' }}
        height="screen"
        flexGrow="1"
        minWidth="0"
      >
        <Row display={{ base: 'flex', lg: 'none' }} alignItems="center" gap padding="3">
          <MobileNav />
        </Row>
        <Column display={{ base: 'none', lg: 'flex' }} minHeight="0" style={{ overflow: 'hidden' }}>
          <SideNav />
        </Column>
        <Column overflowX="hidden" minHeight="0" position="relative">
          <TopNav />
          <Column
            alignItems="center"
            aria-hidden={accessBlocked || undefined}
            style={accessBlocked ? { pointerEvents: 'none' } : undefined}
          >
            {children}
          </Column>
        </Column>
        {needsTwoFactorSetup && <TwoFactorSetupModal required={true} />}
        {passwordChangeRequired && !needsTwoFactorSetup && <PasswordChangeRequiredModal />}
        <UpdateNotice user={user} config={config} />
        {process.env.NODE_ENV === 'production' && !pathname.includes('/share/') && (
          <Script src={`${process.env.basePath || ''}/telemetry.js`} />
        )}
        {process.env.selfTrack && (
          <Script
            async
            data-website-id={process.env.selfTrack}
            src={`${process.env.basePath || ''}/script.js`}
            data-cache="true"
            data-performance="true"
            data-errors="true"
          />
        )}
        {process.env.selfRecord && (
          <Script
            async
            data-website-id={process.env.selfRecord}
            data-sample-rate="1"
            src={`${process.env.basePath || ''}/recorder.js`}
          />
        )}
        <CommandPalette />
      </Grid>
    </SidebarProvider>
  );
}
