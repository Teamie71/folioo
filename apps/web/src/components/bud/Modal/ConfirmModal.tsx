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
 * - errorMessage       : string
 * - lockWhilePending   : boolean                                              (기본 false)
 *
 * @example 조합
 * ```tsx
 * <ConfirmModal open={open} onOpenChange={setOpen} title="PDF를 추출할까요?" confirmLabel="추출" onConfirm={handleExtract} />
 * <ConfirmModal open={open} onOpenChange={setOpen} title="활동을 삭제할까요?" showDescription description="삭제하면 복구할 수 없어요." confirmLabel="삭제" confirmButtonColor="default" lockWhilePending onConfirm={handleDelete} />
 * <ConfirmModal open={open} onOpenChange={setOpen} title="삭제 실패" confirmLabel="다시 시도" errorMessage="네트워크 오류가 발생했어요." onConfirm={handleDelete} />
 * ```
 */
export { ConfirmModal } from '@bud-design/ui';
export type { ConfirmModalProps } from '@bud-design/ui';
