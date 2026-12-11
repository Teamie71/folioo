import type { SVGProps } from 'react';

export function ActivityPreviewArrowIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={11}
      height={25}
      fill="none"
      viewBox="0 0 11 25"
      {...props}
    >
      <path
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={3}
        d="m1.5 1.5 8 11-8 11"
      />
    </svg>
  );
}
