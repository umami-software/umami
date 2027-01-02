import { z } from 'zod';
import { DATE_PERIODS, isValidTimezone, normalizeTimezone } from '@/lib/date';
import { DATA_TYPE, FIELD_LENGTH, FUNNEL_FIELDS, UNIT_TYPES } from './constants';

export const timezoneParam = z
  .string()
  .refine((value: string) => isValidTimezone(value), {
    message: 'Invalid timezone',
  })
  .transform((value: string) => normalizeTimezone(value));

export const unitParam = z.string().refine(value => UNIT_TYPES.includes(value), {
  message: 'Invalid unit',
});

// Positive integer that fits a Postgres integer column; larger values make the query fail with a 500.
export const int32Param = z.coerce.number().int().positive().max(2147483647);

export const periodParam = z.enum(DATE_PERIODS);

const periodDateRangeParams = {
  startAt: z.coerce.number().int().optional(),
  endAt: z.coerce.number().int().optional(),
  period: periodParam.optional(),
};

export function withPeriodDateRange<T extends z.ZodRawShape>(shape: T, required = true) {
  return z
    .object({
      ...shape,
      ...periodDateRangeParams,
    })
    .superRefine((data: Record<string, unknown>, ctx) => {
      const hasStartAt = data.startAt != null;
      const hasEndAt = data.endAt != null;
      const hasPeriod = data.period != null;

      if (hasStartAt !== hasEndAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'startAt and endAt must be provided together',
        });
      }

      if (required && !hasStartAt && !hasPeriod) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Either startAt+endAt or period must be provided',
        });
      }

      if (hasPeriod && (hasStartAt || hasEndAt)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'period cannot be combined with an explicit date range',
        });
      }
    });
}

export const dateRangeParams = {
  startAt: z.coerce.number().optional(),
  endAt: z.coerce.number().optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  timezone: timezoneParam.optional(),
  unit: unitParam.optional(),
  compare: z.enum(['prev', 'yoy']).optional(),
};

export function withDateRange<T extends z.ZodRawShape>(shape?: T) {
  return z
    .object({
      ...dateRangeParams,
      period: periodParam.optional(),
      ...shape,
    })
    .superRefine((data: Record<string, unknown>, ctx) => {
      const hasTimestamps = data.startAt != null && data.endAt != null;
      const hasDates = data.startDate != null && data.endDate != null;
      const hasExplicitRange =
        data.startAt != null ||
        data.endAt != null ||
        data.startDate != null ||
        data.endDate != null;
      const hasPeriod = data.period != null;

      if (!hasTimestamps && !hasDates && !hasPeriod) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Either startAt+endAt, startDate+endDate, or period must be provided',
        });
      }

      if (hasPeriod && hasExplicitRange) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'period cannot be combined with an explicit date range',
        });
      }
    });
}

export const filterParams = {
  path: z.string().optional(),
  referrer: z.string().optional(),
  title: z.string().optional(),
  query: z.string().optional(),
  os: z.string().optional(),
  browser: z.string().optional(),
  device: z.string().optional(),
  country: z.string().optional(),
  region: z.string().optional(),
  city: z.string().optional(),
  tag: z.string().optional(),
  hostname: z.string().optional(),
  distinctId: z.string().optional(),
  language: z.string().optional(),
  event: z.string().optional(),
  utmSource: z.string().optional(),
  utmMedium: z.string().optional(),
  utmCampaign: z.string().optional(),
  utmContent: z.string().optional(),
  utmTerm: z.string().optional(),
  segment: z.uuid().optional(),
  cohort: z.uuid().optional(),
  eventType: int32Param.optional(),
  excludeBounce: z.string().optional(),
  match: z.enum(['all', 'any']).optional(),
};

export const searchParams = {
  search: z.string().optional(),
};

export const replayParams = {
  minDuration: z.coerce.number().int().nonnegative().optional(),
};

export const annotationSchema = z.object({
  date: z.coerce.date(),
  allDay: z.boolean().optional().default(true),
  note: z.string().min(1).max(500),
});

export const pagingParams = {
  page: int32Param.optional(),
  pageSize: int32Param.optional(),
  maxResults: int32Param.optional(),
};

export const sortingParams = {
  orderBy: z.string().optional(),
  sortDescending: z
    .enum(['true', 'false'])
    .optional()
    .transform(value => {
      if (value === undefined) {
        return undefined;
      }

      return value === 'true';
    }),
};

export const userRoleParam = z.enum(['admin', 'user', 'view-only']);

export const teamRoleParam = z.enum(['team-member', 'team-view-only', 'team-manager']);

export const anyObjectParam = z.record(z.string(), z.any());

export const urlOrPathParam = z.string().refine(
  value => {
    try {
      new URL(value, 'https://localhost');
      return true;
    } catch {
      return false;
    }
  },
  {
    message: 'Invalid URL.',
  },
);

// Unix seconds that fit Postgres integer columns and ClickHouse DateTime (1970 to 2038).
export const unixTimestampParam = z.coerce.number().int().min(0).max(2147483647);

export const fieldsParam = z.enum([
  'path',
  'referrer',
  'title',
  'query',
  'os',
  'browser',
  'device',
  'country',
  'region',
  'city',
  'tag',
  'hostname',
  'distinctId',
  'language',
  'event',
  'utmSource',
  'utmMedium',
  'utmCampaign',
  'utmContent',
  'utmTerm',
]);

