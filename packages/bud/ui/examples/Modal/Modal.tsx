/**
 * Modal (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - open            : boolean                     (필수)
 * - onOpenChange    : (open: boolean) => void     (필수)
 * - title           : string                      (필수)
 * - showDescription : boolean                     (기본 false)
 * - description     : string
 * - dismiss         : 'default' | 'auto'          (기본 'default', 'auto'는 1초 후 자동 닫힘)
 *
 * @example 조합
 * ```tsx
 * <Modal open={open} onOpenChange={setOpen} title="저장되었어요." />
 * <Modal open={open} onOpenChange={setOpen} title="안내" showDescription description="세부 안내 문구" />
 * <Modal open={open} onOpenChange={setOpen} title="복사되었어요." dismiss="auto" />
 * ```
 */
export { Modal } from '@bud-design/ui';
export type { ModalProps } from '@bud-design/ui';
