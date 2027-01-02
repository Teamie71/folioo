# @bud-design/icons

BUD 디자인 시스템의 공용 SVG 아이콘 패키지입니다.

## 설치

```sh
pnpm add @bud-design/icons
```

단독으로 설치한 경우 패키지에서 바로 import해 사용할 수 있습니다.

```tsx
import { CloseIcon, ErrorIcon } from '@bud-design/icons';

<CloseIcon color="default" aria-hidden="true" focusable={false} />;
<ErrorIcon color="primary" aria-hidden="true" focusable={false} />;
```

모든 아이콘은 공통 `color?: IconColor` 속성(`'default' | 'defaultHover' | 'strong' | 'inverse' | 'selected' | 'primary' | 'error'`)으로 `@bud-design/tokens` 색상을 선택할 수 있습니다. `color`를 생략하면 부모의 `currentColor`를 상속합니다.

`bud-design` CLI로 프로젝트에 아이콘 진입점(`src/components/bud/Icons/index.ts`)을 한 번에 설치하려면 CLI를 제공하는 `@bud-design/ui`도 함께 설치해야 합니다.

```sh
pnpm add @bud-design/icons @bud-design/ui
pnpm exec bud-design add Icons
# 아이콘 목록 갱신 시
pnpm exec bud-design add Icons --overwrite
```

CLI로 설치한 뒤에는 생성된 진입점에서 import해 사용합니다.

```tsx
import { CloseIcon, ErrorIcon } from '@/components/bud/Icons';

<CloseIcon aria-hidden="true" focusable={false} />;
```

## 아이콘 추가·수정 워크플로우

1. `svg/` 디렉토리에 PascalCase 파일명(예: `SearchIcon.svg`)으로 원본 SVG를 추가·수정합니다.
   - 기존 아이콘과 도형이 같으면 재사용합니다. 닫기와 파일 제거는 공통 `CloseIcon`을 쓰고, 접근 가능한 이름과 버튼 외형은 사용처에서 지정합니다.
   - 여러 화면에서 재사용할 범용 도형은 특정 기능명이 아닌 일반화된 이름(예: `CopyIcon`, `ChevronRightIcon`)을 사용합니다. 서비스 고유 기능을 상징하는 아이콘(예: `JobSearchIcon`)만 기능명을 사용합니다.
   - 단색 아이콘은 `currentColor`를 사용합니다. 생성된 컴포넌트가 공통 `color?: IconColor` 토큰 속성을 자동으로 지원합니다.
   - 토큰 CSS 변수와 연결할 다색·그라데이션·내부 반전 색상은 `scripts/generate-icons.mjs`의 `TOKEN_COLOR_MAP`에 등록합니다.
   - 토큰에 없는 시안의 고정 색상은 원본 SVG에 그대로 둡니다.
2. 아래 명령으로 `src/icons/*.tsx`, `src/index.ts`, `examples/Icons/index.ts`를 자동 생성·동기화합니다.

```sh
pnpm --filter @bud-design/icons generate:icons
```

3. 필요 시 `examples/Icons/index.ts`에 새로 추가된 아이콘의 용도 주석을 보강한 뒤, 웹 앱에서 `pnpm bud add Icons --overwrite`로 반영합니다.
