/**
 * Toast (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * 외부 활동 알림은 appearance="floating"(기본), 에이전트 채팅 입력·첨부 오류는 appearance="agent"(anchor 배치 시 앵커 폭 · 뷰포트 가용 폭 추종, inline 배치 시 max 360px)를 쓴다.
 *
 * Props:
 * - appearance   : 'floating' | 'agent'                       (기본 'floating')
 * - message      : ReactNode                                  (필수 · \n 줄바꿈 지원)
 * - open         : boolean                                    (기본 true)
 * - onOpenChange : (open: boolean) => void
 * - showIcon     : boolean                                    (주의 아이콘, 기본 false)
 * - action       : { label, onClick } | { label, href }       (선택 · 밑줄 TextButton, 우측 세로 중앙 고정)
 * - placement    : 'bottomRight' | 'anchor' | 'inline'        (기본 'bottomRight' · 우 20 / 하 24)
 * - anchor       : RefObject<HTMLElement | null>              (placement="anchor" 필수 · 우측 정렬 / 위 20, agent는 앵커 폭과 뷰포트 가용 폭에 맞춤)
 * - duration     : number | null                              (자동 닫힘 ms, 기본 null)
 * - role         : 'status' | 'alert'                         (기본 showIcon ? 'alert' : 'status')
 *
 * @example 조합
 * ```tsx
 * // 플로팅 공유 알림 (Floating · 메시지만 · 우하단 2초)
 * <Toast open={open} onOpenChange={setOpen} message="공유 링크가 복사되었어요." duration={2000} />
 *
 * // 에이전트 채팅 첨부 오류 (Agent · 주의 아이콘 · 입력창 폭 추종 · 2초)
 * <Toast
 *   appearance="agent"
 *   open={open}
 *   onOpenChange={setOpen}
 *   message="파일당 최대 100MB까지 첨부할 수 있어요."
 *   showIcon
 *   placement="anchor"
 *   anchor={inputRef}
 *   duration={2000}
 * />
 *
 * // 플로팅 활동 알림 (Floating · 메시지 + 확인하기 · 우하단 2초)
 * <Toast
 *   open={open}
 *   onOpenChange={setOpen}
 *   message="{활동명} 에이전트가 작업을 완료했어요."
 *   action={{ label: '확인하기', onClick: handleConfirm }}
 *   duration={2000}
 * />
 * ```
 */
export { Toast } from '@bud-design/ui';
export type {
  ToastAction,
  ToastAppearance,
  ToastPlacement,
  ToastProps,
  ToastRole,
} from '@bud-design/ui';
