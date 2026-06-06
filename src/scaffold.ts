import type { Template } from "./templates/types";
import {
  base,
  tailwind,
  shadcn,
  router,
  query,
  zustand,
  forms,
  ky,
  framer,
  testing,
  playwright,
  sentry,
  posthog,
} from "./templates";
import { writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { $ } from "bun";

export interface SelectedFeatures {
  sentry: boolean;
  posthog: boolean;
  playwright: boolean;
  framer: boolean;
}

function mergeTemplates(...templates: Template[]): Template {
  const merged: Template = {
    files: {},
    dependencies: {},
    devDependencies: {},
    scripts: {},
  };

  for (const t of templates) {
    Object.assign(merged.files, t.files);
    Object.assign(merged.dependencies, t.dependencies);
    Object.assign(merged.devDependencies, t.devDependencies);
    Object.assign(merged.scripts, t.scripts);
  }

  return merged;
}

export function generateDynamicFiles(features: SelectedFeatures): Record<string, string> {
  const files: Record<string, string> = {};

  files["src/main.tsx"] = generateMain(features);
  files["src/providers.tsx"] = generateProviders(features);

  let envVars = "VITE_API_URL=http://localhost:3000/api";
  if (features.sentry) envVars = `VITE_SENTRY_DSN=\n${envVars}`;
  if (features.posthog) envVars = `VITE_POSTHOG_KEY=\nVITE_POSTHOG_HOST=\n${envVars}`;
  files[".env.example"] = envVars;

  return files;
}

function generateMain(features: SelectedFeatures): string {
  const imports: string[] = [];
  const body: string[] = [];

  imports.push('import { StrictMode } from "react";');
  imports.push('import { createRoot } from "react-dom/client";');
  if (features.sentry) imports.push('import * as Sentry from "@sentry/react";');

  if (features.sentry) {
    body.push(`
Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  integrations: [
    Sentry.browserTracingIntegration(),
    Sentry.replayIntegration(),
  ],
  tracesSampleRate: 1.0,
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});
`);
  }

  return `${imports.join("\n")}
import { Providers } from "@/providers";

import "@/styles/globals.css";
${body.join("\n")}
const root = document.getElementById("root")!;

createRoot(root).render(
  <StrictMode>
    <Providers />
  </StrictMode>,
);`;
}

function generateProviders(features: SelectedFeatures): string {
  const imports: string[] = [
    'import { QueryClient, QueryClientProvider } from "@tanstack/react-query";',
    'import { BrowserRouter } from "react-router";',
    'import { Router } from "@/router";',
  ];

  if (features.sentry) {
    imports.push('import * as Sentry from "@sentry/react";');
  }
  if (features.posthog) {
    imports.push('import { PostHogProvider } from "@/lib/posthog";');
  }

  let providersJsx: string;
  if (features.sentry && features.posthog) {
    providersJsx = `        <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
          <PostHogProvider>
            <Router />
          </PostHogProvider>
        </Sentry.ErrorBoundary>`;
  } else if (features.sentry) {
    providersJsx = `        <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
          <Router />
        </Sentry.ErrorBoundary>`;
  } else if (features.posthog) {
    providersJsx = `        <PostHogProvider>
          <Router />
        </PostHogProvider>`;
  } else {
    providersJsx = "        <Router />";
  }

  return `${imports.join("\n")}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      retry: 1,
    },
  },
});

${features.sentry
  ? `function ErrorFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="text-sm text-muted-foreground mt-2">
          An error occurred. Try refreshing the page.
        </p>
      </div>
    </div>
  );
}

`
  : ""}export function Providers() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
${providersJsx}
      </BrowserRouter>
    </QueryClientProvider>
  );
}`;
}

export async function scaffold(
  targetDir: string,
  features: SelectedFeatures,
  onProgress: (msg: string) => void,
) {
  const templates = [
    base,
    tailwind,
    shadcn,
    router,
    query,
    zustand,
    forms,
    ky,
    testing,
  ];

  if (features.framer) templates.push(framer);
  if (features.playwright) templates.push(playwright);
  if (features.sentry) templates.push(sentry);
  if (features.posthog) templates.push(posthog);

  const merged = mergeTemplates(...templates);
  const dynamic = generateDynamicFiles(features);
  const allFiles = { ...merged.files, ...dynamic };

  onProgress("Creating directories and files...");

  for (const [filePath, content] of Object.entries(allFiles)) {
    const fullPath = resolve(targetDir, filePath);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content);
  }

  onProgress("Writing package.json...");

  const pkgJson = {
    name: targetDir.split("/").pop(),
    private: true,
    type: "module",
    scripts: merged.scripts,
    dependencies: merged.dependencies,
    devDependencies: merged.devDependencies,
  };

  const pkgOrdered = {
    name: pkgJson.name,
    private: pkgJson.private,
    type: pkgJson.type,
    scripts: sortObj(pkgJson.scripts),
    dependencies: sortObj(pkgJson.dependencies),
    devDependencies: sortObj(pkgJson.devDependencies),
  };

  await writeFile(
    resolve(targetDir, "package.json"),
    JSON.stringify(pkgOrdered, null, 2) + "\n",
  );
}

function sortObj(obj: Record<string, string>): Record<string, string> {
  const sorted: Record<string, string> = {};
  for (const key of Object.keys(obj).sort()) {
    sorted[key] = obj[key]!;
  }
  return sorted;
}

export async function installDeps(
  targetDir: string,
  packageManager: string,
  onProgress: (msg: string) => void,
) {
  onProgress(`Installing dependencies with ${packageManager}...`);

  try {
    await $`${packageManager} install`.cwd(targetDir).quiet();
  } catch {
    onProgress(`Failed to run ${packageManager} install. Run it manually.`);
  }
}
