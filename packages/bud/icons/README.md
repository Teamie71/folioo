# @bud-design/icons

BUD 디자인 시스템의 공용 SVG 아이콘 패키지입니다.

## 설치

```sh
pnpm add @bud-design/icons
```

단독으로 설치한 경우 패키지에서 바로 import해 사용할 수 있습니다.

```tsx
import { CloseIcon, ErrorIcon } from '@bud-design/icons';

<CloseIcon aria-hidden="true" focusable={false} />;
```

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
   - 단색 아이콘은 `currentColor`를 사용합니다.
   - 토큰 CSS 변수와 연결할 다색·그라데이션 색상은 `scripts/generate-icons.mjs`의 `TOKEN_COLOR_MAP`에 등록합니다.
2. 아래 명령으로 `src/icons/*.tsx`, `src/index.ts`, `examples/Icons/index.ts`를 자동 생성·동기화합니다.

```sh
pnpm --filter @bud-design/icons generate:icons
```

3. 필요 시 `examples/Icons/index.ts`에 새로 추가된 아이콘의 용도 주석을 보강한 뒤, 웹 앱에서 `pnpm bud add Icons --overwrite`로 반영합니다.
