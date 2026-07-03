#!/usr/bin/env bun

import {
  intro,
  outro,
  text,
  confirm,
  select,
  multiselect,
  spinner,
  isCancel,
  cancel,
} from "@clack/prompts";
import pc from "picocolors";
import {
  scaffold,
  installDeps,
  type SelectedFeatures,
  type AuthProvider,
} from "./scaffold";

const VERSION = "0.2.0";
const SUPPORTED_PMS = ["bun", "npm", "pnpm", "yarn"] as const;
type PackageManager = (typeof SUPPORTED_PMS)[number];

const FEATURE_FLAGS = {
  sentry: { label: "Sentry", hint: "Error tracking" },
  posthog: { label: "PostHog", hint: "Product analytics" },
  playwright: { label: "Playwright", hint: "E2E testing" },
  framer: { label: "Framer Motion", hint: "Animation library" },
  auth: { label: "Auth", hint: "Login, register, route guards" },
  orval: { label: "OpenAPI/Orval", hint: "Type-safe API client from spec" },
  mock: { label: "Mock API", hint: "In-memory fixtures for offline dev" },
} as const;

const AUTH_PROVIDERS = {
  jwt: { label: "JWT (email/password, localStorage)", hint: "simple" },
  kratos: { label: "Ory Kratos (flow-based, cookie session)", hint: "production" },
} as const;

function showHelp() {
  console.log(`
${pc.bold(pc.blue("fab"))}  ${pc.dim(`v${VERSION}`)}

${pc.bold("Scaffolds a production-ready Vite + React frontend project.")}

${pc.underline("Usage:")}
  ${pc.cyan("fab")} [project-name] [options]

${pc.underline("Arguments:")}
  project-name              Name of the project directory

${pc.underline("Options:")}
  -h, --help              Show this help
  -v, --version           Show version number
  -y, --yes               Skip prompts, use defaults
      --pm <name>         Package manager (bun | npm | pnpm | yarn)
      --no-install        Skip dependency installation
      --sentry            Include Sentry error tracking
      --posthog           Include PostHog analytics
      --playwright        Include Playwright E2E testing
      --framer            Include Framer Motion animations
      --auth <provider>   Auth system (jwt | kratos)
      --orval             OpenAPI/Orval codegen pipeline
      --mock              Mock API layer for offline dev

${pc.underline("Default stack (always included):")}
  ${pc.dim("Vite")} + ${pc.dim("React 19")} + ${pc.dim("TypeScript")}
  ${pc.dim("Tailwind CSS v4")} + ${pc.dim("shadcn/ui")}
  ${pc.dim("React Router v7")} + ${pc.dim("TanStack Query v5")}
  ${pc.dim("Zustand")} + ${pc.dim("React Hook Form + Zod")} + ${pc.dim("Ky")}
  ${pc.dim("Vitest + React Testing Library")} + ${pc.dim("Biome")} + ${pc.dim("Lucide Icons")}

${pc.underline("Examples:")}
  ${pc.dim("$")} ${pc.cyan("fab")}
  ${pc.dim("$")} ${pc.cyan("fab my-app --yes")}
  ${pc.dim("$")} ${pc.cyan("fab my-app --pm pnpm --sentry --playwright")}
  ${pc.dim("$")} ${pc.cyan("fab my-app --yes --no-install")}
`);
  process.exit(0);
}

function showVersion() {
  console.log(`v${VERSION}`);
  process.exit(0);
}

interface ParsedArgs {
  help: boolean;
  version: boolean;
  yes: boolean;
  noInstall: boolean;
  pm: PackageManager | null;
  projectName: string | null;
  features: SelectedFeatures;
}

