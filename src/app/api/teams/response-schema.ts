import { z } from 'zod';

const nullableDateTimeSchema = z.iso.datetime().nullable();

export const teamSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    accessCode: z.string().nullable(),
    publicUrl: z.string().max(500).nullable(),
    linksUrl: z.string().max(500).nullable(),
    pixelsUrl: z.string().max(500).nullable(),
    logoUrl: z.string().nullable(),
    twoFactorRequired: z.boolean(),
    createdAt: nullableDateTimeSchema,
    updatedAt: nullableDateTimeSchema,
    deletedAt: nullableDateTimeSchema,
  })
  .meta({ id: 'Team' });

export const teamUserSchema = z
  .object({
    id: z.uuid(),
    teamId: z.uuid(),
    userId: z.uuid(),
    role: z.string(),
    createdAt: nullableDateTimeSchema,
    updatedAt: nullableDateTimeSchema,
  })
  .meta({ id: 'TeamUser' });

const readableTeamSchema = teamSchema.extend({
  accessCode: teamSchema.shape.accessCode.optional(),
});

export const teamDetailsSchema = readableTeamSchema
  .extend({ members: z.array(teamUserSchema) })
  .meta({ id: 'TeamDetails' });

const listedTeamSchema = readableTeamSchema
  .extend({
    members: z.array(
      teamUserSchema.extend({
        user: z.object({ id: z.uuid(), username: z.string() }),
      }),
    ),
    _count: z.object({
      websites: z.number().int().nonnegative(),
      members: z.number().int().nonnegative(),
    }),
  })
  .meta({ id: 'ListedTeam' });

export const teamPageSchema = z
  .object({
    data: z.array(listedTeamSchema),
    count: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    orderBy: z.string().optional(),
    search: z.string().optional(),
  })
  .meta({ id: 'TeamPage' });

export const createTeamResponseSchema = z
  .tuple([teamSchema, teamUserSchema])
  .meta({ id: 'CreateTeamResponse' });
