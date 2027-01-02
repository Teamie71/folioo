import { hoverTiming } from '../../../../interactions/Hover/Hover.css';

/** 메뉴 아이콘 · 글자 · 화살표가 함께 쓰는 hover 전환 */
export const iconHoverTransition = `transform ${hoverTiming}`;

/** hover 중인 아이콘: 1px 떠오르며 1.07배 커진다. */
export const iconHoverLiftStyle = { transform: 'translateY(-1px) scale(1.07)' } as const;

/** hover 중인 글자: 아이콘과 같은 비율로 커진다. 3.5%는 커진 만큼 밀어 왼쪽 끝을 고정하는 값이다. */
export const labelHoverLiftStyle = { transform: 'translate(3.5%, -1px) scale(1.07)' } as const;

/** 호버 지원 포인터 장치이면서 모션 줄이기 설정이 꺼진 환경에서만 적용한다. */
export const iconHoverMedia = '(hover: hover) and (prefers-reduced-motion: no-preference)';
