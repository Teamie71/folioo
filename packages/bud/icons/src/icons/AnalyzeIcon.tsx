// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { useId } from 'react';
import { type IconProps, resolveIconStyle } from '../icon';

export function AnalyzeIcon({ color, style, ...props }: IconProps) {
  const svgId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={95}
      height={95}
      fill="none"
      viewBox="0 0 95 95"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <path
        fill={`url(#${svgId})`}
        fillRule="evenodd"
        d="M57.146 35.568c11.943 0 21.624 9.673 21.624 21.605 0 3.95-1.06 7.652-2.914 10.838-.485.835-.396 1.903.287 2.586l8.44 8.433a2 2 0 0 1 0 2.83l-2.73 2.728a2 2 0 0 1-2.827 0l-8.445-8.438c-.683-.682-1.75-.77-2.583-.286a21.54 21.54 0 0 1-10.852 2.913c-11.943 0-21.624-9.672-21.624-21.604s9.681-21.605 21.624-21.605m0 7.857c-7.6 0-13.76 6.155-13.76 13.748s6.16 13.748 13.76 13.748 13.761-6.156 13.761-13.748c0-7.593-6.161-13.748-13.76-13.748M29.7 55.209c1.06 0 1.891.903 1.891 1.964q.001 1.733.226 3.407c.17 1.28-.78 2.485-2.07 2.485H10a2 2 0 0 1-2-2v-3.856a2 2 0 0 1 2-2zM21.726 12a2 2 0 0 1 2 2v35.28a2 2 0 0 1-2 2h-7.795a2 2 0 0 1-2-2V14a2 2 0 0 1 2-2zm15.727 15.712a2 2 0 0 1 2 2v8.184a2.1 2.1 0 0 1-.607 1.453 25.5 25.5 0 0 0-6.16 10.404c-.27.887-1.068 1.527-1.995 1.527h-1.033a2 2 0 0 1-2-2V29.712a2 2 0 0 1 2-2zm15.726-7.856a2 2 0 0 1 2 2v8.004c0 1.046-.808 1.907-1.843 2.062a25.4 25.4 0 0 0-6.742 1.99c-1.44.652-3.21-.332-3.21-1.913V21.856a2 2 0 0 1 2-2zm15.727 3.928a2 2 0 0 1 2 2V32c0 1.58-1.77 2.565-3.21 1.912a25.4 25.4 0 0 0-6.742-1.99c-1.035-.154-1.843-1.015-1.843-2.061v-4.076a2 2 0 0 1 2-2z"
        clipRule="evenodd"
        opacity={0.75}
      />
      <defs>
        <linearGradient id={svgId} x1={47} x2={47} y1={12} y2={86} gradientUnits="userSpaceOnUse">
          <stop stopColor="#2959BA" />
          <stop offset={1} stopColor="#BDC5F7" />
        </linearGradient>
      </defs>
    </svg>
  );
}
