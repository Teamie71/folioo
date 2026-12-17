// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { useId } from 'react';
import { type IconProps, resolveIconStyle } from '../icon';

export function FileUploadIcon({ color, style, ...props }: IconProps) {
  const svgId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={40}
      height={40}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      viewBox="0 0 40 40"
      {...props}
      style={resolveIconStyle(color, style, { display: 'block' })}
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
          <path fill="var(--bud-color-icon-inverse, #FFFFFF)" d="M0 0h40v40H0z" />
        </clipPath>
      </defs>
    </svg>
  );
}
