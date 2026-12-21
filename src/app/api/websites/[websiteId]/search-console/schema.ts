import { z } from 'zod';

export const searchConsolePropertySelectionSchema = z.object({
  propertyUrl: z.string().min(1).max(2048),
});

export const searchConsoleQuerySchema = z
  .object({
    startDate: z.string().refine(value => {
      const date = new Date(`${value}T00:00:00.000Z`);

      return (
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    }, 'Enter a valid date in YYYY-MM-DD format.'),
    endDate: z.string().refine(value => {
      const date = new Date(`${value}T00:00:00.000Z`);

      return (
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    }, 'Enter a valid date in YYYY-MM-DD format.'),
    dimension: z.enum(['query', 'page', 'country', 'device', 'date']),
    limit: z.coerce.number().int().min(1).max(25_000).default(20),
    type: z
      .enum(['web', 'image', 'video', 'news', 'discover', 'googleNews', 'webMultimodal'])
      .default('web'),
  })
  .refine(value => value.startDate <= value.endDate, {
    path: ['endDate'],
    message: 'End date must be on or after start date.',
  })
  .refine(value => !(value.type === 'discover' && value.dimension === 'query'), {
    path: ['dimension'],
    message: 'The query dimension is not supported for Discover.',
  });
