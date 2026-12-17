import { Box, Column, type ColumnProps, FloatingTooltip } from '@umami/react-zen';
import { colord } from 'colord';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ComposableMap, Geographies, Geography, ZoomableGroup } from 'react-simple-maps';
import {
  useCountryNames,
  useLocale,
  useMessages,
  useThemeColors,
  useWebsiteMetricsQuery,
} from '@/components/hooks';
import { ISO_COUNTRIES, MAP_FILE } from '@/lib/constants';
import { percentFilter } from '@/lib/filters';
import { formatLongNumber } from '@/lib/format';
import styles from './WorldMap.module.css';

const DEFAULT_MAP_SIZE = { width: 800, height: 600 };
const MAP_CENTER: [number, number] = [0, 44];
const MERCATOR_WIDTH_RADIANS = 2 * Math.PI;
const MERCATOR_HEIGHT_RADIANS = 4.07;

export interface WorldMapProps extends ColumnProps {
  websiteId?: string;
  data?: any[];
}

export function WorldMap({ websiteId, data, style, ...props }: WorldMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(DEFAULT_MAP_SIZE);
  const [tooltip, setTooltipPopup] = useState();
  const { theme, colors } = useThemeColors();
  const { locale } = useLocale();
  const { t, labels } = useMessages();
  const { countryNames } = useCountryNames(locale);
  const visitorsLabel = t(labels.visitors).toLocaleLowerCase(locale);
  const unknownLabel = t(labels.unknown);

  useEffect(() => {
    const node = containerRef.current;

    if (!node) {
      return;
    }

    const updateSize = (width: number, height: number) => {
      const nextWidth = Math.round(width);
      const nextHeight = Math.round(height);

      if (nextWidth <= 0 || nextHeight <= 0) {
        return;
      }

      setSize(prev =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    };

    const rect = node.getBoundingClientRect();
    updateSize(rect.width, rect.height);

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver(entries => {
      const entry = entries[0];
      if (entry) {
        updateSize(entry.contentRect.width, entry.contentRect.height);
      }
    });

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  const projectionConfig = useMemo(() => {
    const scale = Math.min(
      size.width / MERCATOR_WIDTH_RADIANS,
      size.height / MERCATOR_HEIGHT_RADIANS,
    );

    return {
      center: MAP_CENTER,
      scale,
    };
  }, [size.width, size.height]);

  const { data: mapData } = useWebsiteMetricsQuery(websiteId, {
    type: 'country',
  });

  const metrics = useMemo(
    () => (data || mapData ? percentFilter((data || mapData) as any[]) : []),
    [data, mapData],
  );

  const getFillColor = (code: string) => {
    if (code === 'AQ') return;
    const country = metrics?.find(({ x }) => x === code);

    if (!country) {
      return colors.map.fillColor;
    }

    return colord(colors.map.baseColor)
      [theme === 'light' ? 'lighten' : 'darken'](0.4 * (1.0 - country.z / 100))
      .toHex();
  };

  const getOpacity = (code: string) => {
    return code === 'AQ' ? 0 : 1;
  };

  const handleHover = (code: string) => {
    if (code === 'AQ') return;
    const country = metrics?.find(({ x }) => x === code);
    setTooltipPopup(
      `${countryNames[code] || unknownLabel}: ${formatLongNumber(
        country?.y || 0,
      )} ${visitorsLabel}` as any,
    );
  };

  return (
    <Column
      width="100%"
      height="100%"
      flexGrow={1}
      position="relative"
      overflow="hidden"
      {...props}
      data-tip=""
      data-for="world-map-tooltip"
      style={
        {
          minHeight: 360,
          borderRadius: 'inherit',
          '--map-hover-color': colors.map.hoverColor,
          ...style,
        } as CSSProperties
      }
    >
      <div
        ref={containerRef}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          flex: 1,
          minHeight: 360,
        }}
      >
        <ComposableMap
          width={size.width}
          height={size.height}
          projection="geoMercator"
          projectionConfig={projectionConfig}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            display: 'block',
          }}
        >
          <ZoomableGroup zoom={1} minZoom={0.7} center={MAP_CENTER}>
            <Geographies geography={`${process.env.basePath || ''}${MAP_FILE}`}>
              {({ geographies }) => {
                return geographies.map(geo => {
                  const code = ISO_COUNTRIES[geo.id];

                  return (
                    <Geography
                      key={geo.rsmKey}
                      geography={geo}
                      fill={getFillColor(code)}
                      stroke={colors.map.strokeColor}
                      opacity={getOpacity(code)}
                      className={styles.geography}
                      onMouseOver={() => handleHover(code)}
                      onMouseOut={() => setTooltipPopup(null)}
                    />
                  );
                });
              }}
            </Geographies>
          </ZoomableGroup>
        </ComposableMap>
      </div>
      {tooltip &&
        typeof document !== 'undefined' &&
        createPortal(
          <FloatingTooltip style={{ backgroundColor: 'transparent', padding: 0, zIndex: 60 }}>
            <Box
              style={{ backgroundColor: 'rgba(0,0,0,0.8)', color: 'white' }}
              padding
              borderRadius="md"
            >
              {tooltip}
            </Box>
          </FloatingTooltip>,
          document.body,
        )}
    </Column>
  );
}
