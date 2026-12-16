// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function EditIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={17.29}
      height={20.178}
      fill="none"
      overflow="visible"
      preserveAspectRatio="none"
      viewBox="0 0 17.29 20.178"
      {...props}
      style={resolveIconStyle(color, style, { display: 'block' })}
    >
      <path
        fill="currentColor"
        d="M15.927 15.364a1 1 0 0 1 .117 1.993l-.117.007h-7a1 1 0 0 1-.117-1.993l.117-.007zM13.023.732a2.5 2.5 0 0 1 3.657 3.405l-.122.13L5.662 15.164a1.5 1.5 0 0 1-.32.244l-.12.06-3.804 1.73C.61 17.565-.22 16.78.053 15.973l.04-.1 1.73-3.805a1.5 1.5 0 0 1 .213-.34l.09-.1z"
      />
    </svg>
  );
}
