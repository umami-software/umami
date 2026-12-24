import { z } from 'zod';

export const agentReport = z
  .object({
    requestId: z.uuid(),
    path: z
      .string()
      .min(1)
      .max(500)
      .regex(/^\/(?!\/)[^?#\s\\\p{Cc}]*$/u),
    status: z.number().int().min(100).max(599),
    userAgent: z.string().max(1024),
    ip: z.union([z.ipv4(), z.ipv6()]).optional(),
    verifiedSigner: z.enum(['https://chatgpt.com', 'https://agent.bot.goog']).optional(),
  })
  .strict();

const timestamp = z.preprocess(
  value => (typeof value === 'string' && /^\d{1,16}$/.test(value) ? Number(value) : value),
  z.number().int().min(0).max(8640000000000000),
);

export const agentRange = z
  .object({
    startAt: timestamp,
    endAt: timestamp,
  })
  .refine(({ startAt, endAt }) => startAt <= endAt);

export const requestRow = z.object({
  provider: z.string(),
  role: z.string().meta({
    description: 'Role the agent declares: training, search, fetch, review or agent.',
  }),
  verification: z.string(),
  urlPath: z.string(),
  status: z.number(),
  requests: z.number(),
});
export type RequestRow = z.infer<typeof requestRow>;
