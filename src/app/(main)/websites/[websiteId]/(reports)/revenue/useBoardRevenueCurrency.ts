import { CURRENCY_CONFIG, DEFAULT_CURRENCY } from '@/lib/constants';
import { useUserConfig } from '@/store/user-config';

export function useBoardRevenueCurrency(currency?: string) {
  const savedCurrency = useUserConfig<string>(CURRENCY_CONFIG);

  return currency || savedCurrency || process.env.defaultCurrency || DEFAULT_CURRENCY;
}
