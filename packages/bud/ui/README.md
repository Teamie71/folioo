# BUD UI

BUD는 Folioo에서 시작한 독립 디자인 시스템이다. UI 패키지는 공용 React 컴포넌트와 상황별 사용 예제를 제공한다. 현재 단계에서는 패키지의 빌드·배포, 웹에서의 import, 예제 설치 환경을 준비한다. Button, Modal, TextField, Select, Alert, Files, Card, Content, Navigation의 제품 컴포넌트는 후속 작업에서 구현한다.

## 컴포넌트 공개 API

- 확정된 Figma와 컴포넌트 명세를 기준으로 용도, 필수·선택 Props, 기본값, 지원 조합을 실제 TypeScript API와 맞춘다. 화면 상태와 이벤트는 누가 값과 동작을 제공하는지 명시한다.
- 공용 컴포넌트에는 BUD 시맨틱 토큰과 공통 동작을 적용한다. 제품의 API 호출, 이동 경로, 화면별 정책은 사용 화면에서 연결한다.
- 컴포넌트, 공개 Props 타입, 필요한 CSS를 패키지의 공개 경로에서 제공한다. 호출부와 예제는 해당 경로에서 import한다.

스타일과 캡처 대조 기준은 [웹 UI 구현 가이드](../../../apps/web/docs/ui-implementation.md)를, 토큰 사용은 [BUD 토큰 README](../tokens/README.md)를 따른다.

## 상황별 사용 예제

컴포넌트 제작자는 실제 화면에서 반복되는 사용 방식과 같은 카테고리의 조합을 실행 가능한 TSX 예제로 제공한다. 예를 들어 PDF 텍스트 추출 예제는 파일 선택, 추출 확인, 진행 안내, 실패 후 재시도를 연결하고, 제품 화면이 실제 추출 요청을 전달할 위치를 코드에 보여준다.

- 예제는 `@bud-design/ui`에서 공개 컴포넌트를 import한다. 어떤 Props와 자식 요소를 선택하는지, 상태와 콜백을 어떻게 연결하는지 코드로 보여준다.
- 파일 머리말에 적용 상황, Figma 링크, 호환되는 패키지 버전을 적는다. 화면의 데이터나 API 요청은 호출부에서 전달할 수 있게 한다.
- 원본 TSX는 패키지의 `examples/<카테고리>/`에 두고, [`registry.json`](./registry.json)에 예제 이름과 원본 경로 목록을 등록한다. 조합 예제는 여러 TSX 경로를 같은 항목에 적으면 각 파일이 해당 카테고리에 설치된다.
- 카테고리 디렉토리는 `Alert`, `Button`, `Card`, `Content`, `Files`, `Modal`, `Navigation`, `Select`, `TextField`를 사용한다.

## 빌드 및 사용

저장소 루트에서 UI 패키지와 의존 토큰을 빌드한다.

```sh
mise exec -- pnpm --filter @bud-design/ui... build
```

Folioo 웹에는 패키지가 workspace로 연결되며 토큰과 UI의 스타일시트는 [전역 CSS](../../../apps/web/src/styles/globals.css)에서 불러온다. 예를 들어 `registry.json`에 `"file-picker": ["Files/file-picker.tsx"]`를 등록하면 저장소 루트에서 아래 명령으로 `apps/web/components/bud/Files/file-picker.tsx`를 추가할 수 있다. 이미 그 경로에 파일이 있으면 기존 파일을 유지한다.

```sh
pnpm bud add file-picker
```

외부 프로젝트는 공개된 `@bud-design/tokens`와 `@bud-design/ui` 패키지를 설치한 뒤 각각의 `style.css`를 앱 진입점에서 순서대로 불러온다. 프로젝트 루트에서 `pnpm exec bud-design add file-picker`를 실행하면 설치한 패키지 버전에 포함된 TSX를 `components/bud/Files/`에 추가한다.

UI를 릴리스할 때는 대응하는 토큰 버전의 배포를 확인하고 `pnpm publish`를 사용한다. pnpm은 workspace 의존성을 배포 버전 범위로 변환한다. 패키지에는 실행 코드, 예제 목록, 원본 TSX가 함께 포함된다.

## 환경 검증

검증용 컴포넌트와 예제 한 쌍으로 패키지 빌드, 타입과 CSS 내보내기, 웹의 workspace 연결을 확인한다. 배포 산출물을 설치한 별도 프로젝트에서도 공개 경로로 import해 빌드하고, `add`로 설치한 TSX 예제가 같은 공개 API와 CSS로 동작하는지 확인한다.
