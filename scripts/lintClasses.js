// Class lint: every class used in the views (src/views/**/*.hbs) must be defined
// somewhere (copied from melinda-ui-design, scripts/lintClasses.js).
//
// A class is known when it is
//   - a selector in the CSS of melinda-ui-commons (src/styles) or of the viewer
//     (src/styles),
//   - a part of the documented markup in the comments of the commons CSS
//     (<span class="switch-label">, <a class="link link-external">): a class
//     that names a part of a component, without styles of its own, or
//   - a script hook: a selector or class name in a string of the scripts of
//     melinda-ui-commons (src/scripts) or of the viewer (src/scripts).
//
// melinda-ui-commons is read from node_modules, or from SHARED_PUBLIC_LOCATION
// (relative to src/ and dist/, like the server) to check against a local checkout:
//   SHARED_PUBLIC_LOCATION=../../ui-update/melinda-ui-commons/src npm run lint:classes
//
// Font Awesome icon classes (fa-list) are checked against css/all.css of
// FONT_AWESOME_LOCATION, by default melinda-ui-design's licensed copy next to
// this repo (like npm run dev:stub). The Pro files are never in this repo.
//
// Exits with 1 and lists the unknown classes with the files that use them.

import fs from 'fs';
import path from 'path';

const root = path.resolve(import.meta.dirname, '..');
const commonsSrc = process.env.SHARED_PUBLIC_LOCATION
  ? path.resolve(root, 'src', process.env.SHARED_PUBLIC_LOCATION)
  : path.resolve(root, 'node_modules/@natlibfi/melinda-ui-commons/src');

const fontAwesomeCss = path.join(process.env.FONT_AWESOME_LOCATION || path.resolve(root, '../melinda-ui-design/src/vendor/fontawesome'), 'css/all.css');
const cssDirs = [path.join(commonsSrc, 'styles'), path.join(root, 'src/styles')];
const scriptDirs = [path.join(commonsSrc, 'scripts'), path.join(root, 'src/scripts')];
const viewDir = path.join(root, 'src/views');

const listFiles = (dir, extensions) => {
  if (!fs.existsSync(dir)) {
    throw new Error(`Directory not found: ${dir}`);
  }
  return fs.readdirSync(dir, {withFileTypes: true, recursive: true})
    .filter(entry => entry.isFile() && extensions.some(extension => entry.name.endsWith(extension)))
    .map(entry => path.join(entry.parentPath, entry.name));
};

const classSelector = /\.(-?[_a-zA-Z][\w-]*)/gu;

// The class attributes of the markup examples in the comments of a stylesheet
const documentedClasses = text => [...text.matchAll(/\/\*[\s\S]*?\*\//gu)]
  .flatMap(comment => [...comment[0].matchAll(/\bclass="([^"]*)"/gu)])
  .flatMap(match => match[1].split(/\s+/u));

const cssClasses = text => {
  const css = text
    .replace(/\/\*[\s\S]*?\*\//gu, '')
    .replace(/url\([^)]*\)/gu, '')
    .replace(/"[^"\n]*"|'[^'\n]*'/gu, '');
  return [...css.matchAll(classSelector)].map(match => match[1]);
};

// Selectors ('.menu-open', '[data-x] .y') and plain class names
// (classList.add('is-open'), className = 'a b') in the strings of a script
const scriptClasses = text => {
  const strings = [...text.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/gu)].map(match => match[1] ?? match[2] ?? match[3]);
  return strings.flatMap(string => [
    ...[...string.matchAll(classSelector)].map(match => match[1]),
    ...string.split(/\s+/u).filter(word => (/^[a-z][\w-]*$/u).test(word))
  ]);
};

// The class attributes of a view. Block helpers ({{#if}}, {{else}}, {{/if}})
// separate class names; a class name built from an expression (border-on-{{border}})
// can not be checked and is skipped.
const viewClasses = text => [...text.matchAll(/\bclass="([^"]*)"/gu)].flatMap(match => {
  const value = match[1]
    .replace(/\{\{[^}]*\}\}/gu, block => ((/^\{\{(?:[#/^]|else\b)/u).test(block) ? ' ' : '{{}}'));
  return value.split(/\s+/u).filter(word => word && !word.includes('{{') && !word.includes('}}'));
}).filter(name => (/^-?[_a-zA-Z][\w-]*$/u).test(name));

if (!fs.existsSync(fontAwesomeCss)) {
  throw new Error(`Font Awesome CSS not found: ${fontAwesomeCss} (set FONT_AWESOME_LOCATION)`);
}

const known = new Set([
  ...cssClasses(fs.readFileSync(fontAwesomeCss, 'utf8')),
  ...cssDirs.flatMap(dir => listFiles(dir, ['.css'])).flatMap(file => cssClasses(fs.readFileSync(file, 'utf8'))),
  ...listFiles(path.join(commonsSrc, 'styles'), ['.css']).flatMap(file => documentedClasses(fs.readFileSync(file, 'utf8'))),
  ...scriptDirs.flatMap(dir => listFiles(dir, ['.js', '.mjs'])).flatMap(file => scriptClasses(fs.readFileSync(file, 'utf8')))
]);

const unknown = new Map();
for (const file of listFiles(viewDir, ['.hbs'])) {
  for (const name of viewClasses(fs.readFileSync(file, 'utf8'))) {
    if (!known.has(name)) {
      const files = unknown.get(name) ?? new Set();
      files.add(path.relative(root, file));
      unknown.set(name, files);
    }
  }
}

if (unknown.size === 0) {
  console.log(`lint:classes: no unknown classes (commons: ${commonsSrc})`);
  process.exit(0);
}

console.error(`lint:classes: ${unknown.size} classes used in src/views are not defined in CSS or used by a script (commons: ${commonsSrc}):\n`);
for (const [name, files] of [...unknown].sort(([a], [b]) => a.localeCompare(b))) {
  console.error(`  ${name}\n    ${[...files].join('\n    ')}`);
}
process.exit(1);