function parseArgs(argv: string[]): ParsedArgs {
  const args = argv.slice(2); // skip bun + script path
  const result: ParsedArgs = {
    help: false,
    version: false,
    yes: false,
    noInstall: false,
    pm: null,
    projectName: null,
    features: {
      sentry: false,
      posthog: false,
      playwright: false,
      framer: false,
      auth: null,
      orval: false,
      mock: false,
    },
  };

  let i = 0;
  while (i < args.length) {
    const arg = args[i]!;

    switch (arg) {
      case "-h":
      case "--help":
        result.help = true;
        break;
      case "-v":
      case "--version":
        result.version = true;
        break;
      case "-y":
      case "--yes":
        result.yes = true;
        break;
      case "--no-install":
        result.noInstall = true;
        break;
      case "--pm":
        const pm = args[++i];
        if (!pm || !SUPPORTED_PMS.includes(pm as PackageManager)) {
          console.error(
            pc.red(`Invalid package manager "${pm}". Use: ${SUPPORTED_PMS.join(", ")}`),
          );
          process.exit(1);
        }
        result.pm = pm as PackageManager;
        break;
      case "--sentry":
        result.features.sentry = true;
        break;
      case "--posthog":
        result.features.posthog = true;
        break;
      case "--playwright":
        result.features.playwright = true;
        break;
      case "--framer":
        result.features.framer = true;
        break;
      case "--auth":
        const provider = args[++i];
        if (!provider || !["jwt", "kratos"].includes(provider)) {
          console.error(
            pc.red(`Invalid auth provider "${provider}". Use: jwt, kratos`),
          );
          process.exit(1);
        }
        result.features.auth = provider as AuthProvider;
        break;
      case "--orval":
        result.features.orval = true;
        break;
      case "--mock":
        result.features.mock = true;
        break;
      default:
        if (!arg.startsWith("-")) {
          result.projectName = arg;
        } else {
          console.error(pc.red(`Unknown option: ${arg}`));
          console.error(`Run ${pc.cyan("fab --help")} for usage.`);
          process.exit(1);
        }
    }
    i++;
  }

  return result;
}

async function interactiveFlow(
  initialName: string | null,
  presets: ParsedArgs,
): Promise<{ name: string; pm: string; features: SelectedFeatures }> {
  console.clear();
  intro(pc.bold(pc.blue("fab")));

  const name = await text({
    message: "Project name:",
    placeholder: "my-app",
    defaultValue: initialName ?? "",
    validate: (value) => {
      if (!value) return "Project name is required";
      if (!/^[a-z0-9-]+$/.test(value))
        return "Use lowercase letters, numbers, and hyphens only";
    },
  });

  if (isCancel(name)) {
    cancel("Cancelled.");
    process.exit(0);
  }

  const pm = await select({
    message: "Package manager:",
    options: [
      { value: "bun", label: "Bun", hint: "recommended" },
      { value: "npm", label: "npm" },
      { value: "pnpm", label: "pnpm" },
      { value: "yarn", label: "Yarn" },
    ],
    initialValue: presets.pm ?? "bun",
  });

  if (isCancel(pm)) {
    cancel("Cancelled.");
    process.exit(0);
  }

  const featureEntries = Object.entries(FEATURE_FLAGS).map(([key, info]) => ({
    value: key,
    label: info.label,
    hint: info.hint,
  }));

  const optional = await multiselect({
    message: "Optional features (space to select, enter to continue):",
    options: featureEntries,
    required: false,
    initialValues: Object.entries(presets.features)
      .filter(([, on]) => on)
      .map(([key]) => key),
  });

  if (isCancel(optional)) {
    cancel("Cancelled.");
    process.exit(0);
  }

  const features: SelectedFeatures = {
    sentry: optional.includes("sentry"),
    posthog: optional.includes("posthog"),
    playwright: optional.includes("playwright"),
    framer: optional.includes("framer"),
    orval: optional.includes("orval"),
    mock: optional.includes("mock"),
    auth: null,
  };

  if (optional.includes("auth")) {
    const provider = await select({
      message: "Auth provider:",
      options: Object.entries(AUTH_PROVIDERS).map(([key, info]) => ({
        value: key,
        label: info.label,
        hint: info.hint,
      })),
      initialValue: presets.features.auth ?? "jwt",
    });
    if (isCancel(provider)) {
      cancel("Cancelled.");
      process.exit(0);
    }
    features.auth = provider as AuthProvider;
  }

  return { name, pm: pm as string, features };
}

