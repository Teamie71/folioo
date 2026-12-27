/**
 * ActionButton (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - size         : 'xs' | 's' | 'm' | 'l' | 'xl' | 'modal'                    (기본 'l')
 * - variant      : 'primary' | 'brandOutline' | 'neutralOutline' | 'ghost'
 *                  | 'elevated' | 'gradient' | 'criticalSubtle'               (기본 'primary')
 * - icon         : ReactNode
 * - iconPosition : 'leading' | 'trailing'                                     (기본 'leading')
 * - width        : 'hug' | 'fill'                                             (기본 'hug')
 * - href         : string                                                     (지정 시 <a>)
 * - disabled     : boolean                                                    (기본 false)
 * - loading      : boolean                                                    (기본 false)
 *
 * @example 조합
 * ```tsx
 * // XS
 * <ActionButton size="xs" variant="neutralOutline" icon={<Icon />}>전체 유형 보기</ActionButton>
 *
 * // S
 * <ActionButton size="s" variant="brandOutline" icon={<Icon />} iconPosition="trailing">다음 단계</ActionButton>
 * <ActionButton size="s" variant="ghost" icon={<Icon />}>이전 문항</ActionButton>
 *
 * // M
 * <ActionButton size="m" variant="neutralOutline" icon={<Icon />}>활동 삭제</ActionButton>
 * <ActionButton size="m" variant="criticalSubtle" disabled>선택한 블록 삭제</ActionButton>
 *
 * // L
 * <ActionButton size="l" variant="primary" icon={<Icon />} loading>정리 시작</ActionButton>
 * <ActionButton size="l" variant="primary" width="fill">가입하기</ActionButton>
 * <ActionButton size="l" variant="neutralOutline">결과 공유하기</ActionButton>
 * <ActionButton size="l" variant="gradient">시작하기</ActionButton>
 *
 * // XL
 * <ActionButton size="xl" variant="elevated" icon={<Icon />}>새 첨삭 시작하기</ActionButton>
 *
 * // Modal
 * <ActionButton size="modal" variant="neutralOutline" width="fill">취소</ActionButton>
 * <ActionButton size="modal" variant="primary" width="fill" loading>삭제</ActionButton>
 *
 * // Link (href 지정 시 <a>)
 * <ActionButton href="/path" size="xl" variant="elevated" icon={<Icon />}>경험 추가하기</ActionButton>
 * ```
 */
export { ActionButton } from '@bud-design/ui';
export type {
  ActionButtonAsButtonProps,
  ActionButtonAsLinkProps,
  ActionButtonIconPosition,
  ActionButtonProps,
  ActionButtonSize,
  ActionButtonVariant,
  ActionButtonWidth,
} from '@bud-design/ui';
