// svg/*.svg → src/icons/*.tsx, src/index.ts 생성 및 examples/Icons/index.ts 동기화
// 사용법: pnpm --filter @bud-design/icons generate:icons
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const pkgDir = fileURLToPath(new URL('../', import.meta.url));
const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const iconsDir = join(pkgDir, 'src', 'icons');
const indexFile = join(pkgDir, 'src', 'index.ts');
const exampleFile = join(pkgDir, 'examples', 'Icons', 'index.ts');
const svgrPath = require.resolve('@svgr/cli/bin/svgr');
const prettierPath = require.resolve('prettier/bin/prettier.cjs');
const prettierConfig = join(repoRoot, '.prettierrc.json');

const GENERATED_HEADER =
  '// 이 파일은 scripts/generate-icons.mjs가 svg/에서 생성했습니다. 직접 수정하지 마세요.\n';

/**
 * SVG 내부의 고정 색상을 @bud-design/tokens CSS 변수(+ fallback)로 치환합니다.
 * 토큰과 연결할 다색·그라데이션 색상이 추가되면 여기에 등록하세요.
 */
const TOKEN_COLOR_MAP = {
  '#93B3F4': 'var(--bud-color-gradient-top, #93B3F4)',
  '#5060C5': 'var(--bud-color-gradient-bottom, #5060C5)',
  '#fff': 'var(--bud-color-icon-inverse, #FFFFFF)',
  '#FFFFFF': 'var(--bud-color-icon-inverse, #FFFFFF)',
};

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyTokenColors(code) {
  let result = code;
  for (const [hex, tokenVar] of Object.entries(TOKEN_COLOR_MAP)) {
    const pattern = new RegExp(`(["'])${escapeRegExp(hex)}\\1`, 'gi');
    result = result.replace(pattern, `"${tokenVar}"`);
  }
  return result;
}

function injectIconStyle(svgBody, componentName) {
  const spreadIndex = svgBody.indexOf('{...props}');
  if (spreadIndex === -1) {
    throw new Error(`Could not find "{...props}" on <svg> in generated ${componentName}.tsx`);
  }

  const openTagEnd = svgBody.indexOf('>', spreadIndex);
  if (openTagEnd === -1) {
    throw new Error(`Could not find end of <svg> opening tag in generated ${componentName}.tsx`);
  }

  let openTag = svgBody.slice(0, openTagEnd + 1);
  const rest = svgBody.slice(openTagEnd + 1);

  const styleAttrPattern = /\s*style=\{\{(\s*[\s\S]*?\s*)\}\}/;
  const styleMatch = openTag.match(styleAttrPattern);
  let styleCall = 'resolveIconStyle(color, style)';

  if (styleMatch) {
    openTag = openTag.replace(styleAttrPattern, '');
    styleCall = `resolveIconStyle(color, style, { ${styleMatch[1].trim()} })`;
  }

  openTag = openTag.replace('{...props}', `{...props} style={${styleCall}}`);
  return `${openTag}${rest}`;
}

