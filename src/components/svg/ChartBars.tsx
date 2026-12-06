import { memo, type SVGProps } from 'react';

const SvgChartBars = memo((props: SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={24}
    height={24}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    {...props}
  >
    <rect x={2} y={12.5} width={4.3} height={7.5} rx={1.5} />
    <rect x={9.85} y={9} width={4.3} height={11} rx={1.5} />
    <rect x={17.7} y={4} width={4.3} height={16} rx={1.5} />
  </svg>
));
export default SvgChartBars;
