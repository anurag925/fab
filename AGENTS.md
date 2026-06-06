# fab — Agent Guide

CLI tool that scaffolds Vite + React 19 + TypeScript frontend projects. Runs on Bun only. Generated projects use Vite (not Bun) for dev/build.

## Commands

```
bun install          # CLI deps (only @clack/prompts + picocolors)
bun src/index.ts     # interactive mode
bun src/index.ts --help
bun run build        # compile standalone binary → dist/fab
bun run build:all    # all platforms (linux, macos-arm, macos-x64, win)
./install.sh         # symlink install (needs Bun)
./install.sh --binary# compile + install binary (no Bun needed to run)
```

Build uses `--compile --minify --bytecode`. If `--bytecode` fails on a platform, retry without it.

## Architecture

```
src/
├── index.ts              # CLI: arg parser, interactive prompts, feature summary
├── scaffold.ts           # mergeTemplates(), generateDynamicFiles(), scaffold(), installDeps()
└── templates/            # One file per feature; each exports `{ files, dependencies, devDependencies, scripts }`
    ├── types.ts          # Template interface
    ├── base.ts           # Vite, TS, biome configs (always first in merge order)
    ├── tailwind.ts       # Tailwind v4 + shadcn CSS custom properties (oklch)
    ├── shadcn.ts         # components.json + 5 UI components
    ├── router.ts / query.ts / zustand.ts / forms.ts / ky.ts  # always-on features
    ├── testing.ts        # Vitest + RTL setup
    ├── framer.ts / playwright.ts / sentry.ts / posthog.ts    # optional features
```

## Key facts

- **Runtime is Bun only.** Uses `Bun.argv`, `import { $ } from "bun"`, and `bun` shell. Node cannot run this CLI.
- **Templates use flat `Object.assign` merge** with overwrite semantics. Base is first, optionals are last. Dynamic files (`generateDynamicFiles()`) merge after all templates and overwrite any same-path static files — this is how `.env.example`, `main.tsx`, and `providers.tsx` are customized per feature.
- **Version is hardcoded** as `const VERSION` in `src/index.ts:8`, not read from package.json.
- **Adding a new optional feature** requires touching 6+ places: `SelectedFeatures` interface, `FEATURE_FLAGS` object, `ParsedArgs` defaults, `parseArgs()` switch case, `scaffold()` template array, and possibly `generateDynamicFiles()`. The `generateProviders()` function manually handles all 4 sentry/posthog combos — a third provider needs a rewrite.

## Gotchas

- **`framer.ts` adds the `motion` package, not `framer-motion`.** Framer Motion v12+ is published as `motion`.
- **`components.json` has `"config": ""` — that's correct.** Tailwind v4 doesn't need a config file.
- **`.env.example` is written by base.ts then overwritten** by `generateDynamicFiles()`. If you add env vars, edit the `generateDynamicFiles()` string builder, not base.ts.
- **`installDeps()` swallows failures** with a console log. It does not abort or exit.
- **`$.quiet()` is Bun's shell, not POSIX shell.** No aliases, functions, or shell config. Simple commands only (e.g., `${pm} install`).
- **CLI arg style:** kebab-case for flags (`--no-install`), lowercase for features (`--sentry`). Project name must match `^[a-z0-9-]+$`.
