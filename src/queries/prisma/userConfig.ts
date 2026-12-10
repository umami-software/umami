import type { Prisma } from '@/generated/prisma/client';
import prisma from '@/lib/prisma';

export async function getUserConfigs(userId: string): Promise<Record<string, unknown>> {
  const configs = await prisma.client.userConfig.findMany({
    where: { userId },
    select: { type: true, data: true },
  });

  return Object.fromEntries(configs.map(({ type, data }) => [type, data]));
}

/**
 * Saves several settings at once. A null value deletes the setting, so the user falls back to the
 * default.
 */
export async function saveUserConfigs(userId: string, configs: Record<string, unknown>) {
  const { client, transaction } = prisma;

  return transaction(
    Object.entries(configs).map(([type, data]) =>
      data === null
        ? client.userConfig.deleteMany({ where: { userId, type } })
        : client.userConfig.upsert({
            where: { userId_type: { userId, type } },
            create: { userId, type, data: data as Prisma.InputJsonValue },
            update: { data: data as Prisma.InputJsonValue },
          }),
    ),
  );
}
