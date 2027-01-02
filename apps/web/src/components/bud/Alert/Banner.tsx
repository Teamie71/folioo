/**
 * Banner (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * 페이지나 서비스에 적용되는 공지를 상단에 보여준다. 화면 위 고정 배치와
 * 닫은 상태 저장(sessionStorage 등)은 호출 화면이 관리한다.
 *
 * Props:
 * - layout     : 'desktop' | 'mobile'   (기본 'desktop')
 * - tag        : string                 공지 종류. 예: "Beta"
 * - message    : ReactNode              공지 내용. <strong>으로 감싼 부분은 굵게 표시(PC bold · 모바일 semibold)
 * - action     : { label, href?, onClick? }
 *     desktop: 오른쪽 TextButton(M Primary). Hover 밑줄, 눌림 0.95
 *     mobile : 라벨은 그리지 않고 Tag · 메시지 전체가 링크가 된다. 메시지 끝에 "→"를 붙이고
 *              라벨은 링크 이름에 덧붙여 읽힌다.
 *     href가 없으면 버튼으로 렌더링한다.
 * - onDismiss  : () => void             지정하면 닫기(IconButton S)를 표시
 * - closeLabel : string                 (기본 '배너 닫기')
 * - contentWidth : PC 내용 너비(가운데 정렬, 기본 1024px). 화면 그리드에 맞춘다.
 * - linkComponent : 'a' | 라우터 링크   (기본 'a'). next/link를 넘기면 새로고침 없이 이동한다.
 *
 * 배경은 OBT 공지 그라데이션(#FFFDE5 → #FFF1FE)이다.
 * 그 위로 안개 같은 연기가 거의 보이지 않을 만큼 은은하게 떠다닌다. 모션 줄이기 설정에서는 멈춘 채로 보인다.
 *
 * @example OBT 피드백 공지 PC
 * ```tsx
 * {visible && (
 *   <Banner
 *     tag="Beta"
 *     message={<>Beta 기간 한정! 베스트 피드백 선정 시 <strong>배민 1만원권</strong>을 드립니다.</>}
 *     action={{ label: '피드백 남기기 →', href: '/feedback' }}
 *     onDismiss={dismiss}
 *     contentWidth={1056}
 *   />
 * )}
 * ```
 *
 * @example OBT 피드백 공지 모바일
 * ```tsx
 * <Banner
 *   layout="mobile"
 *   tag="Beta"
 *   message={<>사용 후기 남기고, <strong>배민 1만원권</strong> 받기</>}
 *   action={{ label: '피드백 남기기', href: '/feedback' }}
 *   onDismiss={dismiss}
 * />
 * ```
 */
export {
  Banner,
  type BannerAction,
  type BannerLayout,
  type BannerProps,
} from '@bud-design/ui';
