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
  authTypes,
  authGuard,
  authPage,
  authJwt,
  authKratos,
  orval,
  mockApi,
} from "./templates";
import { writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { $ } from "bun";

export type AuthProvider = "jwt" | "kratos";

export interface SelectedFeatures {
  sentry: boolean;
  posthog: boolean;
  playwright: boolean;
  framer: boolean;
  auth: AuthProvider | null;
  orval: boolean;
  mock: boolean;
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
  files["src/router.tsx"] = generateRouter(features);

  if (features.auth) {
    files["src/pages/dashboard.tsx"] = generateDashboardPage();
    if (features.mock) {
      files["src/auth/providers/active.ts"] = "export { useAuthProvider, useSession, useLogin, useRegister, useLogout } from \"./mock\";\n";
      files["src/auth/providers/mock.ts"] = generateMockAuthProvider();
    }
  }

  if (features.orval && features.mock) {
    files["src/api/hooks/use-users.ts"] = generateUsersFallbackHook();
  }

  let envVars = "VITE_API_URL=http://localhost:3000/api";
  if (features.sentry) envVars = `VITE_SENTRY_DSN=\n${envVars}`;
  if (features.posthog) envVars = `VITE_POSTHOG_KEY=\nVITE_POSTHOG_HOST=\n${envVars}`;
  if (features.mock) envVars = `VITE_MOCK_API=true\nVITE_MOCK_DELAY=300\n${envVars}`;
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

  const wrappers: Array<{ open: string; close: string }> = [];

  if (features.sentry) {
    imports.push('import * as Sentry from "@sentry/react";');
    wrappers.push({
      open: "<Sentry.ErrorBoundary fallback={<ErrorFallback />}>",
      close: "</Sentry.ErrorBoundary>",
    });
  }

  if (features.posthog) {
    imports.push('import { PostHogProvider } from "@/lib/posthog";');
    wrappers.push({
      open: "<PostHogProvider>",
      close: "</PostHogProvider>",
    });
  }

  const innerIndent = "        ";
  let providersJsx = `${innerIndent}<Router />`;
  for (let i = wrappers.length - 1; i >= 0; i--) {
    const w = wrappers[i]!;
    providersJsx = `${innerIndent}${w.open}\n${providersJsx}\n${innerIndent}${w.close}`;
  }

  const errorFallback = features.sentry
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
    : "";

  return `${imports.join("\n")}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      retry: 1,
    },
  },
});

${errorFallback}export function Providers() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
${providersJsx}
      </BrowserRouter>
    </QueryClientProvider>
  );
}`;
}

function generateRouter(features: SelectedFeatures): string {
  if (!features.auth) {
    return `import { Routes, Route } from "react-router";
import { HomePage } from "@/pages/home";

export function Router() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
    </Routes>
  );
}`;
  }

  return `import { Routes, Route } from "react-router";
import { AuthGuard } from "@/auth/guard";
import AuthPage from "@/auth/pages/auth";
import { DashboardPage } from "@/pages/dashboard";
import { HomePage } from "@/pages/home";

export function Router() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/auth" element={<AuthPage />} />
      <Route
        path="/dashboard"
        element={
          <AuthGuard>
            <DashboardPage />
          </AuthGuard>
        }
      />
    </Routes>
  );
}`;
}

function generateDashboardPage(): string {
  return `import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuthProvider } from "@/auth/providers/active";

export function DashboardPage() {
  const auth = useAuthProvider();
  const { user, isAuthenticated } = auth.useSession();
  const logout = auth.useLogout();

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Dashboard</CardTitle>
          <CardDescription>
            {isAuthenticated
              ? \`Signed in as \${user?.email}\`
              : "Protected area"}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Button
            variant="outline"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
          >
            Sign out
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}`;
}

function generateMockAuthProvider(): string {
  return `import type { AuthProvider, AuthResult, Credentials, Session } from "@/auth/types";
import { mockLogin, mockRegister, mockSession } from "@/lib/mock-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";

const TOKEN_KEY = "auth_token";

function useSession(): Session {
  const query = useQuery({
    queryKey: ["auth", "session"],
    queryFn: async () => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) return null;
      return mockSession();
    },
    retry: false,
    staleTime: 1000 * 30,
  });

  return {
    user: query.data ?? null,
    isLoading: query.isLoading && localStorage.getItem(TOKEN_KEY) !== null,
    isAuthenticated: !!query.data,
  };
}

function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (creds: Credentials): Promise<AuthResult> => {
      try {
        const { token } = await mockLogin(creds.email, creds.password);
        localStorage.setItem(TOKEN_KEY, token);
        await qc.invalidateQueries({ queryKey: ["auth", "session"] });
        return null;
      } catch (err) {
        return { error: err instanceof Error ? err.message : "Login failed" };
      }
    },
  });
}

function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (creds: Credentials): Promise<AuthResult> => {
      try {
        const { token } = await mockRegister(creds.email, creds.password);
        localStorage.setItem(TOKEN_KEY, token);
        await qc.invalidateQueries({ queryKey: ["auth", "session"] });
        return null;
      } catch (err) {
        return { error: err instanceof Error ? err.message : "Registration failed" };
      }
    },
  });
}

function useLogout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async () => {
      localStorage.removeItem(TOKEN_KEY);
      qc.setQueryData(["auth", "session"], null);
      navigate("/auth");
    },
  });
}

export function useAuthProvider(): AuthProvider {
  return { useSession, useLogin, useRegister, useLogout };
}
`;
}

function generateUsersFallbackHook(): string {
  return `import { listUsers, useListUsersQuery } from "@/api/generated";
import { listUsers as mockListUsers } from "@/lib/mock-api";

export function useUsers() {
  return useListUsersQuery({
    queryFn: async () => {
      try {
        return await listUsers();
      } catch {
        return mockListUsers();
      }
    },
  });
}
`;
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

  if (features.auth) {
    templates.push(authTypes, authGuard, authPage);
    if (features.auth === "jwt") templates.push(authJwt);
    if (features.auth === "kratos") templates.push(authKratos);
  }
  if (features.orval) templates.push(orval);
  if (features.mock) templates.push(mockApi);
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
