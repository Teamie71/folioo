// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type SVGProps, useId } from 'react';

export function ProfileKakaoAccountIcon(props: SVGProps<SVGSVGElement>) {
  const svgId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={20}
      height={20}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      style={{
        display: 'block',
      }}
      viewBox="0 0 20 20"
      {...props}
    >
      <circle cx={10} cy={10} r={10} fill="#FEE500" />
      <g clipPath={`url(#${svgId})`}>
        <path
          fill="#000"
          fillRule="evenodd"
          d="M10 4.4c-3.314 0-6 2.075-6 4.635 0 1.592 1.039 2.995 2.621 3.83l-.666 2.431c-.058.215.187.386.376.262l2.918-1.926q.369.037.751.038c3.314 0 6-2.075 6-4.635S13.314 4.4 10 4.4"
          clipRule="evenodd"
        />
      </g>
      <defs>
        <clipPath id={svgId}>
          <path fill="#fff" d="M4 4h12v12H4z" />
        </clipPath>
      </defs>
    </svg>
  );
}