function transformSvgComponent(rawCode, componentName) {
  let code = applyTokenColors(rawCode);

  // SVG 내부에서 url(#...)로 참조되는 id를 찾아 React useId()로 치환
  const referencedIds = [...new Set([...code.matchAll(/url\(#([^)"']+)\)/g)].map((m) => m[1]))];
  const usesHook = referencedIds.length > 0;
  const idDecls = [];

  referencedIds.forEach((svgId, index) => {
    const varName = referencedIds.length === 1 ? 'svgId' : `svgId${index + 1}`;
    idDecls.push(`  const ${varName} = useId();`);

    const idAttrPattern = new RegExp(`id=(["'])${escapeRegExp(svgId)}\\1`, 'g');
    // JSX 속성(fill="url(#id)")은 중괄호 포함, style 객체 값(fill: "url(#id)")은 템플릿 리터럴만 치환
    const jsxUrlRefPattern = new RegExp(`=(["'])url\\(#${escapeRegExp(svgId)}\\)\\1`, 'g');
    const exprUrlRefPattern = new RegExp(`(["'])url\\(#${escapeRegExp(svgId)}\\)\\1`, 'g');
    code = code
      .replace(idAttrPattern, `id={${varName}}`)
      .replace(jsxUrlRefPattern, `={\`url(#\${${varName}})\`}`)
      .replace(exprUrlRefPattern, `\`url(#\${${varName}})\``);
  });

  // SVGR의 default export 화살표 함수를 PascalCase named function export로 변환
  const svgBodyMatch = code.match(/(<svg[\s\S]*<\/svg>)/);
  if (!svgBodyMatch) {
    throw new Error(`Could not extract <svg> element from generated ${componentName}.tsx`);
  }

  const svgBody = injectIconStyle(svgBodyMatch[1], componentName);

  const imports = [];
  if (usesHook) {
    imports.push("import { useId } from 'react';");
  }
  imports.push("import { type IconProps, resolveIconStyle } from '../icon';");

  const hookBlock = usesHook ? `${idDecls.join('\n')}\n\n` : '';

  return `${GENERATED_HEADER}${imports.join('\n')}

export function ${componentName}({ color, style, ...props }: IconProps) {
${hookBlock}  return (
    ${svgBody}
  );
}
`;
}

function syncExamplesFile(iconNames) {
  const existingComments = new Map();

  if (existsSync(exampleFile)) {
    const current = readFileSync(exampleFile, 'utf8');
    const entryPattern =
      /(?:\/\*\*\s*([\s\S]*?)\s*\*\/\s*)?export\s*\{\s*(\w+)\s*\}\s*from\s*['"]@bud-design\/icons['"];/g;
    for (const match of current.matchAll(entryPattern)) {
      const [, comment, name] = match;
      if (comment) existingComments.set(name, comment.trim());
    }
  }

  const lines = [
    '// BUD(@bud-design/icons)에서 관리되는 아이콘입니다. 추가·수정은 @bud-design/icons 패키지에서 진행하세요.',
    "export type { IconColor, IconProps } from '@bud-design/icons';",
    '',
  ];

  for (const name of iconNames) {
    const comment = existingComments.get(name) ?? `${name} 아이콘`;
    lines.push(`/** ${comment} */`);
    lines.push(`export { ${name} } from '@bud-design/icons';`);
  }

  writeFileSync(exampleFile, `${lines.join('\n')}\n`);
}

const tempDir = mkdtempSync(join(pkgDir, 'src', '.icons-'));

try {
  execFileSync(
    process.execPath,
    [
      svgrPath,
      '--config-file',
      '.svgrrc.json',
      '--no-index',
      '--no-prettier',
      '--out-dir',
      tempDir,
      '--',
      'svg',
    ],
    { cwd: pkgDir, stdio: 'inherit' },
  );

  const files = readdirSync(tempDir)
    .filter((file) => file.endsWith('.tsx'))
    .sort((a, b) => a.localeCompare(b));

  const iconNames = [];

  for (const file of files) {
    const componentName = basename(file, '.tsx');
    if (!/^[A-Z][A-Za-z0-9]*$/.test(componentName)) {
      throw new Error(
        `Invalid SVG filename "${file}". Icon SVG files in svg/ must use PascalCase (e.g. CloseIcon.svg).`,
      );
    }

    const filePath = join(tempDir, file);
    const transformed = transformSvgComponent(readFileSync(filePath, 'utf8'), componentName);
    writeFileSync(filePath, transformed);
    iconNames.push(componentName);
  }

  // 임시 아이콘 파일을 먼저 포맷·검증해 실패 시 기존 src/icons·index.ts가 깨지지 않도록 보장
  execFileSync(process.execPath, [prettierPath, '--config', prettierConfig, '--write', tempDir], {
    cwd: repoRoot,
    stdio: 'inherit',
  });

  const indexContent = [
    GENERATED_HEADER.trimEnd(),
    "export { ICON_COLOR, type IconColor, type IconProps } from './icon';",
    ...iconNames.map((name) => `export { ${name} } from './icons/${name}';`),
    '',
  ].join('\n');

  rmSync(iconsDir, { recursive: true, force: true });
  renameSync(tempDir, iconsDir);

  writeFileSync(indexFile, indexContent);
  syncExamplesFile(iconNames);

  execFileSync(
    process.execPath,
    [prettierPath, '--config', prettierConfig, '--write', indexFile, exampleFile],
    { cwd: repoRoot, stdio: 'inherit' },
  );

  console.log(`Generated ${iconNames.length} icons in @bud-design/icons.`);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
