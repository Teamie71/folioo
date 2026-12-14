// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import type { SVGProps } from 'react';

export function ProfileNaverAccountIcon(props: SVGProps<SVGSVGElement>) {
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
      <circle cx={10} cy={10} r={10} fill="#03A94D" />
      <path
        fill="#fff"
        fillRule="evenodd"
        d="M11.78 10.353 8.073 5H5v10h3.22V9.649L11.927 15H15V5h-3.22z"
        clipRule="evenodd"
      />
    </svg>
  );
}
