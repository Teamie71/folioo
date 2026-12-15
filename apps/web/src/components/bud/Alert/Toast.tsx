/**
 * Toast (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - message      : ReactNode                                  (필수)
 * - open         : boolean                                    (기본 true)
 * - onOpenChange : (open: boolean) => void
 * - showIcon     : boolean                                    (주의 아이콘, 기본 false)
 * - action       : { label, onClick } | { label, href }       (선택 · 밑줄 TextButton)
 * - placement    : 'bottomRight' | 'anchor' | 'inline'        (기본 'bottomRight' · 우 20 / 하 24)
 * - anchor       : RefObject<HTMLElement | null>              (placement="anchor" 필수 · 우측 정렬 / 위 20)
 * - duration     : number | null                              (자동 닫힘 ms, 기본 null)
 * - role         : 'status' | 'alert'                         (기본 showIcon ? 'alert' : 'status')
 *
 * @example 조합
 * ```tsx
 * // 공유 알림 (메시지만 · 우하단 2초)
 * <Toast open={open} onOpenChange={setOpen} message="공유 링크가 복사되었어요." duration={2000} />
 *
 * // 에이전트 입력 한도 · 첨부 오류 (주의 아이콘 · 입력창 기준 3.5초)
 * <Toast
 *   open={open}
 *   onOpenChange={setOpen}
 *   message="입력 가능한 최대 글자수(500자)를 초과했어요."
 *   showIcon
 *   placement="anchor"
 *   anchor={inputRef}
 *   duration={3500}
 * />
 *
 * // 에이전트 작업 완료 (메시지 + 확인하기 · 우하단 6초)
 * <Toast
 *   open={open}
 *   onOpenChange={setOpen}
 *   message="경험 정리 에이전트가 작업을 완료했어요!"
 *   action={{ label: '확인하기', onClick: handleConfirm }}
 *   duration={6000}
 * />
 * ```
 */
export { Toast } from '@bud-design/ui';
export type {
  ToastAction,
  ToastPlacement,
  ToastProps,
  ToastRole,
} from '@bud-design/ui';
