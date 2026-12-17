/**
 * RichText (BUD: @bud-design/ui)
 *
 * 첨삭 결과(총평, JD·기업 분석, 활동 상세 원문)의 읽기용 Markdown을 표시한다.
 * GFM(표·취소선·읽기 전용 체크 목록)과 단일 줄바꿈을 지원하며 임의 HTML은 허용하지 않는다.
 * 배경과 바깥 패딩은 상위 `Card` 또는 화면에서 제공한다.
 *
 * @example 기본 읽기용 Markdown (총평 · JD · 기업 분석)
 * <RichText
 *   markdown={review?.trim() || '--'}
 *   headingLevel={3}
 * />
 *
 * @example 첨삭 활동 상세 원문 인라인 강조 (AST 텍스트 노드 기반)
 * <RichText
 *   markdown={originMarkdown}
 *   headingLevel={4}
 *   annotations={[
 *     { text: '불필요하게 긴 배경 설명입니다.', type: 'reduce' },
 *     { text: '전환율 18% 개선을 이끌었습니다.', type: 'emphasize' },
 *   ]}
 * />
 */
export { RichText } from '@bud-design/ui';
export type {
  RichTextAnnotation,
  RichTextAnnotationType,
  RichTextHeadingLevel,
  RichTextProps,
} from '@bud-design/ui';