function printFeatureSummary(features: SelectedFeatures) {
  const always = [
    "React 19 + TypeScript",
    "Vite",
    "Tailwind CSS v4",
    "shadcn/ui (Button, Card, Input, Label, Textarea)",
    "React Router v7",
    "TanStack Query v5",
    "Zustand",
    "React Hook Form + Zod",
    "Ky (HTTP client)",
    "Lucide Icons",
    "Vitest + React Testing Library",
    "Biome (lint + format)",
  ];

  console.log(pc.dim("\nIncluded:"));
  for (const item of always) {
    console.log(`  ${pc.green("✓")} ${item}`);
  }
  if (features.sentry) console.log(`  ${pc.green("✓")} Sentry`);
  if (features.posthog) console.log(`  ${pc.green("✓")} PostHog`);
  if (features.playwright) console.log(`  ${pc.green("✓")} Playwright`);
  if (features.framer) console.log(`  ${pc.green("✓")} Framer Motion`);
  if (features.auth) console.log(`  ${pc.green("✓")} Auth (${features.auth})`);
  if (features.orval) console.log(`  ${pc.green("✓")} OpenAPI/Orval`);
  if (features.mock) console.log(`  ${pc.green("✓")} Mock API`);
  console.log();
}

async function runScaffold(
  name: string,
  features: SelectedFeatures,
  pm: string,
  skipInstall: boolean,
) {
  const targetDir = `./${name}`;
  const s = spinner();

  try {
    s.start("Scaffolding project...");
    await scaffold(targetDir, features, (msg) => {
      s.message(msg);
    });
    s.stop(pc.green("Project scaffolded!"));

    if (!skipInstall) {
      await installDeps(targetDir, pm, (msg) => {
        s.start(msg);
      });
      s.stop(pc.green("Dependencies installed!"));
    }
  } catch (err) {
    s.stop(pc.red("Failed"));
    console.error(err);
    process.exit(1);
  }

  outro(pc.green("Project created successfully!"));
  console.log(pc.bold("\nNext steps:"));
  console.log(`  ${pc.dim("$")} ${pc.cyan(`cd ${name}`)}`);
  console.log(`  ${pc.dim("$")} ${pc.cyan(`${pm} run dev`)}`);

  if (skipInstall) {
    console.log(
      `\n  ${pc.yellow("!")} Skipped install. Run: ${pc.cyan(`cd ${name} && ${pm} install`)}`,
    );
  }

  console.log();
}

async function main() {
  const parsed = parseArgs(Bun.argv);

  if (parsed.help) showHelp();
  if (parsed.version) showVersion();

  if (parsed.yes) {
    const name = parsed.projectName ?? "my-app";
    const pm = parsed.pm ?? "bun";

    if (!/^[a-z0-9-]+$/.test(name)) {
      console.error(
        pc.red(`Invalid project name "${name}". Use lowercase letters, numbers, and hyphens only.`),
      );
      process.exit(1);
    }

    printFeatureSummary(parsed.features);
    await runScaffold(name, parsed.features, pm, parsed.noInstall);
    process.exit(0);
  }

  const { name, pm, features } = await interactiveFlow(
    parsed.projectName,
    parsed,
  );

  printFeatureSummary(features);

  const confirmed = await confirm({
    message: `Create project "${name}" at ./${name}?`,
    initialValue: true,
  });

  if (isCancel(confirmed)) {
    cancel("Cancelled.");
    process.exit(0);
  }

  await runScaffold(name, features, pm, parsed.noInstall);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
