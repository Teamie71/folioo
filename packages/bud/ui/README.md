# BUD UI

BUD는 Folioo에서 시작한 독립 디자인 시스템이다. UI 패키지는 공용 React 컴포넌트와 상황별 사용 예제를 제공한다. 현재 단계에서는 패키지의 빌드·배포, 웹에서의 import, 예제 설치 환경을 준비한다. Button, Modal, TextField, Select, Alert, Files, Card, Content, Navigation의 제품 컴포넌트는 후속 작업에서 구현한다.

## 컴포넌트 공개 API

- 확정된 Figma와 컴포넌트 명세를 기준으로 용도, 필수·선택 Props, 기본값, 지원 조합을 실제 TypeScript API와 맞춘다. 화면 상태와 이벤트는 누가 값과 동작을 제공하는지 명시한다.
- 공용 컴포넌트에는 BUD 시맨틱 토큰과 공통 동작을 적용한다. 제품의 API 호출, 이동 경로, 화면별 정책은 사용 화면에서 연결한다.
- 컴포넌트, 공개 Props 타입, 필요한 CSS를 패키지의 공개 경로에서 제공한다. 호출부와 예제는 해당 경로에서 import한다.

### 신규 컴포넌트 추가 및 확장 원칙

신규 기능이나 화면 요구사항이 생겼을 때는 아래 우선순위로 기존 9개 카테고리(`Alert`, `Button`, `Card`, `Content`, `Files`, `Modal`, `Navigation`, `Select`, `TextField`) 안에서 해결한다. 기능 단위로 새 카테고리를 임의로 늘리지 않는다.

1. **기존 컴포넌트 재사용**: 현재 공개 API와 Props로 표현할 수 있으면 그대로 사용한다.
2. **기존 컴포넌트의 일반화된 속성 확장**: 역할이 겹치는 기존 컴포넌트가 있으면 새 컴포넌트를 만들지 않고 범용 속성(`surface`, `status`, `size`, `visual`, `trailing`, `action` 등)을 추가해 표현한다. 예를 들어 말풍선이나 클릭 가능한 프롬프트 카드는 전용 컴포넌트를 만들지 않고 `Card`의 표면·인터랙션 속성으로 확장하고, 파일 업로드 중·실패 상태는 `FileItem`의 `status`와 `action` 슬롯으로 확장한다.
3. **기존 컴포넌트와 레이아웃 조합**: 패널 상단 헤더(`IconButton` + 제목 + `IconButton`)나 채팅 입력창(`TextField.Input` + `FilePicker` + `FileItem` + `IconButton` + `Toast`)처럼 단순 레이아웃 배치와 기존 컴포넌트 조합으로 구성할 수 있는 영역은 별도 공용 컴포넌트로 감싸지 않는다.
4. **신규 컴포넌트 추가**: 기존 컴포넌트와 역할이 겹치지 않고 조합만으로도 반복 비용이 클 때만 신규 컴포넌트를 추가한다.

- **일반화된 네이밍**: 신규 컴포넌트와 확장 속성 이름은 특정 기능·도메인에 종속된 이름(예: `ChatBubble`, `AgentHeader`) 대신 역할과 형태가 드러나는 일반화된 이름을 사용한다.
- **하위 호환성 유지**: 기존 컴포넌트를 확장할 때는 기존 호출부의 Props, 기본값, 시각 규격이 깨지지 않도록 선택 속성이나 신규 변형으로 추가한다.

### 버튼 공통 눌림 모션

누를 수 있는 버튼은 배경·테두리 유무와 관계없이 모두 같은 눌림 모션을 쓴다. ActionButton(Ghost 포함), IconButton, TextButton, SocialLoginButton이 해당한다.

- 눌리면 `0.95`로 줄어든다. 눌러 들어갈 때 60ms, 손을 뗄 때 180ms `cubic-bezier(0.22, 1, 0.36, 1)`로 움직인다.
- 마우스는 `:active`, 터치는 pointer 이벤트로 처리한다. 스크롤로 터치가 취소되면 원래 크기로 돌아온다.
- Disabled·Loading 상태와 `prefers-reduced-motion: reduce` 환경에서는 움직이지 않는다.
- (저장소 내부 개발용) 새 버튼 컴포넌트는 [`Press.css.ts`](./src/interactions/Press/Press.css.ts)의 `pressable`을 스타일에 합치고 `pressTransition`을 transition 목록에 넣는다. 요소에는 [`PressEvents.ts`](./src/interactions/Press/PressEvents.ts)의 `pressEvents`로 사용처의 pointer 핸들러를 감싸서 넘긴다. 이 파일들은 배포 패키지에 들어 있지 않다.
- 값은 `--bud-press-scale`, `--bud-press-in-duration`, `--bud-press-out-duration`으로 상위 요소에서 바꾼다.

### Hover 전환

Hover로 바뀌는 색·배경·굵기는 기본 `150ms ease-out`으로 전환한다. 시간은 `--bud-hover-duration`으로 상위 요소에서 바꾼다.

