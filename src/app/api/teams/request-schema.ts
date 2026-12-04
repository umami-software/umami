import { z } from 'zod';
import { isValidPublicUrl, normalizePublicUrl, PUBLIC_URL_MAX_LENGTH } from '@/lib/public-url';
import { pagingParams, searchParams, sortingParams } from '@/lib/schema';

export const listTeamsQuerySchema = z
  .object({ ...pagingParams, ...sortingParams })
  .meta({ id: 'ListTeamsQuery' });

export const listAdminTeamsQuerySchema = z
  .object({ ...pagingParams, ...searchParams, ...sortingParams })
  .meta({ id: 'ListAdminTeamsQuery' });

export const createTeamRequestSchema = z
  .object({
    name: z.string().max(50),
    ownerId: z.uuid().optional(),
  })
  .meta({ id: 'CreateTeamRequest' });

export const updateTeamRequestSchema = z
  .object({
    name: z.string().max(50).optional(),
    accessCode: z.string().max(50).optional(),
    publicUrl: z
      .string()
      .trim()
      .max(PUBLIC_URL_MAX_LENGTH)
      .refine(value => isValidPublicUrl(value, process.env.basePath || ''), {
        message:
          'Enter an HTTP or HTTPS URL with the instance base path, without credentials, a query string, or a fragment.',
      })
      .nullable()
      .transform(normalizePublicUrl)
      .optional(),
  })
  .meta({ id: 'UpdateTeamRequest' });

export const teamIdPathSchema = z.object({ teamId: z.uuid() });
export const teamUserIdPathSchema = z.object({ userId: z.uuid() });
