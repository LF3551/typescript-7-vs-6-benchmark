// Turns results/latest.json (or the file passed as argument) into a Markdown table with speedups versus TypeScript 6.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2] || join(ROOT, 'results', 'latest.json');
const { meta, results } = JSON.parse(readFileSync(file, 'utf8'));

const ids = meta.compilers.map((c) => c.id);
const targets = [...new Set(results.map((r) => r.target))];
const get = (t, c) => results.find((r) => r.target === t && r.compiler === c);
const s = (ms) => (ms / 1000).toFixed(2);

console.log(`| Project | Files | ${ids.join(' | ')} | Best speedup vs ts6 |`);
console.log(`|---|---|${ids.map(() => '---').join('|')}|---|`);
for (const t of targets) {
    const base = get(t, 'ts6');
    const cells = ids.map((id) => {
        const r = get(t, id);
        return r ? `${s(r.medianMs)} s (${r.errors} err)` : '-';
    });
    const best = Math.min(...ids.filter((id) => id !== 'ts6').map((id) => get(t, id)?.medianMs ?? Infinity));
    console.log(`| ${t} | ${base?.files ?? '-'} | ${cells.join(' | ')} | ${(base.medianMs / best).toFixed(1)}x |`);
}

console.log(`\n| Project | ${ids.join(' | ')} |`);
console.log(`|---|${ids.map(() => '---').join('|')}|`);
for (const t of targets) {
    console.log(`| ${t} | ${ids.map((id) => `${get(t, id)?.peakRssMb ?? '-'} MB`).join(' | ')} |`);
}
console.log(`\nNode ${meta.node}, ${meta.runs} runs per cell (first discarded), heap cap ${meta.heapMb} MB.`);
