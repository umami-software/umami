import { z } from 'zod';
import { USER_CONFIG_TYPES } from '@/lib/constants';

// Generous for settings, which are small, but bounds what a user can store.
export const MAX_USER_CONFIG_SIZE = 64 * 1024;

export const userConfigTypeSchema = z
  .enum(USER_CONFIG_TYPES)
  .describe('Setting type, such as locale, timezone or date-range.');

export const userConfigSchema = z
  .partialRecord(userConfigTypeSchema, z.unknown())
  .describe('Saved settings keyed by setting type.')
  .meta({ id: 'UserConfig' });

export const userConfigUpdateSchema = z
  .partialRecord(
    userConfigTypeSchema,
    z.unknown().describe('Any JSON value. Null removes the setting so its default applies.'),
  )
  .refine(data => Object.keys(data).length > 0, 'At least one setting is required.')
  .refine(
    data => JSON.stringify(data).length <= MAX_USER_CONFIG_SIZE,
    `Settings must not exceed ${MAX_USER_CONFIG_SIZE} bytes.`,
  )
  .describe('Settings to save, keyed by setting type.');
