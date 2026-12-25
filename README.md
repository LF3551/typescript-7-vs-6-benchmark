# TypeScript 7 vs TypeScript 6 Benchmark: native compiler (tsgo) vs tsc, reproducible

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript 6.0.3](https://img.shields.io/badge/TypeScript-6.0.3-3178c6)](https://www.npmjs.com/package/typescript)
[![TypeScript 7.0.2](https://img.shields.io/badge/TypeScript-7.0.2-3178c6)](https://www.npmjs.com/package/typescript)
[![TypeScript 7.1.2](https://img.shields.io/badge/TypeScript-7.1.2-3178c6)](https://www.npmjs.com/package/typescript)

A reproducible benchmark of **TypeScript 7 (the native Go compiler, also known as `tsgo` and Project Corsa) against TypeScript 6 (`tsc` on JavaScript)**.
It type-checks real open-source projects at pinned commits and records **median time, peak memory and error count**, so you can run it yourself and compare ratios on your own machine.

Full write-up with the upgrade guide, breaking changes and migration steps:

- English: [TypeScript 7 vs TypeScript 6: What Changed, What Breaks and How to Upgrade](https://www.alekseialeinikov.com/en/blog/topics/programming/typescript-7-vs-typescript-6-native-compiler-upgrade-guide)
- Deutsch: [TypeScript 7 vs. TypeScript 6: Nativer Compiler und Upgrade-Leitfaden](https://www.alekseialeinikov.com/de/blog/topics/programming/typescript-7-vs-typescript-6-nativer-compiler-upgrade-leitfaden)

![TypeScript 7 vs TypeScript 6 type-check benchmark cover](assets/typescript-7-vs-6.png)

## What it measures

For every compiler (TypeScript 6.0.3, 7.0.2 with `--singleThreaded`, 7.0.2 default, 7.1.0-beta, 7.1.2 default, 7.1.2 with `--singleThreaded`) and every project it runs `tsc -p <tsconfig> --noEmit` and reports the **median wall time, peak memory and the number of errors**. Nothing is precomputed or stored in this repository: you run it and get the numbers for your own machine. The published results and their analysis are in the [article](https://www.alekseialeinikov.com/en/blog/topics/programming/typescript-7-vs-typescript-6-native-compiler-upgrade-guide).

Absolute seconds depend on your machine. Compare the ratios, and compare the error counts too: speed is not the same as identical output.

## Reproduce it

Requirements: Node 20 or newer, git, npm. The first run downloads four TypeScript versions and installs three projects (a few minutes, type-fest is the largest).

```bash
git clone https://github.com/LF3551/typescript-7-vs-6-benchmark.git
cd typescript-7-vs-6-benchmark

npm run setup    # installs TypeScript 6.0.3, 7.0.2, 7.1.0-beta, 7.1.2 and the 3 projects at pinned commits
npm run bench    # runs every compiler on every project, writes results/latest.json
npm run report   # prints Markdown tables with speedups
```

Options (environment variables):

| Variable | Default | Meaning |
|---|---|---|
| `RUNS` | `5` | Runs per cell. The first one is a discarded warm-up, the median of the rest is reported. |
| `HEAP_MB` | `16384` | Value of `--max-old-space-size` for all compilers. |
| `COMPILERS` | all | Comma list, for example `ts6,ts7`. IDs: `ts6`, `ts7-1t`, `ts7`, `ts71`, `ts712`, `ts712-1t`. |
| `PROJECTS` | all | Comma list, for example `type-fest,kysely`. |

Example: only TypeScript 6 vs 7, three runs, only kysely:

```bash
PROJECTS=kysely COMPILERS=ts6,ts7 RUNS=3 npm run bench
```

You can also run it in CI without installing anything: open the **Actions** tab, pick **benchmark**, click **Run workflow** and download the `benchmark-results` artifact.

## How it works

| Step | Detail |
|---|---|
| Compilers | `typescript@6.0.3`, `typescript@7.0.2`, `typescript@7.1.0-beta` and `typescript@7.1.2`, each installed in its own folder (`tools/<version>`) so the native binaries never mix. |
| Projects | Cloned at exact commits (see [`config.json`](config.json)) and installed with their own lockfile where one exists. |
| Command | `node <tsc> -p <tsconfig> --noEmit --pretty false`, plus `--singleThreaded` for the single-thread column. |
| Timing | Wall-clock time of the whole process, five runs per cell, first run dropped, median reported. |
| Memory | Peak resident set size from `/usr/bin/time` (`-l` on macOS, `-v` on Linux). Not available on Windows. |
| Errors | Count of `error TS...` lines, so a faster result that reports different errors is visible. |
| Same inputs | Same files, same tsconfig, same Node heap limit for every compiler. |

Pinned projects:

| Project | Commit | tsconfig |
|---|---|---|
| sindresorhus/type-fest | `cc3e31f` | `tsconfig.json` |
| kysely-org/kysely | `ac876c2` | `tsconfig.json` |
| honojs/hono | `5ca49b0` | `tsconfig.build.json` (src), `tsconfig.spec.json` (src + tests) |

## Limitations

- This measures **type-checking** (`--noEmit`), not emit, bundling or editor responsiveness.
- It is a single-machine run on small to medium projects. Use it as a sanity check, not a leaderboard.
- TypeScript 7.1.0-beta stays in the list so the October numbers in the article can be repeated. The stable release is 7.1.2; on hono the beta reports two extra errors that 7.1.2 does not.
- TypeScript 7.0 has no stable programmatic API, so tools that import the compiler (typescript-eslint, some bundlers) still need TypeScript 6 until they move to the API that 7.1 added. The article covers the side-by-side setup.

## FAQ

**How much faster is TypeScript 7 than TypeScript 6?**
Run `npm run setup && npm run bench` to measure it on your machine. Microsoft reports 8x to 12x on large codebases; the [article](https://www.alekseialeinikov.com/en/blog/topics/programming/typescript-7-vs-typescript-6-native-compiler-upgrade-guide) has the numbers measured with this code.

**Is TypeScript 7 the same as tsgo?**
TypeScript 7.0 is the stable release of the native Go port. `tsgo` was the preview binary name from `@typescript/native-preview`. From 7.0 on, `npm i -D typescript` installs the native `tsc`.

**Does TypeScript 7 report the same errors as TypeScript 6?**
Mostly, but not always. The benchmark counts `error TS...` lines per run, so any disagreement is visible. Compare the output before you switch CI.

**Why does TypeScript 6 run out of memory on type-fest?**
type-fest does heavy type-level work. TypeScript 6 runs on the JavaScript heap, which defaults to roughly 4 GB, so the benchmark raises `--max-old-space-size` (`HEAP_MB`) for all compilers.

**Can I add my own project?**
Yes. Add an entry to [`config.json`](config.json) with a repository, a full commit SHA, an install command and one or more tsconfig targets, then run `npm run setup && npm run bench`. Pull requests with new projects or results from other machines are welcome.

## License

[MIT](LICENSE). The benchmarked projects keep their own licenses.

Related: [TypeScript 6.0 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/), [TypeScript 7.0 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/), [TypeScript 7.1 beta](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1-beta/), [TypeScript 7.1 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/).
