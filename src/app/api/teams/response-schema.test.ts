import { expect, test } from 'vitest';
import { createDocument } from 'zod-openapi';
import { operations as teamOperations } from './[teamId]/contract';
import {
  createTeamResponseSchema,
  teamDetailsSchema,
  teamPageSchema,
  teamSchema,
} from './response-schema';

const team = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Marketing',
  accessCode: null,
  publicUrl: null,
  linksUrl: null,
  pixelsUrl: null,
  logoUrl: null,
  twoFactorRequired: false,
  createdAt: null,
  updatedAt: null,
  deletedAt: null,
};

const member = {
  id: '00000000-0000-4000-8000-000000000002',
  teamId: team.id,
  userId: '00000000-0000-4000-8000-000000000003',
  role: 'team-owner',
  createdAt: null,
  updatedAt: null,
};

test('team responses preserve unset URL settings and existing nullable database fields', () => {
  expect(teamSchema.parse(team)).toEqual(team);
  expect(
    teamSchema.parse({ ...team, publicUrl: 'https://brand.example/analytics' }).publicUrl,
  ).toBe('https://brand.example/analytics');
  expect(
    teamSchema.parse({
      ...team,
      linksUrl: 'https://example.com/q',
      pixelsUrl: 'https://pixel.example.com/p',
    }),
  ).toMatchObject({
    linksUrl: 'https://example.com/q',
    pixelsUrl: 'https://pixel.example.com/p',
  });
});

test('team details and list responses allow the access code to be omitted for members', () => {
  const { accessCode: _accessCode, ...visibleTeam } = team;
  const details = { ...visibleTeam, members: [member] };
  const page = {
    data: [
      {
        ...visibleTeam,
        members: [{ ...member, user: { id: member.userId, username: 'owner' } }],
        _count: { websites: 1, members: 1 },
      },
    ],
    count: 1,
    page: 1,
    pageSize: 20,
  };

  expect(teamDetailsSchema.parse(details)).toEqual(details);
  expect(teamPageSchema.parse(page)).toEqual(page);
});

test('team creation returns the team and owner membership as a tuple', () => {
  expect(createTeamResponseSchema.parse([team, member])).toEqual([team, member]);
});

test.each(['publicUrl', 'linksUrl', 'pixelsUrl'])(
  'the generated team contract permits null %s in requests and responses',
  field => {
    const document = createDocument({
      openapi: '3.1.0',
      info: { title: 'Test', version: '1' },
      paths: {
        '/api/teams/{teamId}': Object.fromEntries(
          teamOperations.map(({ method, operation }) => [method, operation]),
        ),
      },
    });
    const schemas = document.components.schemas;
    const response = schemas.Team as any;
    const request = schemas.UpdateTeamRequest as any;

    expect(response.properties[field]).toMatchObject({
      anyOf: [{ type: 'string', maxLength: 500 }, { type: 'null' }],
    });
    expect(response.required).toContain(field);
    expect(request.properties[field]).toMatchObject({
      anyOf: [{ type: 'string', maxLength: 500 }, { type: 'null' }],
    });
    expect(request.required || []).not.toContain(field);
  },
);