export const reportTypeParam = z.enum([
  'attribution',
  'breakdown',
  'funnel',
  'goal',
  'heatmap',
  'journey',
  'performance',
  'retention',
  'revenue',
  'utm',
]);

export const operatorParam = z.enum([
  'eq',
  'neq',
  's',
  'ns',
  'c',
  'dnc',
  're',
  'nre',
  't',
  'f',
  'gt',
  'lt',
  'gte',
  'lte',
  'bf',
  'af',
]);

export const goalReportSchema = z.object({
  type: z.literal('goal'),
  parameters: z.object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    type: z.enum(['path', 'event']),
    value: z.string(),
  }),
});

export const funnelReportSchema = z.object({
  type: z.literal('funnel'),
  parameters: z.object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    window: z.coerce.number().positive(),
    strict: z.boolean().optional(),
    steps: z
      .array(
        z
          .object({
            type: z.enum(['path', 'event']),
            value: z.string(),
            filters: z
              .array(
                z.object({
                  source: z.literal('field').optional(),
                  property: z.string().min(1),
                  operator: z.enum(['eq', 'neq', 'c', 'dnc']),
                  value: z.string(),
                }),
              )
              .optional(),
          })
          .superRefine((step, ctx) => {
            step.filters?.forEach(({ source, property }, index) => {
              if (
                (step.type === 'path' || source === 'field') &&
                !FUNNEL_FIELDS.includes(property)
              ) {
                ctx.addIssue({
                  code: 'custom',
                  message: 'Unsupported funnel field',
                  path: ['filters', index, 'property'],
                });
              }
            });
          }),
      )
      .min(2)
      .max(8),
  }),
});

export const journeyReportSchema = z.object({
  type: z.literal('journey'),
  parameters: z.object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    steps: z.coerce.number().min(2).max(7),
    startStep: z.string().optional(),
    endStep: z.string().optional(),
    eventType: int32Param.optional(),
  }),
});

export const retentionReportSchema = z.object({
  type: z.literal('retention'),
  parameters: z.object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    timezone: timezoneParam.optional(),
  }),
});

export const utmReportSchema = z.object({
  type: z.literal('utm'),
  parameters: z.object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
  }),
});

export const performanceReportSchema = z.object({
  type: z.literal('performance'),
  parameters: z.object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    unit: unitParam.optional(),
    timezone: timezoneParam.optional(),
    metric: z.enum(['lcp', 'inp', 'cls', 'fcp', 'ttfb']).optional(),
  }),
});

export const revenueReportSchema = z.object({
  type: z.literal('revenue'),
  parameters: z.object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    unit: unitParam.optional(),
    timezone: timezoneParam.optional(),
    currency: z.string(),
    compare: z.enum(['prev', 'yoy']).optional(),
  }),
});

export const attributionReportSchema = z.object({
  type: z.literal('attribution'),
  parameters: z.object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    model: z.enum(['first-click', 'last-click']),
    type: z.enum(['path', 'event']),
    step: z.string(),
    currency: z.string().optional(),
  }),
});

export const breakdownReportSchema = z.object({
  type: z.literal('breakdown'),
  parameters: z.object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    fields: z.array(fieldsParam),
  }),
});

export const heatmapReportSchema = z.object({
  type: z.literal('heatmap'),
  parameters: z.object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    urlPath: z.string().max(500).optional(),
    mode: z.enum(['click', 'scroll']).optional(),
  }),
});

export const reportBaseSchema = z.object({
  websiteId: z.uuid(),
  type: reportTypeParam,
  name: z.string().max(200),
  description: z.string().max(500).optional(),
  parameters: anyObjectParam,
});

export const reportTypeSchema = z.discriminatedUnion('type', [
  goalReportSchema,
  funnelReportSchema,
  journeyReportSchema,
  performanceReportSchema,
  retentionReportSchema,
  utmReportSchema,
  revenueReportSchema,
  attributionReportSchema,
  breakdownReportSchema,
  heatmapReportSchema,
]);

export const reportSchema = reportBaseSchema;

export const reportResultSchema = z.intersection(
  z.object({
    websiteId: z.uuid(),
    filters: z.object({ ...filterParams }).passthrough(),
  }),
  reportTypeSchema,
);

export const segmentTypeParam = z.enum(['segment', 'cohort']);

const propertyFilterParamSchema = z.object({
  propertyName: z.string().min(1).max(FIELD_LENGTH.dataKey),
  dataType: z.union([
    z.literal(DATA_TYPE.string),
    z.literal(DATA_TYPE.number),
    z.literal(DATA_TYPE.boolean),
    z.literal(DATA_TYPE.date),
    z.literal(DATA_TYPE.array),
  ]),
  operator: operatorParam,
  value: z.string(),
});

export const segmentParamSchema = z.object({
  filters: z
    .array(
      z.object({
        name: z.string(),
        operator: operatorParam,
        value: z.string(),
      }),
    )
    .optional(),
  sessionPropertyFilters: z.array(propertyFilterParamSchema).optional(),
  match: z.enum(['all', 'any']).optional(),
  dateRange: z.string().optional(),
  action: z
    .object({
      type: z.enum(['path', 'event']),
      value: z.string(),
    })
    .optional(),
});

export const shareParametersSchema = z
  .object({
    allowFilter: z.boolean().optional(),
    theme: z.enum(['light', 'dark']).optional(),
    segment: z.uuid().optional(),
    filters: segmentParamSchema.shape.filters,
    match: z.enum(['all', 'any']).optional(),
  })
  .catchall(z.boolean());
