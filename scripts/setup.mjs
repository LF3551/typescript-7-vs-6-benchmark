// Installs each TypeScript version in its own folder and checks out every project at its pinned commit.
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(join(ROOT, 'config.json'), 'utf8'));
const only = process.env.ONLY?.split(',');
const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'inherit' });

const versions = [...new Set(config.compilers.map((c) => c.version))];
for (const v of versions) {
    const dir = join(ROOT, 'tools', v);
    if (existsSync(join(dir, 'node_modules', 'typescript', 'package.json'))) continue;
    console.log(`\n== TypeScript ${v}`);
    mkdirSync(dir, { recursive: true });
    sh(`npm init -y > /dev/null && npm install typescript@${v} --no-audit --no-fund`, dir);
}

for (const p of config.projects) {
    if (only && !only.includes(p.name)) continue;
    const dir = join(ROOT, 'work', p.name);
    if (existsSync(join(dir, '.bench-ready'))) continue;
    console.log(`\n== ${p.repo} @ ${p.commit.slice(0, 7)}`);
    mkdirSync(dir, { recursive: true });
    if (!existsSync(join(dir, '.git'))) {
        sh('git init -q', dir);
        sh(`git remote add origin https://github.com/${p.repo}.git`, dir);
    }
    sh(`git fetch --depth 1 -q origin ${p.commit}`, dir);
    sh('git checkout -q --force FETCH_HEAD', dir);
    sh(p.install, dir);
    sh('touch .bench-ready', dir);
}
console.log('\nSetup done. Run: npm run bench');
