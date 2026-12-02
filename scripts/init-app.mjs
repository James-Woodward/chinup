#!/usr/bin/env node
/**
 * Personalise a fresh copy of the template.
 *
 *   node scripts/init-app.mjs <app-name> "<one-line description>" [github-user] [author]
 *
 * github-user and author default to `gh`/git config when available.
 */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const [name, description, userArg, authorArg] = process.argv.slice(2);

if (!name || !description || !/^[a-z0-9][a-z0-9-]*$/.test(name)) {
  console.error(
    'Usage: node scripts/init-app.mjs <app-name> "<description>" [github-user] [author]',
  );
  console.error('app-name must be lowercase kebab-case, e.g. habit-garden');
  process.exit(1);
}

function tryRun(cmd) {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
}

const githubUser = userArg || tryRun('gh api user --jq .login') || 'your-github-user';
const author = authorArg || tryRun('git config user.name') || githubUser;
const title = name
  .split('-')
  .map((w) => w[0].toUpperCase() + w.slice(1))
  .join(' ');

const replacements = {
  '{{APP_NAME}}': name,
  '{{DESCRIPTION}}': description,
  '{{GITHUB_USER}}': githubUser,
  '{{AUTHOR}}': author,
  '{{YEAR}}': String(new Date().getFullYear()),
};

function fill(file, extra = {}) {
  let text = readFileSync(file, 'utf8');
  for (const [from, to] of Object.entries({ ...replacements, ...extra })) {
    text = text.replaceAll(from, to);
  }
  writeFileSync(file, text);
}

fill('README.md');
fill('LICENSE');
fill('index.html', {
  '<title>App Template</title>': `<title>${title}</title>`,
  'Production-ready starter for portfolio apps': description,
});
fill('src/app/App.tsx', { "'App Template'": `'${title}'` });

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
pkg.name = name;
pkg.description = description;
pkg.version = '0.1.0';
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');

console.log(`✔ Initialised "${title}" for ${githubUser}.`);
console.log('Next: npm install && npm run dev');
console.log('Then on GitHub: Settings → Pages → Source: GitHub Actions');
