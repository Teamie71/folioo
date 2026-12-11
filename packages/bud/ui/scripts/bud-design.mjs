#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const usage = 'Usage: bud-design add <Component> [--overwrite]';
const [command, name, ...flags] = process.argv.slice(2);
const categories = new Set([
  'Alert',
  'Button',
  'Card',
  'Content',
  'Files',
  'Icons',
  'Modal',
  'Navigation',
  'Select',
  'TextField',
]);

function readTemplate(file) {
  if (file === 'Icons/index.ts') {
    const iconTemplatePath = require.resolve('@bud-design/icons/examples/Icons/index.ts');
    return readFileSync(iconTemplatePath);
  }

  return readFileSync(new URL(`../examples/${file}`, import.meta.url));
}

function hasDirectDependency(pkgName) {
  if (!existsSync('package.json')) return true;
  try {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    if (pkg.name === pkgName) return true;
    return Boolean(
      pkg.dependencies?.[pkgName] ||
      pkg.devDependencies?.[pkgName] ||
      pkg.peerDependencies?.[pkgName],
    );
  } catch {
    return true;
  }
}

function addExample(exampleName, { overwrite = false } = {}) {
  const registry = JSON.parse(readFileSync(new URL('../registry.json', import.meta.url), 'utf8'));

  if (!Object.hasOwn(registry, exampleName)) {
    const names = Object.keys(registry);
    const available = names.length
      ? `Available components: ${names.join(', ')}`
      : 'No components registered.';
    throw new Error(`Unknown component "${exampleName}". ${available}`);
  }

  const baseDir = existsSync('src') ? join('src', 'components', 'bud') : join('components', 'bud');

  const files = registry[exampleName].map((file) => {
    const isComponentFile = /^(?:[A-Z][A-Za-z0-9]*\/)+[A-Z][A-Za-z0-9]*\.tsx$/.test(file);
    const isIconsEntry = file === 'Icons/index.ts';
    const validPath =
      typeof file === 'string' &&
      categories.has(file.split('/')[0]) &&
      (isComponentFile || isIconsEntry);

    if (!validPath) {
      throw new Error(
        `Invalid example path "${file}". Use PascalCase paths starting with one of: ${[...categories].join(', ')}.`,
      );
    }

    return {
      path: join(baseDir, file),
      content: readTemplate(file),
    };
  });

  for (const file of files) {
    mkdirSync(dirname(file.path), { recursive: true });

    if (overwrite) {
      const existed = existsSync(file.path);
      writeFileSync(file.path, file.content);
      console.log(`${existed ? 'Updated' : 'Added'} ${file.path}`);
      continue;
    }

    try {
      writeFileSync(file.path, file.content, { flag: 'wx' });
      console.log(`Added ${file.path}`);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      console.log(`Kept existing file ${file.path} (pass --overwrite to replace)`);
    }
  }

  if (exampleName === 'Icons' && !hasDirectDependency('@bud-design/icons')) {
    console.warn(
      'Note: "@bud-design/icons" is not declared in package.json. Run "pnpm add @bud-design/icons" so imports in Icons/index.ts resolve.',
    );
  }
}

try {
  const overwrite = flags.includes('--overwrite');
  const unknownFlags = flags.filter((flag) => flag !== '--overwrite');

  if (command === '--help' || (command === 'add' && name === '--help')) {
    console.log(usage);
  } else if (command === 'add' && name && !unknownFlags.length) {
    addExample(name, { overwrite });
  } else {
    throw new Error(usage);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
