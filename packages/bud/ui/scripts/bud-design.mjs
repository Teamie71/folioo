#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const usage = 'Usage: bud-design add <example>';
const [command, name, ...extra] = process.argv.slice(2);
const categories = new Set([
  'Alert',
  'Button',
  'Card',
  'Content',
  'Files',
  'Modal',
  'Navigation',
  'Select',
  'TextField',
]);

function addExample(exampleName) {
  const registry = JSON.parse(readFileSync(new URL('../registry.json', import.meta.url), 'utf8'));

  if (!Object.hasOwn(registry, exampleName)) {
    const names = Object.keys(registry);
    const available = names.length
      ? `Available examples: ${names.join(', ')}`
      : 'No examples registered.';
    throw new Error(`Unknown example "${exampleName}". ${available}`);
  }

  const files = registry[exampleName].map((file) => {
    const validPath =
      typeof file === 'string' &&
      /^(?:[\w-]+\/)+[\w-]+\.tsx$/.test(file) &&
      categories.has(file.split('/')[0]);

    if (!validPath) {
      throw new Error(
        `Invalid example path "${file}". Start with one of: ${[...categories].join(', ')}.`,
      );
    }

    return {
      path: join('components', 'bud', file),
      content: readFileSync(new URL(`../examples/${file}`, import.meta.url)),
    };
  });

  for (const file of files) {
    mkdirSync(dirname(file.path), { recursive: true });
    try {
      writeFileSync(file.path, file.content, { flag: 'wx' });
      console.log(`Added ${file.path}`);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      console.log(`Kept existing file ${file.path}`);
    }
  }
}

try {
  if (command === '--help' || (command === 'add' && name === '--help')) {
    console.log(usage);
  } else if (command === 'add' && name && !extra.length) {
    addExample(name);
  } else {
    throw new Error(usage);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
