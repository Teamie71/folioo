/**
 * ErrorState (BUD: @bud-design/ui)
 * 수정은 @bud-design/ui 패키지에서 진행합니다.
 *
 * 콘텐츠를 불러오거나 작업을 완료하지 못했을 때, 실패한 대상과 가능한 다음 행동을 보여준다.
 * 조회가 성공했는데 비어 있는 경우는 EmptyState, 불러오는 중에는 Spinner를 사용한다.
 *
 * Props:
 * - message     : ReactNode                   (필수. \n은 줄바꿈으로 보인다)
 * - appearance  : 'section' | 'chat' | 'page' (기본 'section')
 *     'section': 일반 실패 영역 (color/text/secondary, 간격 spacing/xl)
 *     'chat'   : 에이전트 실패 (align='start' 응답 실패 body2/regular · align='center' 조회 실패 ErrorIcon 24px + body2/semibold)
 *     'page'   : 전체 오류 · 페이지 없음 (color/bg/default, color/text/default)
 * - size        : 's' | 'm'                   (section 전용, 기본 's')
 *     's': 작은 실패 영역 (caption1/regular)
 *     'm': 큰 실패 영역 (header/h5 + body2/regular · 첨삭 생성 실패)
 * - align       : 'center' | 'start'          (section 기본 'center' · chat 기본 'start')
 * - actionAlign : 'center' | 'start'          (section 전용, 생략 시 align을 따름)
 * - layout      : 'desktop' | 'mobile'        (page 전용, 기본 'desktop')
 * - description : ReactNode                   (선택. 내부 <a>는 color/text/link 밑줄 적용)
 * - visual      : ReactNode                   (선택. page 기본 심볼 · chat center 기본 ErrorIcon 24px, null로 숨김)
 * - actions     : ReactNode                   (선택. ActionButton 조합, 간격 spacing/xs)
 * - retrying    : boolean                     (선택, 기본 false. aria-busy 반영)
 * - retryError  : ReactNode                   (선택. 재시도 실패 추가 안내, role="alert")
 *
 * @example PDF 추출 · 기업 분석 생성 실패 (문구 좌측 + 버튼 중앙)
 * ```tsx
 * <ErrorState
 *   align="start"
 *   actionAlign="center"
 *   message={'기업 분석 정보 생성 중 오류가 발생했어요.\n아래 버튼을 눌러 다시 시도해주세요.'}
 *   retrying={retrying}
 *   actions={
 *     <ActionButton size="s" variant="brandOutline" loading={retrying} onClick={retry}>
 *       다시 시도하기
 *     </ActionButton>
 *   }
 * />
 * ```
 *
 * @example 첨삭 생성 실패 (큰 Section · 두 줄 모두 header/h5)
 * ```tsx
 * <ErrorState
 *   size="m"
 *   message={'앗, 포트폴리오 첨삭 중 오류가 발생했어요.\n아래 버튼을 눌러 다시 시도해주세요.'}
 *   actions={
 *     <ActionButton size="s" variant="brandOutline" onClick={retry}>
 *       다시 시도하기
 *     </ActionButton>
 *   }
 * />
 * ```
 *
 * @example 에이전트 응답 실패 (Chat · body2/regular · 간격 spacing/xs)
 * ```tsx
 * <ErrorState
 *   appearance="chat"
 *   message={'앗, 작업 중 오류가 발생했어요.\n아래 버튼을 눌러 다시 시도해 주세요.'}
 *   retrying={retrying}
 *   actions={
 *     <ActionButton size="s" variant="neutralOutline" loading={retrying} onClick={retry}>
 *       다시 시도하기
 *     </ActionButton>
 *   }
 *   retryError={retryFailed ? '다시 시도하지 못했어요. 잠시 후 다시 시도해 주세요.' : undefined}
 * />
 * ```
 *
 * @example 에이전트 채팅 · 리스트 조회 실패 (Chat · align="center" · ErrorIcon 24px · body2/semibold · 간격 spacing/sm)
 * ```tsx
 * <ErrorState
 *   appearance="chat"
 *   align="center"
 *   message="정보를 불러오지 못했어요."
 *   retrying={retrying}
 *   actions={
 *     <ActionButton size="s" variant="neutralOutline" loading={retrying} onClick={retry}>
 *       다시 시도하기
 *     </ActionButton>
 *   }
 * />
 * ```
 *
 * @example 공통 오류 · 페이지 없음 (Page)
 * ```tsx
 * <ErrorState
 *   appearance="page"
 *   layout="desktop"
 *   message="앗, 페이지를 찾을 수 없어요."
 *   description={
 *     <>
 *       <p>잠시 후 다시 시도하거나, 메인 페이지로 이동해 주세요.</p>
 *       <p>
 *         문제가 계속될 경우 <a href="mailto:teamie0701@gmail.com">teamie0701@gmail.com</a> 으로
 *         문의해 주세요.
 *       </p>
 *     </>
 *   }
 *   actions={
 *     <ActionButton size="l" href="/">
 *       메인 페이지로 이동
 *     </ActionButton>
 *   }
 * />
 * ```
 */
export { ErrorState } from '@bud-design/ui';
export type {
  ErrorStateAlign,
  ErrorStateAppearance,
  ErrorStateLayout,
  ErrorStateProps,
  ErrorStateSectionSize,
} from '@bud-design/ui';
