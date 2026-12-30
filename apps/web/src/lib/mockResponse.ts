/** `?preview=error`로 만든 오류. 재시도하지 않고 바로 오류 화면을 보여 준다. */
export class PreviewError extends Error {}

/**
 * API를 연결하기 전까지 임시 데이터를 응답처럼 돌려준다.
 * 개발 환경에서는 주소에 `?preview=loading | empty | error`를 붙여 화면 상태를 확인한다.
 * `empty`는 목록처럼 빈 상태가 있어 `options.empty`를 넘긴 데이터에만 적용된다.
 *
 * TODO(api): 모든 API를 연결하면 이 파일을 삭제한다.
 */
export async function mockResponse<T>(
  data: T,
  options: { empty?: T } = {},
): Promise<T> {
  if (process.env.NODE_ENV !== 'development') return data;

  const preview = new URLSearchParams(window.location.search).get('preview');
  if (preview === 'loading') return new Promise<T>(() => {});
  if (preview === 'error') throw new PreviewError('preview=error');
  if (preview === 'empty' && options.empty !== undefined) return options.empty;
  return data;
}
