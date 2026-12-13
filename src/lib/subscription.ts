export interface SubscriptionAccount {
  isPro?: boolean | null;
  isBusiness?: boolean | null;
  isNoBilling?: boolean | null;
  hasSubscription?: boolean | null;
  unlimitedWebsites?: boolean | null;
  websiteLimit?: number | null;
  billingStatus?: string | null;
}

export interface Subscription {
  isPro: boolean;
  isBusiness: boolean;
  isNoBilling: boolean;
  hasSubscription: boolean;
  unlimitedWebsites: boolean;
  billingStatus: string | null;
  isOwner: boolean;
}

export const DEFAULT_SUBSCRIPTION: Subscription = {
  isPro: false,
  isBusiness: false,
  isNoBilling: false,
  hasSubscription: false,
  unlimitedWebsites: false,
  billingStatus: null,
  isOwner: false,
};

export const CLOUD_FREE_WEBSITE_LIMIT = 1;
export const CLOUD_PRO_WEBSITE_LIMIT = 20;

export const CLOUD_FREE_TEAM_LIMIT = 0;
export const CLOUD_PRO_TEAM_LIMIT = 10;

export function normalizeSubscription(account?: SubscriptionAccount | null): Subscription {
  return {
    isPro: account?.isPro || false,
    isBusiness: account?.isBusiness || false,
    isNoBilling: account?.isNoBilling || false,
    hasSubscription: account?.hasSubscription || false,
    unlimitedWebsites: account?.unlimitedWebsites || false,
    billingStatus: account?.billingStatus || null,
    isOwner: false,
  };
}

export function getCloudWebsiteLimit(account?: SubscriptionAccount | null): number | null {
  if (!account?.hasSubscription) {
    return CLOUD_FREE_WEBSITE_LIMIT;
  }

  // 0 means unlimited. Cache keys written before websiteLimit existed use the plan flags below.
  if (typeof account.websiteLimit === 'number') {
    return account.websiteLimit || null;
  }

  if (account.unlimitedWebsites) {
    return null;
  }

  if (account.isNoBilling || account.isBusiness) {
    return null;
  }

  if (account.isPro) {
    return CLOUD_PRO_WEBSITE_LIMIT;
  }

  return null;
}

// Matches the links feature in useSubscription: any paid plan, or an account with no billing.
export function canCreateCloudLinks(account?: SubscriptionAccount | null): boolean {
  return !!(account?.hasSubscription || account?.isNoBilling);
}

export function getCloudTeamLimit(account?: SubscriptionAccount | null): number | null {
  if (!account?.hasSubscription) {
    return CLOUD_FREE_TEAM_LIMIT;
  }

  if (account.isNoBilling || account.isBusiness) {
    return null;
  }

  if (account.isPro) {
    return CLOUD_PRO_TEAM_LIMIT;
  }

  return null;
}
