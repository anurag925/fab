# fab - CLI Frontend Bootstrapper

A CLI tool that scaffolds a production-ready Vite + React frontend project.

## Stack (generated projects)

Default always-on stack: Vite, React 19, TypeScript, Tailwind CSS v4, shadcn/ui, React Router v7, TanStack Query v5, Zustand, React Hook Form + Zod, Ky, Lucide React, Vitest + RTL, Biome.

Optional: Playwright, Sentry, PostHog, Framer Motion.

## Architecture

```
src/
├── index.ts              # CLI entry (@clack/prompts)
├── scaffold.ts           # Scaffold engine + dynamic file generation
└── templates/            # Template definitions per feature
    ├── types.ts          # Template interface
    ├── base.ts           # Vite + React + TS config
    ├── tailwind.ts       # Tailwind + shadcn CSS vars
    ├── shadcn.ts         # shadcn/ui components
    ├── router.ts         # React Router v7
    ├── query.ts          # TanStack Query
    ├── zustand.ts        # Zustand
    ├── forms.ts          # React Hook Form + Zod
    ├── ky.ts             # Ky HTTP client
    ├── framer.ts         # Framer Motion (optional)
    ├── testing.ts        # Vitest + RTL
    ├── playwright.ts     # Playwright (optional)
    ├── sentry.ts         # Sentry (optional)
    └── posthog.ts        # PostHog (optional)
```

## Development

```bash
bun install                # Install CLI deps
bun src/index.ts           # Run CLI
bun src/index.ts my-app    # With project name
```

