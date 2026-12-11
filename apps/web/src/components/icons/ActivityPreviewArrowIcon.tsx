import type { SVGProps } from 'react';
const SvgActivityPreviewArrowIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg
    xmlns='http://www.w3.org/2000/svg'
    width={11}
    height={25}
    fill='none'
    viewBox='0 0 11 25'
    {...props}
  >
    <path
      stroke='currentColor'
      strokeLinecap='round'
      strokeLinejoin='round'
      strokeWidth={3}
      d='m1.5 1.5 8 11-8 11'
    />
  </svg>
);
export default SvgActivityPreviewArrowIcon;
