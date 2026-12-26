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
 * - dismiss         : 'default' | 'auto'          (기본 'default', 'auto'는 2초 후 자동 닫힘)
 *
 * 기본 Modal(`dismiss="default"`)은 PC에서 바깥 배경을 클릭하거나 모바일에서 터치하면
 * `onOpenChange(false)`로 닫기 요청을 전달합니다.
 * `dismiss="auto"`는 배경을 눌러도 열린 상태를 유지하고 2초 후 자동으로 닫힙니다.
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
