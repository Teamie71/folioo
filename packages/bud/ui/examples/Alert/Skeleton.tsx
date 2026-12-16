/**
 * Skeleton (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * 로딩 중 콘텐츠가 들어올 자리를 유지한다. 띠 하나만 그리고, 배치와 간격은 각 화면에서 조합한다.
 * 띠는 스크린 리더에 숨겨지므로 묶는 요소에서 로딩 상태를 한 번만 알린다(role="status").
 *
 * Props:
 * - shape     : 'text' | 'block'                  (기본 'text')
 * - textStyle : 'h5' | 'body2' | 'textfield'      (text에서 필수. 들어올 글자의 타이포)
 *     줄 자리는 타이포 줄 높이, 띠는 줄 높이 − 4px(textfield는 20px). 줄을 이어 쌓을 때 간격은 0이다.
 * - height    : number | string                   (block에서 필수)
 * - radius    : 'md' (8) | 'lg' (12)              (block 전용, 기본 'lg')
 * - tone      : 'subtle' | 'strong'               (기본 'subtle')
 *     subtle은 흰 배경 위(경험 본문), strong은 옅은 회색 배경 위(에이전트 패널)
 * - width     : number | string                   (기본 부모 너비. 지정해도 부모보다 넓어지지 않는다)
 *
 * 광택은 2.4초마다 지나가고, 모션 줄이기 설정에서는 정적인 띠만 보인다.
 *
 * @example 경험 본문
 * ```tsx
 * <div role="status" aria-label="콘텐츠 로딩 중">
 *   <Skeleton textStyle="h5" width={94} />
 *   <Skeleton textStyle="body2" width={56} />
 *   <Skeleton textStyle="textfield" width={280} />
 *   <Skeleton textStyle="textfield" />
 * </div>
 * ```
 *
 * @example 에이전트 패널. 말풍선은 모서리만 style로 맞춘다.
 * ```tsx
 * <div role="status" aria-label="대화 내역 불러오는 중">
 *   <Skeleton shape="block" tone="strong" width={186} height={32} style={{ borderRadius: '10px 10px 2px 10px' }} />
 *   <Skeleton textStyle="body2" tone="strong" width={232} />
 * </div>
 * ```
 *
 * @example 모바일 섹션 제목 줄
 * ```tsx
 * <Skeleton shape="block" height={40} radius="md" />
 * ```
 */
export { Skeleton } from '@bud-design/ui';
export type {
  SkeletonProps,
  SkeletonRadius,
  SkeletonShape,
  SkeletonTextStyle,
  SkeletonTone,
} from '@bud-design/ui';