- (저장소 내부 개발용) 컴포넌트를 만들 때는 [`Hover.css.ts`](./src/interactions/Hover/Hover.css.ts)의 `hoverTiming`을 transition 목록의 속성 뒤에 붙인다. 이 파일은 배포 패키지에 들어 있지 않고, `hoverTiming`도 공개 API가 아니다.

스타일과 캡처 대조 기준은 [웹 UI 구현 가이드](../../../apps/web/docs/ui-implementation.md)를, 토큰 사용은 [BUD 토큰 README](../tokens/README.md)를 따른다.

## 컴포넌트 설치 파일 (`bud add`)

`@bud-design/ui`는 공용 컴포넌트의 실제 구현과 스타일(vanilla-extract)을 패키지 내부에서 단일 소스로 관리한다. 사용하는 프로젝트에서는 필요한 컴포넌트만 CLI로 설치해 `src/components/bud/<카테고리>/<컴포넌트>.tsx`(루트에 `src/`가 없는 프로젝트는 `components/bud/...`) 경로로 import해 사용한다.

- 설치 파일은 `@bud-design/ui`의 컴포넌트와 공개 Props 타입을 그대로 re-export하며, 파일 상단 JSDoc에 사용 가능한 Props 값과 대표 사용 조합(`@example`)을 정리한다.
- 스타일·토큰·공통 동작 수정은 사용 프로젝트에서 설치 파일을 직접 고치지 않고 BUD 패키지에서 수정·배포해 반영한다.
- 페이지를 새로고침하지 않고 이동하려면 `linkComponent`에 `next/link` 같은 라우터 링크를 전달한다. BUD는 특정 라우터에 의존하지 않으므로 설치 파일을 고치지 않고 컴포넌트를 사용하는 곳에서 전달한다. 현재 `Navbar`·`Sidebar`·`MobileNavbar`·`Footer`·`NavigationItem`·`ActionButton`·`TextButton`·`Banner`가 지원한다.
- 원본 TSX는 패키지의 `examples/<카테고리>/`에 두고, [`registry.json`](./registry.json)에 컴포넌트 이름과 원본 경로 목록을 모두 PascalCase로 등록한다.
- 카테고리 디렉토리는 `Alert`, `Button`, `Card`, `Content`, `Files`, `Icons`, `Modal`, `Navigation`, `Select`, `TextField`를 사용한다.
- 아이콘은 개별 설치 대신 `bud add Icons` 한 번으로 `@bud-design/icons` 전체를 용도 주석과 함께 `src/components/bud/Icons/index.ts`에 설치한다. 아이콘 목록이 갱신되면 `--overwrite` 옵션으로 동기화한다.

## 빌드 및 사용

저장소 루트에서 UI 패키지와 의존 토큰을 빌드한다.

```sh
mise exec -- pnpm --filter @bud-design/ui... build
```

Folioo 웹에는 패키지가 workspace로 연결되며 토큰과 UI의 스타일시트는 [전역 CSS](../../../apps/web/src/styles/globals.css)에서 불러온다. 예를 들어 `registry.json`에 `"ActionButton": ["Button/ActionButton.tsx"]`를 등록하면 저장소 루트에서 아래 명령으로 `apps/web/src/components/bud/Button/ActionButton.tsx`를 추가할 수 있다. 이미 그 경로에 파일이 있으면 기존 파일을 유지한다.

```sh
pnpm bud add ActionButton
pnpm bud add Card
pnpm bud add Modal
pnpm bud add Icons
# 이미 설치된 파일을 최신 템플릿으로 덮어쓸 때
pnpm bud add Icons --overwrite
```

외부 프로젝트는 공개된 `@bud-design/tokens`와 `@bud-design/ui` 패키지를 설치한 뒤 각각의 `style.css`를 앱 진입점에서 순서대로 불러온다. 프로젝트 루트에서 `pnpm exec bud-design add ActionButton`을 실행하면 `src/` 디렉토리 유무에 따라 `src/components/bud/Button/ActionButton.tsx` 또는 `components/bud/Button/ActionButton.tsx`에 추가한다. `bud-design add Icons`로 아이콘 진입점을 설치할 때는 소비 프로젝트에서 `@bud-design/icons`를 직접 import하므로 `pnpm add @bud-design/icons`도 함께 설치해야 한다.

UI를 릴리스할 때는 대응하는 토큰 버전의 배포를 확인하고 `pnpm publish`를 사용한다. pnpm은 workspace 의존성을 배포 버전 범위로 변환한다. 패키지에는 실행 코드, 예제 목록, 원본 TSX가 함께 포함된다.

## 환경 검증

검증용 컴포넌트와 예제 한 쌍으로 패키지 빌드, 타입과 CSS 내보내기, 웹의 workspace 연결을 확인한다. 배포 산출물을 설치한 별도 프로젝트에서도 공개 경로로 import해 빌드하고, `add`로 설치한 TSX 예제가 같은 공개 API와 CSS로 동작하는지 확인한다.
