// Runs `tsc -p <tsconfig> --noEmit` for every compiler x target and records median time, peak memory and error count.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(join(ROOT, 'config.json'), 'utf8'));

const RUNS = Number(process.env.RUNS || 5); // run 1 is a discarded warm-up
const HEAP_MB = Number(process.env.HEAP_MB || 16384);
const onlyCompilers = process.env.COMPILERS?.split(',');
const onlyProjects = process.env.PROJECTS?.split(',');

const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const tscBin = (v) => join(ROOT, 'tools', v, 'node_modules', 'typescript', 'bin', 'tsc');

// Peak RSS comes from the system `time` tool: BSD/macOS uses -l, GNU/Linux uses -v.
const timeTool = os.platform() === 'darwin' ? ['/usr/bin/time', '-l']
    : os.platform() === 'linux' ? ['/usr/bin/time', '-v'] : null;
const parseRssMb = (stderr) => {
    const bsd = /(\d+)\s+maximum resident set size/.exec(stderr)?.[1];
    if (bsd) return Number(bsd) / 1048576;
    const gnu = /Maximum resident set size \(kbytes\):\s*(\d+)/.exec(stderr)?.[1];
    return gnu ? Number(gnu) / 1024 : null;
};

function run(compiler, project, target, extra = []) {
    const args = [tscBin(compiler.version), '-p', target.tsconfig, '--noEmit', '--pretty', 'false', ...compiler.args, ...extra];
    const [cmd, ...pre] = timeTool ? [...timeTool, process.execPath] : [process.execPath];
    const t0 = process.hrtime.bigint();
    const r = spawnSync(cmd, [...pre, ...args], {
        cwd: join(ROOT, 'work', project.name),
        encoding: 'utf8',
        maxBuffer: 1 << 28,
        env: { ...process.env, NODE_OPTIONS: `--max-old-space-size=${HEAP_MB}` },
    });
    return {
        ms: Number(process.hrtime.bigint() - t0) / 1e6,
        rssMb: parseRssMb(r.stderr || ''),
        errors: (r.stdout.match(/error TS\d+/g) || []).length,
        status: r.status,
        out: r.stdout,
    };
}

const results = [];
for (const project of config.projects) {
    if (onlyProjects && !onlyProjects.includes(project.name)) continue;
    for (const target of project.targets) {
        for (const compiler of config.compilers) {
            if (onlyCompilers && !onlyCompilers.includes(compiler.id)) continue;
            const runs = Array.from({ length: RUNS }, () => run(compiler, project, target));
            const warm = runs.slice(1);
            const diag = run(compiler, project, target, ['--extendedDiagnostics']).out;
            const row = {
                target: target.name,
                compiler: compiler.id,
                label: compiler.label,
                medianMs: Math.round(median(warm.map((r) => r.ms))),
                minMs: Math.round(Math.min(...warm.map((r) => r.ms))),
                maxMs: Math.round(Math.max(...warm.map((r) => r.ms))),
                peakRssMb: Math.round(median(warm.map((r) => r.rssMb ?? 0))),
                errors: runs[0].errors,
                exitCode: runs[0].status,
                files: Number(/Files:\s+(\d+)/.exec(diag)?.[1]) || null,
                lines: Number(/Lines of TypeScript:\s+(\d+)/.exec(diag)?.[1]) || null,
            };
            results.push(row);
            console.log(`${row.target.padEnd(15)} ${row.compiler.padEnd(9)} ${(row.medianMs / 1000).toFixed(2).padStart(7)} s  ${String(row.peakRssMb).padStart(6)} MB  ${row.errors} errors`);
        }
    }
}

const out = {
    meta: {
        node: process.version,
        platform: os.platform(),
        runs: RUNS,
        heapMb: HEAP_MB,
        compilers: config.compilers.map(({ id, version, args }) => ({ id, version, args })),
        projects: config.projects.map(({ repo, commit }) => ({ repo, commit })),
    },
    results,
};
mkdirSync(join(ROOT, 'results'), { recursive: true });
writeFileSync(join(ROOT, 'results', 'latest.json'), JSON.stringify(out, null, 2) + '\n');
console.log('\nSaved results/latest.json. Run: npm run report');
