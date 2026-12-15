// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function ChatSendArrowIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={13.667}
      height={17}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      viewBox="0 0 13.667 17"
      {...props}
      style={resolveIconStyle(color, style, { display: 'block' })}
    >
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}>
        <path d="M6.833 16V1.417M12.667 6.833 6.833 1 1 6.833" />
      </g>
    </svg>
  );
}
