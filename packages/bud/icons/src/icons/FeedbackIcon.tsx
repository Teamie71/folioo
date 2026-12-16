// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.
import { type IconProps, resolveIconStyle } from '../icon';

export function FeedbackIcon({ color, style, ...props }: IconProps) {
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
        d="M17.5 6.667q.666 0 1.167.5.5.5.5 1.166V10a1.7 1.7 0 0 1-.125.625l-2.5 5.875a1.7 1.7 0 0 1-.625.708A1.63 1.63 0 0 1 15 17.5H8.333q-.687 0-1.176-.49a1.6 1.6 0 0 1-.49-1.177V7.354q0-.333.136-.635.135-.3.364-.532l4.52-4.5q.314-.291.74-.354.429-.062.823.146.395.209.573.583.179.375.073.771l-.938 3.834zM3.333 17.5q-.687 0-1.176-.49a1.6 1.6 0 0 1-.49-1.177v-7.5q0-.687.49-1.176.49-.49 1.176-.49.687-.001 1.178.49T5 8.333v7.5q0 .688-.49 1.178a1.6 1.6 0 0 1-1.177.489"
      />
    </svg>
  );
}
