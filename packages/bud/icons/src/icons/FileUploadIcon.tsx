// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type SVGProps, useId } from 'react';

export function FileUploadIcon(props: SVGProps<SVGSVGElement>) {
  const svgId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={40}
      height={40}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      style={{
        display: 'block',
      }}
      viewBox="0 0 40 40"
      {...props}
    >
      <g clipPath={`url(#${svgId})`}>
        <path
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={3}
          d="M30 28.333a8.333 8.333 0 1 0 0-16.666A10.96 10.96 0 1 0 8.333 15a6.667 6.667 0 0 0 0 13.333H10m15-5-5-5-5 5m5-5v20"
        />
      </g>
      <defs>
        <clipPath id={svgId}>
          <path fill="#fff" d="M0 0h40v40H0z" />
        </clipPath>
      </defs>
    </svg>
  );
}
