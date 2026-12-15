/**
 * Snackbar (BUD: @bud-design/ui)
 *
 * 화면에서 조치할 수 있는 안내에 사용한다. 표시 여부와 하단 배치는
 * 호출 화면이 관리한다. 데스크톱은 description을 함께 표시할 수 있다.
 * attention을 켜면 약 2초 간격으로 패널이 짧게 움직인다. 반복을 닫을 수 있도록 onDismiss를 제공한다.
 *
 * @example 경험 정리 PC 로그인 안내
 * {visible && <Snackbar
 *   message="로그인하고 작성하신 내용을 안전하게 보관해 보세요."
 *   description="지금 로그인하면 편집한 내용이 그대로 유지돼요."
 *   action={{ label: '로그인', onClick: saveDraftAndGoToLogin }}
 *   attention
 *   onDismiss={() => setVisible(false)}
 * />}
 *
 * @example 모바일 경험 상세
 * <Snackbar
 *   layout="mobile"
 *   message={'로그인하고 작성하신 내용을\n안전하게 보관해 보세요.'}
 *   action={{ label: '로그인', onClick: saveDraftAndGoToLogin }}
 *   attention
 *   onDismiss={dismiss}
 * />
 */
export {
  Snackbar,
  type SnackbarAction,
  type SnackbarLayout,
  type SnackbarProps,
} from '@bud-design/ui';
