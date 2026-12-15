/**
 * InlineNotice (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * Props:
 * - message    : ReactNode                                  (필수)
 * - appearance : 'callout' | 'text'                         (기본 'callout')
 * - tone       : 'info' (callout) | 'error' (text)
 * - surface    : 'default' | 'secondary'                    (callout 전용, 기본 'default')
 * - size       : 'm' | 's'                                  (text 전용, 기본 'm' 16px · 's' 14px)
 * - showIcon   : boolean                                    (기본 아이콘 표시, 기본 false)
 * - icon       : ReactNode                                  (커스텀 16px 아이콘)
 * - action     : { label, onClick } | { label, href }       (선택 · 밑줄 TextButton)
 * - role       : 'note' | 'alert' | 'status'                (기본 callout 'note' · text 'alert')
 *
 * @example 조합
 * ```tsx
 * // 모바일 첨삭 · 경험 목록 PC 전용 안내 (Callout · Info · 연보라 헤더 위 흰 면)
 * <InlineNotice message="새로운 포트폴리오 첨삭은 PC에서만 할 수 있어요." />
 *
 * // 흰 페이지 위 영역 안내 (Callout · Info · 연보라 면)
 * <InlineNotice
 *   surface="secondary"
 *   message="새로운 경험 정리는 PC에서만 할 수 있어요."
 *   action={{ label: '자세히 보기', href: '/guide' }}
 * />
 *
 * // PDF 용량 · 개수 오류, 피드백 문항 오류 (Text · Error · 16px)
 * <InlineNotice
 *   id="pdf-upload-error"
 *   appearance="text"
 *   message="최대 10MB의 PDF 파일만 업로드 가능해요."
 * />
 *
 * // JD · 기업 분석 등 폼 입력 오류 (Text · Error · 14px)
 * <InlineNotice
 *   id="company-name-error"
 *   appearance="text"
 *   size="s"
 *   message="지원 기업명을 입력해주세요."
 * />
 * ```
 */
export { InlineNotice } from '@bud-design/ui';
export type {
  InlineNoticeAction,
  InlineNoticeAppearance,
  InlineNoticeProps,
  InlineNoticeSize,
  InlineNoticeSurface,
  InlineNoticeTone,
} from '@bud-design/ui';
