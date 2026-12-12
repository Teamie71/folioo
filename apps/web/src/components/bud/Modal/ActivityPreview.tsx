/**
 * ActivityPreview (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * ActivityPreview Props:
 * - open         : boolean                     (필수)
 * - onOpenChange : (open: boolean) => void     (필수)
 * - title        : string                      (필수)
 * - children     : ReactNode                   (ActivityPreviewSection 조합)
 * - showPrevious : boolean                     (기본: onPrevious 유무)
 * - showNext     : boolean                     (기본: onNext 유무)
 * - onPrevious   : () => void
 * - onNext       : () => void
 *
 * ActivityPreviewSection Props:
 * - title        : string                      (필수)
 * - items        : readonly ActivityPreviewItem[]  (필수, 중첩 children 지원)
 *
 * @example 조합
 * ```tsx
 * <ActivityPreview open={open} onOpenChange={setOpen} title="활동 제목" onPrevious={goPrev} onNext={goNext}>
 *   <ActivityPreviewSection title="주요 성과" items={items} />
 * </ActivityPreview>
 * ```
 */
export { ActivityPreview, ActivityPreviewSection } from '@bud-design/ui';
export type {
  ActivityPreviewItem,
  ActivityPreviewProps,
  ActivityPreviewSectionProps,
} from '@bud-design/ui';
