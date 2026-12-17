/**
 * Video (BUD: @bud-design/ui)
 *
 * 랜딩 시연과 추천 화면의 인라인 영상을 표시한다.
 * 영상·포스터·정지 이미지·대체 이미지가 같은 영역과 잘림 규칙을 공유하며,
 * `showPlaybackControl`을 켜면 영상 중앙에 40×40 원형 재생·일시정지 조작을 제공한다.
 *
 * @example 기본 시연 영상 (Plain · Cover)
 * <Video
 *   src="/videos/experience_template.mp4"
 *   frame="plain"
 *   fit="cover"
 *   autoPlay
 *   muted
 *   loop
 *   playsInline
 *   aspectRatio="16 / 9"
 *   aria-label="경험 정리 시연 영상"
 * />
 *
 * @example 직무 추천 진입 장식 영상 (Contain · 실패/자동재생 거부 시 GIF 대체)
 * <Video
 *   src="/videos/recommendation-intro.mp4"
 *   frame="plain"
 *   fit="contain"
 *   autoPlay
 *   muted
 *   loop
 *   playsInline
 *   decorative
 *   fallbackImage={{ src: '/images/recommendation-intro.gif', alt: '' }}
 *   fallbackOnAutoPlayBlocked
 * />
 *
 * @example 중앙 재생·일시정지 조작 및 모션 줄이기 정지 이미지
 * <Video
 *   src="/videos/correction1.mp4"
 *   frame="rounded"
 *   fit="cover"
 *   showPlaybackControl
 *   aspectRatio="16 / 9"
 *   aria-label="포트폴리오 첨삭 단계 시연"
 * />
 */
export { Video } from '@bud-design/ui';
export type {
  VideoFallbackImage,
  VideoFit,
  VideoFrame,
  VideoProps,
  VideoState,
} from '@bud-design/ui';
