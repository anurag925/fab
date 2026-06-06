# fab

Bootstraps a production-ready Vite + React frontend project in seconds.

## Quick Start

```bash
bun src/index.ts              # interactive mode
bun src/index.ts my-app       # pre-fill project name
bun src/index.ts --help       # show all options
```

## Install

```bash
./install.sh                  # symlink install (needs Bun)
./install.sh --binary         # compile + install standalone binary
```

## CLI Options

```
fab [project-name] [options]

Options:
  -h, --help              Show help
  -v, --version           Show version
  -y, --yes               Skip prompts, use defaults
      --pm <name>         Package manager (bun | npm | pnpm | yarn)
      --no-install        Skip dependency installation
      --sentry            Include Sentry error tracking
      --posthog           Include PostHog analytics
      --playwright        Include Playwright E2E testing
      --framer            Include Framer Motion animations
```

## Examples

```bash
# Interactive (prompts for everything)
bun src/index.ts

# One-liner with all defaults
bun src/index.ts my-app --yes

# Custom package manager + optional features
bun src/index.ts my-app --pm pnpm --sentry --playwright

# Scaffold without installing deps
bun src/index.ts my-app --yes --no-install
```

## Build Standalone Binary

Compile into a self-contained binary (no Bun required to run):

```bash
bun run build                # native platform
bun run build:linux          # Linux x64
bun run build:macos-arm      # macOS Apple Silicon
bun run build:macos-x64      # macOS Intel
bun run build:win            # Windows x64
bun run build:all            # all platforms
```

Outputs go to `dist/`. Binary size is ~62MB (includes the Bun runtime).

## Default Stack (always included)

| Layer | Choice |
|-------|--------|
| Build | Vite + React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS v4 + shadcn/ui |
| Routing | React Router v7 |
| Server state | TanStack Query v5 |
| Global state | Zustand |
| Forms | React Hook Form + Zod |
| HTTP client | Ky |
| Icons | Lucide React |
| Testing | Vitest + React Testing Library |
| Lint/Format | Biome |

## Optional (via flag or prompt)

| Layer | Flag |
|-------|------|
| Error tracking | `--sentry` |
| Analytics | `--posthog` |
| E2E testing | `--playwright` |
| Animation | `--framer` |

## After Bootstrap

```bash
cd my-app
bun run dev       # Start dev server
bun run test      # Run unit tests
bun run lint      # Lint check
bun run e2e       # Playwright tests (if selected)
```
