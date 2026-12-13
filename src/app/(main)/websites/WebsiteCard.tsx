import { Badge, Column, Icon, Row, Skeleton, Text } from '@umami/react-zen';
import { useId, useMemo } from 'react';
import { Favicon } from '@/components/common/Favicon';
import Link from '@/components/common/Link';
import { LinkButton } from '@/components/common/LinkButton';
import { Panel } from '@/components/common/Panel';
import { useConfig, useMessages, useNavigation } from '@/components/hooks';
import { SquarePen } from '@/components/icons';
import { decodePunycodeDomain, formatLongNumber } from '@/lib/format';

const CHART_WIDTH = 360;
const CHART_HEIGHT = 112;

export interface WebsiteCardProps {
  id: string;
  name: string;
  domain?: string;
  values?: number[];
  total?: number;
  isChartLoading?: boolean;
  showActions?: boolean;
}

/**
 * A website as a card: identity header with hover edit action, 7-day visitor total, and a smooth
 * filled line chart flush to the sides and bottom. The whole card links to the website.
 */
export function WebsiteCard({
  id,
  name,
  domain,
  values,
  total = 0,
  isChartLoading,
  showActions,
}: WebsiteCardProps) {
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();
  const config = useConfig();
  const displayDomain = decodePunycodeDomain(domain) ?? undefined;
  const showFavicon = Boolean(domain) && !config?.privateMode;
  const showDomain = Boolean(
    displayDomain && displayDomain.toLowerCase() !== name.trim().toLowerCase(),
  );

  return (
    <Panel
      className="group overflow-hidden transition-colors duration-150 hover:border-foreground/20 has-[:focus-visible]:border-ring"
      paddingX="0"
      paddingY="0"
      gap="0"
    >
      <Column paddingX="5" paddingTop="5" paddingBottom="4" gap="5">
        <Row alignItems="center" justifyContent="space-between" gap="3" className="min-h-9">
          <Row alignItems="center" gap="3" minWidth="0" flexGrow="1">
            {showFavicon && (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40">
                <Favicon domain={domain} />
              </div>
            )}
            <Column gap="0.5" minWidth="0" flexGrow="1">
              <Link
                href={renderUrl(`/websites/${id}`, false)}
                className="block min-w-0 outline-none after:absolute after:inset-0 after:rounded-[inherit]"
              >
                <Text
                  size="base"
                  weight="semibold"
                  truncate
                  title={name}
                  className="block leading-snug"
                >
                  {name}
                </Text>
              </Link>
              {showDomain && (
                <Text
                  size="xs"
                  color="muted"
                  truncate
                  title={displayDomain}
                  className="block leading-snug"
                >
                  {displayDomain}
                </Text>
              )}
            </Column>
          </Row>
          {showActions && (
            <LinkButton
              href={renderUrl(`/websites/${id}/settings`)}
              variant="ghost"
              size="sm"
              className="relative z-10 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100"
              aria-label={t(labels.edit)}
              tooltip={t(labels.edit)}
              data-test="link-button-edit"
            >
              <Icon size="sm">
                <SquarePen />
              </Icon>
            </LinkButton>
          )}
        </Row>

        <Row alignItems="center" justifyContent="space-between" gap="2">
          <Row alignItems="baseline" gap="1.5" minWidth="0">
            {isChartLoading ? (
              <Skeleton style={{ width: 72, height: 26 }} />
            ) : (
              <>
                <Text
                  size="2xl"
                  weight="bold"
                  color={total === 0 ? 'muted' : undefined}
                  className="tabular-nums leading-none tracking-tight"
                  title={total.toLocaleString()}
                >
                  {formatLongNumber(total)}
                </Text>
                <Text size="sm" color="muted" transform="lowercase">
                  {t(labels.visitors)}
                </Text>
              </>
            )}
          </Row>
          <Badge variant="secondary" className="tabular-nums text-muted-foreground">
            7d
          </Badge>
        </Row>
      </Column>

      <WebsiteCardChart values={values} isLoading={isChartLoading} />
    </Panel>
  );
}

