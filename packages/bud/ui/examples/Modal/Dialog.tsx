/**
 * Dialog (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - open         : boolean                                                                (필수)
 * - onOpenChange : (open: boolean) => void                                                (필수)
 * - layout       : 'profile' | 'type-traits' | 'feedback-submitted' | 'kakao-connect'     (필수)
 * - title        : string                                                                 (필수)
 * - description  : string
 * - icon         : ReactNode
 * - children     : ReactNode
 * - footer       : ReactNode
 *
 * @example 조합
 * ```tsx
 * <Dialog open={open} onOpenChange={setOpen} layout="profile" title="내 프로필" footer={footer}>{body}</Dialog>
 * <Dialog open={open} onOpenChange={setOpen} layout="type-traits" title="유형 특징">{traits}</Dialog>
 * <Dialog open={open} onOpenChange={setOpen} layout="feedback-submitted" title="피드백이 접수되었어요." description="소중한 의견 감사합니다." icon={<Icon />} />
 * <Dialog open={open} onOpenChange={setOpen} layout="kakao-connect" title="카카오톡 연동" description="안내 문구" footer={cta} />
 * ```
 */
export { Dialog } from '@bud-design/ui';
export type { DialogLayout, DialogProps } from '@bud-design/ui';
