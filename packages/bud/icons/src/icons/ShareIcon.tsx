// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function ShareIcon({ color, style, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={20}
      height={20}
      fill="none"
      viewBox="0 0 20 20"
      {...props}
      style={resolveIconStyle(color, style)}
    >
      <path
        fill="currentColor"
        d="M15 13.4c-.633 0-1.2.25-1.633.641l-5.942-3.458c.042-.191.075-.383.075-.583s-.033-.392-.075-.584L13.3 5.993a2.5 2.5 0 0 0 1.7.675c1.383 0 2.5-1.117 2.5-2.5s-1.117-2.5-2.5-2.5a2.497 2.497 0 0 0-2.5 2.5c0 .2.033.391.075.583L6.7 8.175A2.5 2.5 0 0 0 5 7.5 2.497 2.497 0 0 0 2.5 10c0 1.383 1.117 2.5 2.5 2.5.658 0 1.25-.258 1.7-.675l5.933 3.467a2.4 2.4 0 0 0-.066.541A2.436 2.436 0 0 0 15 18.267a2.436 2.436 0 0 0 2.433-2.434A2.436 2.436 0 0 0 15 13.4"
      />
    </svg>
  );
}
