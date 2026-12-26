/**
 * ConfirmModal (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - open               : boolean                                              (필수)
 * - onOpenChange       : (open: boolean) => void                              (필수)
 * - title              : string                                               (필수)
 * - confirmLabel       : string                                               (필수)
 * - onConfirm          : () => boolean | void | Promise<boolean | void>       (필수, false 반환 시 유지)
 * - cancelLabel        : string                                               (기본 '취소')
 * - onCancel           : () => void
 * - confirmButtonColor : 'primary' | 'default'                                (기본 'primary')
 * - showDescription    : boolean                                              (기본 false)
 * - description        : string
 * - showCloseButton    : boolean                                              (기본 true)
 * - panelClassName     : string                                               (패널 크기·여백을 조정할 때 사용)
 * - errorMessage       : string
 * - lockWhilePending   : boolean                                              (기본 false)
 *
 * PC에서 바깥 배경을 클릭하거나 모바일에서 터치하면 `onOpenChange(false)`로
 * 닫기 요청을 전달합니다. 이때 `onConfirm`은 호출되지 않습니다.
 * `lockWhilePending`이 켜져 있으면 확인 작업이 끝날 때까지 배경을 눌러도 열린 상태를 유지합니다.
 *
 * @example 조합
 * ```tsx
 * <ConfirmModal open={open} onOpenChange={setOpen} title="PDF를 추출할까요?" confirmLabel="추출" onConfirm={handleExtract} />
 * <ConfirmModal open={open} onOpenChange={setOpen} title="활동을 삭제할까요?" showDescription description="삭제하면 복구할 수 없어요." confirmLabel="삭제" confirmButtonColor="default" lockWhilePending onConfirm={handleDelete} />
 * <ConfirmModal
 *   open={open}
 *   onOpenChange={setOpen}
 *   title="새로운 그룹 1 그룹을 정말 삭제하시겠습니까?"
 *   showDescription
 *   description="이 그룹 아래의 활동은 미분류 그룹으로 이동해요."
 *   confirmLabel="삭제"
 *   confirmButtonColor="default"
 *   panelClassName="experience-delete-modal"
 *   onConfirm={handleDelete}
 * />
 * <ConfirmModal open={open} onOpenChange={setOpen} title="삭제 실패" confirmLabel="다시 시도" errorMessage="네트워크 오류가 발생했어요." onConfirm={handleDelete} />
 * ```
 *
 * 경험 정리 삭제 화면처럼 PC에서 500px로 표시할 때 적용하는 CSS입니다.
 * 모바일에서는 공용 패널의 최대 너비 280px을 사용합니다.
 * ```css
 * .experience-delete-modal {
 *   padding-inline: 1rem;
 * }
 *
 * @media (min-width: 48rem) {
 *   .experience-delete-modal {
 *     width: 31.25rem;
 *     padding-inline: 3.75rem;
 *     gap: 1.75rem;
 *   }
 * }
 * ```
 */
export { ConfirmModal } from '@bud-design/ui';
export type { ConfirmModalProps } from '@bud-design/ui';
