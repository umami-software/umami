import { z } from 'zod';
import { analyticsSchema } from '@/lib/analytics-schema';
import { FIELD_LENGTH } from '@/lib/constants';

export const aiTrafficSchema = analyticsSchema({
  conversion: z.string().min(1).max(FIELD_LENGTH.eventName).optional(),
});

const metrics = z.object({
  visits: z.number(),
  conversions: z.number().optional(),
});

const breakdown = metrics.extend({ name: z.string() });

export const aiTrafficReport = z.object({
  summary: metrics.extend({
    visitors: z.number(),
    shareOfVisits: z.number(),
    bounces: z.number(),
    totalTime: z.number(),
  }),
  series: z.array(z.object({ provider: z.string(), date: z.string(), visits: z.number() })),
  providers: z.array(breakdown),
  pages: z.array(breakdown),
  channels: z.array(breakdown),
  methods: z.array(breakdown),
  truncated: z.boolean(),
});

export type AiTrafficReport = z.infer<typeof aiTrafficReport>;
export type AiTrafficRow = z.infer<typeof breakdown>;