export function WebsiteCardSkeleton() {
  return (
    <Panel className="overflow-hidden" paddingX="0" paddingY="0" gap="0">
      <Column paddingX="5" paddingTop="5" paddingBottom="4" gap="5">
        <Row alignItems="center" gap="3" className="min-h-9">
          <Skeleton style={{ width: 36, height: 36, borderRadius: 8, flexShrink: 0 }} />
          <Column gap="2" flexGrow="1">
            <Skeleton style={{ width: '58%', height: 15 }} />
            <Skeleton style={{ width: '38%', height: 12 }} />
          </Column>
        </Row>
        <Row alignItems="center" justifyContent="space-between" gap="2">
          <Skeleton style={{ width: 96, height: 26 }} />
          <Skeleton style={{ width: 32, height: 20, borderRadius: 9999 }} />
        </Row>
      </Column>
      <WebsiteCardChart isLoading />
    </Panel>
  );
}

/**
 * Builds a monotone cubic Hermite spline (Fritsch-Carlson) so curves stay smooth without
 * overshooting peaks or dipping below the baseline.
 */
function buildSmoothPath(points: { x: number; y: number }[]) {
  if (points.length === 0) {
    return '';
  }

  if (points.length === 1) {
    return `M ${points[0].x},${points[0].y}`;
  }

  const n = points.length;
  const dx = points[1].x - points[0].x;
  const slopes = Array.from({ length: n - 1 }, (_, i) => (points[i + 1].y - points[i].y) / dx);
  const tangents = new Array<number>(n);

  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    tangents[i] = slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
  }

  for (let i = 0; i < n - 1; i++) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const h = Math.hypot(a, b);

      if (h > 3) {
        const scale = 3 / h;
        tangents[i] = scale * a * slopes[i];
        tangents[i + 1] = scale * b * slopes[i];
      }
    }
  }

  const segments = [`M ${points[0].x},${points[0].y}`];

  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cp1x = p0.x + dx / 3;
    const cp1y = p0.y + (tangents[i] * dx) / 3;
    const cp2x = p1.x - dx / 3;
    const cp2y = p1.y - (tangents[i + 1] * dx) / 3;

    segments.push(`C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p1.x},${p1.y}`);
  }

  return segments.join(' ');
}

/** Visitors over the last 7 days as a smooth filled line chart, flush to the sides and bottom. */
function WebsiteCardChart({ values = [], isLoading }: { values?: number[]; isLoading?: boolean }) {
  const gradientId = useId();

  const { line, area, hasActivity } = useMemo(() => {
    const top = 12;
    const bottom = CHART_HEIGHT - 4;
    const mid = CHART_HEIGHT / 2;
    const max = Math.max(...values, 0);

    if (!values.length || max === 0) {
      const flatLine = `M 0,${mid} L ${CHART_WIDTH},${mid}`;

      return {
        line: flatLine,
        area: `${flatLine} L ${CHART_WIDTH},${CHART_HEIGHT} L 0,${CHART_HEIGHT} Z`,
        hasActivity: false,
      };
    }

    const series = values.length === 1 ? [values[0], values[0]] : values;
    const points = series.map((value, index) => ({
      x: (index / (series.length - 1)) * CHART_WIDTH,
      y: bottom - (value / max) * (bottom - top),
    }));
    const smoothLine = buildSmoothPath(points);

    return {
      line: smoothLine,
      area: `${smoothLine} L ${CHART_WIDTH},${CHART_HEIGHT} L 0,${CHART_HEIGHT} Z`,
      hasActivity: true,
    };
  }, [values]);

  if (isLoading) {
    return (
      <div className="flex items-end" style={{ height: CHART_HEIGHT }} aria-hidden="true">
        <Skeleton style={{ width: '100%', height: 32, borderRadius: 0, opacity: 0.4 }} />
      </div>
    );
  }

  const strokeColor = hasActivity ? 'var(--primary)' : 'var(--muted-foreground)';

  return (
    <svg
      width="100%"
      height={CHART_HEIGHT}
      viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="block"
      data-empty={hasActivity ? undefined : 'true'}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity={hasActivity ? 0.22 : 0.14} />
          <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path
        d={area}
        fill={`url(#${gradientId})`}
        className={
          hasActivity
            ? 'opacity-85 transition-opacity duration-150 group-hover:opacity-100'
            : undefined
        }
      />
      <path
        d={line}
        fill="none"
        stroke={strokeColor}
        strokeOpacity={hasActivity ? undefined : 0.35}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className={
          hasActivity
            ? 'opacity-85 transition-opacity duration-150 group-hover:opacity-100'
            : undefined
        }
      />
    </svg>
  );
}
