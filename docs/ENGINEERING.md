# Engineering Doc: Auth, Orval, Mock API

Implementation spec for three opt-in framework-level features in fab:
`--auth`, `--orval`, `--mock`.

Reference: `docs/PRD.md` (the product requirements).

---

## Table of Contents

1. [Current Architecture](#1-current-architecture)
2. [Touch Points Summary](#2-touch-points-summary)
3. [Feature 1: Auth System](#3-feature-1-auth-system)
4. [Feature 2: Orval/OpenAPI Pipeline](#4-feature-2-orvalopenapi-pipeline)
5. [Feature 3: Mock API Layer](#5-feature-3-mock-api-layer)
6. [Cross-Feature Interactions](#6-cross-feature-interactions)
7. [Refactor: Provider Composition](#7-refactor-provider-composition)
8. [Test Plan](#8-test-plan)
9. [Implementation Order](#9-implementation-order)
10. [Risk Register](#10-risk-register)

---

## 1. Current Architecture

### File map (relevant pieces)

```
fab/src/
├── index.ts                     # CLI: arg parser, prompts, feature summary
├── scaffold.ts                  # mergeTemplates(), generateDynamicFiles(), scaffold()
└── templates/
    ├── types.ts                 # Template interface
    ├── base.ts                  # Vite, TS, biome, index.html, vite-env.d.ts
    ├── tailwind.ts              # globals.css (oklch tokens)
    ├── shadcn.ts                # 5 UI components + cn() + components.json
    ├── router.ts                # src/router.tsx + src/pages/home.tsx
    ├── query.ts                 # @tanstack/react-query dep only
    ├── zustand.ts               # src/stores/app.ts (counter)
    ├── forms.ts                 # RHF + Zod deps only
    ├── ky.ts                    # src/lib/api.ts (ky instance)
    ├── testing.ts               # vitest.config + setup + test/providers + basic test
    ├── framer.ts                # motion dep
    ├── playwright.ts            # playwright.config + e2e/home.spec.ts
    ├── sentry.ts                # @sentry/react dep
    └── posthog.ts               # src/lib/posthog.ts + posthog-js dep
```

### Key invariants

1. **`SelectedFeatures`** (scaffold.ts:21-26) — the single source of truth for which optional features are on. Every new feature adds a field here.
2. **`mergeTemplates()`** (scaffold.ts:28-44) — flat `Object.assign` merge. Last template wins for same file path. Order: base → tailwind → shadcn → router → query → zustand → forms → ky → testing → [optionals].
3. **`generateDynamicFiles()`** (scaffold.ts:46-58) — produces `src/main.tsx`, `src/providers.tsx`, `.env.example` based on `SelectedFeatures`. Merged AFTER all static template files, so dynamic files always win.
4. **`generateProviders()`** (scaffold.ts:97-165) — hardcoded 4-combo matrix for sentry/posthog. AGENTS.md flags this as needing a rewrite for a third provider.
5. **`scaffold()`** (scaffold.ts:167-225) — assembles template array, calls merge, writes files, writes `package.json`.
6. **CLI registration** — adding a feature requires 6 touch points:
   - `SelectedFeatures` interface (scaffold.ts)
   - `FEATURE_FLAGS` object (index.ts:25-30)
   - `ParsedArgs.features` defaults (index.ts:95-100)
   - `parseArgs()` switch case (index.ts:107-153)
   - `interactiveFlow()` multiselect (index.ts:199-224)
   - `scaffold()` template array (scaffold.ts:172-187)

### Generated project structure (current)

```
my-app/
├── index.html
├── vite.config.ts
├── tsconfig.json / tsconfig.node.json
├── biome.json
├── components.json
├── vitest.config.ts
├── .env.example                 # dynamic
├── .gitignore
├── package.json
├── public/favicon.svg
└── src/
    ├── main.tsx                 # dynamic
    ├── providers.tsx            # dynamic
    ├── router.tsx
    ├── vite-env.d.ts
    ├── pages/home.tsx
    ├── stores/app.ts
    ├── styles/globals.css
    ├── lib/api.ts               # ky instance
    ├── lib/utils.ts             # cn()
    ├── lib/posthog.ts           # if --posthog
    ├── components/ui/{button,card,input,label,textarea}.tsx
    └── test/{setup,providers,basic.test}.ts(x)
```

---

## 2. Touch Points Summary

For each feature, here are ALL the places in fab that need changes:

| Touch point | Auth | Orval | Mock |
|---|---|---|---|
| `SelectedFeatures` (scaffold.ts) | ✅ add `auth: AuthProvider \| null` | ✅ add `orval: boolean` | ✅ add `mock: boolean` |
| `FEATURE_FLAGS` (index.ts) | ✅ | ✅ | ✅ |
| `ParsedArgs` defaults (index.ts) | ✅ | ✅ | ✅ |
| `parseArgs()` switch (index.ts) | ✅ `--auth <provider>` | ✅ `--orval` | ✅ `--mock` |
| `interactiveFlow()` (index.ts) | ✅ sub-prompt for provider | ✅ | ✅ |
| `printFeatureSummary()` (index.ts) | ✅ | ✅ | ✅ |
| `scaffold()` template array (scaffold.ts) | ✅ | ✅ | ✅ |
| `generateDynamicFiles()` (scaffold.ts) | ✅ router, providers, env | ✅ build script, gitignore | ✅ env vars |
| `generateProviders()` (scaffold.ts) | ✅ session probe | — | — |
| `templates/index.ts` barrel | ✅ export auth templates | ✅ export orval template | ✅ export mock template |
| New template files | ✅ 5+ files | ✅ 3 files | ✅ 2 files |
| `showHelp()` (index.ts) | ✅ | ✅ | ✅ |
| README.md | ✅ | ✅ | ✅ |

---

## 3. Feature 1: Auth System

### 3.1 Design

The auth system has two layers:

1. **Generic layer** (always generated when `--auth` is on): `AuthProvider` interface, `AuthGuard`, `AuthPage`. These files are provider-agnostic — they import from `@/auth/providers/active.ts`, which is a re-export of whichever concrete provider was selected.

2. **Provider layer** (one of): `jwt.ts` or `kratos.ts`. Each implements the `AuthProvider` interface.

The trick: `src/auth/providers/active.ts` is a tiny barrel that re-exports the selected provider. All generic code imports from `@/auth/providers/active`, so swapping providers means regenerating one file, not editing every import.

```
src/auth/
├── types.ts                    # AuthProvider interface + User type
├── guard.tsx                   # AuthGuard (generic)
├── pages/auth.tsx              # AuthPage (generic login/register)
├── providers/
│   ├── active.ts               # re-export of selected provider
│   ├── jwt.ts                  # JWT implementation
│   └── kratos.ts               # Kratos implementation
```

### 3.2 New template files

#### `src/templates/auth/types.ts` (generic, always with --auth)

```ts
import type { Template } from "../types";

export const authTypes: Template = {
  files: {
    "src/auth/types.ts": `/** User shape returned by the session probe. */
export interface User {
  id: string;
  email: string;
  [key: string]: unknown;
}

/** Credentials accepted by login/register mutations. */
export interface Credentials {
  email: string;
  password: string;
}

/** Session probe result. */
export interface Session {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

/** Login/register mutation result. \`null\` means success. */
export type AuthResult = { error: string } | null;

/** Provider-agnostic auth surface. Each provider implements this. */
export interface AuthProvider {
  useSession: () => Session;
  useLogin: () => {
    mutateAsync: (creds: Credentials) => Promise<AuthResult>;
    isPending: boolean;
  };
  useRegister: () => {
    mutateAsync: (creds: Credentials) => Promise<AuthResult>;
    isPending: boolean;
  };
  useLogout: () => {
    mutate: () => void;
    isPending: boolean;
  };
}

/** Where authenticated users land after sign in / sign up. */
export const DASHBOARD_ROUTE = "/dashboard";
`,
  },
  dependencies: {},
  devDependencies: {},
  scripts: {},
};
```

#### `src/templates/auth/guard.tsx` (generic, always with --auth)

```ts
import type { Template } from "../types";

export const authGuard: Template = {
  files: {
    "src/auth/guard.tsx": `import { useAuthProvider } from "@/auth/providers/active";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

interface AuthGuardProps {
  children: ReactNode;
}

/** Redirects unauthenticated users to /auth, preserving the attempted
 *  destination so we can bounce back after sign-in. */
export function AuthGuard({ children }: AuthGuardProps) {
  const { isAuthenticated, isLoading } = useAuthProvider().useSession();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-muted-foreground">Checking your session…</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
`,
  },
  dependencies: {},
  devDependencies: {},
  scripts: {},
};
```

#### `src/templates/auth/page.tsx` (generic, always with --auth)

```ts
import type { Template } from "../types";

export const authPage: Template = {
  files: {
    "src/auth/pages/auth.tsx": `import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { z } from "zod";

import { useAuthProvider } from "@/auth/providers/active";
import { DASHBOARD_ROUTE } from "@/auth/types";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters");

const signUpSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: passwordSchema,
});

const signInSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type SignUpValues = z.infer<typeof signUpSchema>;
type SignInValues = z.infer<typeof signInSchema>;

function SignUpForm({ onSwitch }: { onSwitch: () => void }) {
  const navigate = useNavigate();
  const auth = useAuthProvider();
  const register = auth.useRegister();
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register: rhfRegister,
    handleSubmit,
    formState: { errors },
  } = useForm<SignUpValues>({ resolver: zodResolver(signUpSchema) });

  useEffect(() => {
    if (register.error) {
      setApiError(
        register.error instanceof Error
          ? register.error.message
          : "Could not create account.",
      );
    }
  }, [register.error]);

  async function onSubmit(data: SignUpValues) {
    setApiError(null);
    const result = await register.mutateAsync(data);
    if (result) {
      setApiError(result.error);
    } else {
      navigate(DASHBOARD_ROUTE);
    }
  }

  return (
    <Card className="border-border/50">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Create your account</CardTitle>
        <CardDescription>Start building</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@company.com"
              aria-invalid={!!errors.email}
              {...rhfRegister("email")}
            />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              placeholder="Min. 8 characters"
              aria-invalid={!!errors.password}
              {...rhfRegister("password")}
            />
            {errors.password && (
              <p className="text-xs text-destructive">
                {errors.password.message}
              </p>
            )}
          </div>
          {apiError && <p className="text-sm text-destructive">{apiError}</p>}
          <Button
            type="submit"
            className="w-full"
            disabled={register.isPending}
          >
            {register.isPending ? "Creating account…" : "Sign Up"}
          </Button>
        </form>
        <div className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <button
            type="button"
            onClick={onSwitch}
            className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            Sign in
          </button>
        </div>
      </CardContent>
    </Card>
  );
}

function SignInForm({ onSwitch }: { onSwitch: () => void }) {
  const navigate = useNavigate();
  const auth = useAuthProvider();
  const login = auth.useLogin();
  const [apiError, setApiError] = useState<string | null>(null);

  const {
    register: rhfRegister,
    handleSubmit,
    formState: { errors },
  } = useForm<SignInValues>({ resolver: zodResolver(signInSchema) });

  useEffect(() => {
    if (login.error) {
      setApiError(
        login.error instanceof Error
          ? login.error.message
          : "Sign in failed.",
      );
    }
  }, [login.error]);

  async function onSubmit(data: SignInValues) {
    setApiError(null);
    const result = await login.mutateAsync(data);
    if (result) {
      setApiError(result.error);
    } else {
      navigate(DASHBOARD_ROUTE);
    }
  }

  return (
    <Card className="border-border/50">
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Welcome back</CardTitle>
        <CardDescription>Sign in to your account</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="signin-email">Email</Label>
            <Input
              id="signin-email"
              type="email"
              placeholder="you@company.com"
              aria-invalid={!!errors.email}
              {...rhfRegister("email")}
            />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="signin-password">Password</Label>
            <Input
              id="signin-password"
              type="password"
              placeholder="Enter your password"
              aria-invalid={!!errors.password}
              {...rhfRegister("password")}
            />
            {errors.password && (
              <p className="text-xs text-destructive">
                {errors.password.message}
              </p>
            )}
          </div>
          {apiError && <p className="text-sm text-destructive">{apiError}</p>}
          <Button
            type="submit"
            className="w-full"
            disabled={login.isPending}
          >
            {login.isPending ? "Signing in…" : "Sign In"}
          </Button>
        </form>
        <div className="mt-6 text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{" "}
          <button
            type="button"
            onClick={onSwitch}
            className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            Sign up
          </button>
        </div>
      </CardContent>
    </Card>
  );
}

type View = "signup" | "signin";

export default function AuthPage() {
  const { isAuthenticated, isLoading } = useAuthProvider().useSession();
  const [view, setView] = useState<View>("signup");
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated && !isLoading)
      navigate(DASHBOARD_ROUTE, { replace: true });
  }, [isAuthenticated, isLoading, navigate]);

  if (isAuthenticated) return null;

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md">
        {view === "signup" && <SignUpForm onSwitch={() => setView("signin")} />}
        {view === "signin" && <SignInForm onSwitch={() => setView("signup")} />}
      </div>
    </main>
  );
}

/** Import the active provider hook. */
import { useAuthProvider } from "@/auth/providers/active";
`,
  },
  dependencies: {},
  devDependencies: {},
  scripts: {},
};
```

> **Note**: The `useAuthProvider` import is at the bottom to avoid circular-import
> concerns in the generated project. In practice ESM hoisting makes this fine, but
> keeping it last matches the surge/views pattern and is explicit.

#### `src/templates/auth/jwt.ts` (provider: jwt)

```ts
import type { Template } from "../types";

export const authJwt: Template = {
  files: {
    "src/auth/providers/active.ts": `export {
  useAuthProvider,
  useSession,
  useLogin,
  useRegister,
  useLogout,
} from "./jwt";
`,

    "src/auth/providers/jwt.ts": `import { api } from "@/lib/api";
import type { AuthProvider, AuthResult, Credentials, Session, User } from "@/auth/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";

const TOKEN_KEY = "auth_token";

function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

/** Probe the current session by calling GET /auth/me with the stored token. */
function useSession(): Session {
  const query = useQuery({
    queryKey: ["auth", "session"],
    queryFn: async () => {
      const token = getToken();
      if (!token) return null;
      const user = await api.get("auth/me", {
        headers: { Authorization: \`Bearer \${token}\` },
      }).json<User>();
      return user;
    },
    retry: false,
    staleTime: 1000 * 30,
  });

  return {
    user: query.data ?? null,
    isLoading: query.isLoading && getToken() !== null,
    isAuthenticated: !!query.data,
  };
}

function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (creds: Credentials): Promise<AuthResult> => {
      try {
        const { token } = await api
          .post("auth/login", { json: creds })
          .json<{ token: string }>();
        setToken(token);
        await queryClient.invalidateQueries({ queryKey: ["auth", "session"] });
        return null;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Login failed";
        return { error: msg };
      }
    },
  });
}

function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (creds: Credentials): Promise<AuthResult> => {
      try {
        const { token } = await api
          .post("auth/register", { json: creds })
          .json<{ token: string }>();
        setToken(token);
        await queryClient.invalidateQueries({ queryKey: ["auth", "session"] });
        return null;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Registration failed";
        return { error: msg };
      }
    },
  });
}

function useLogout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async () => {
      const token = getToken();
      if (token) {
        try {
          await api.post("auth/logout", {
            headers: { Authorization: \`Bearer \${token}\` },
          });
        } catch {
          // Best-effort — clear local state regardless
        }
      }
      clearToken();
      queryClient.setQueryData(["auth", "session"], null);
      navigate("/auth");
    },
  });
}

export function useAuthProvider(): AuthProvider {
  return { useSession, useLogin, useRegister, useLogout };
}
`,
  },
  dependencies: {},
  devDependencies: {},
  scripts: {},
};
```

> **Dependency note**: JWT provider uses the existing `src/lib/api.ts` (ky). No new deps.

#### `src/templates/auth/kratos.ts` (provider: kratos)

```ts
import type { Template } from "../types";

export const authKratos: Template = {
  files: {
    "src/auth/providers/active.ts": `export {
  useAuthProvider,
  useSession,
  useLogin,
  useRegister,
  useLogout,
} from "./kratos";
`,

    "src/auth/providers/kratos.ts": `import type { AuthProvider, AuthResult, Credentials, Session } from "@/auth/types";
import { Configuration, FrontendApi, type LoginFlow, type RegistrationFlow, type UiNode, type UiNodeInputAttributes, type UiText } from "@ory/kratos-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import axios from "axios";

/* ───── Kratos SDK setup ───── */

const KRATOS_PROXY_URL = \`\${import.meta.env.VITE_API_URL ?? ""}/auth/kratos\`;

const kratosAxios = axios.create({
  baseURL: KRATOS_PROXY_URL,
  withCredentials: true,
  headers: { "Content-Type": "application/json", Accept: "application/json" },
});

export const kratos = new FrontendApi(
  new Configuration({ basePath: "" }),
  "",
  kratosAxios,
);

export type { LoginFlow, RegistrationFlow, UiNode, UiNodeInputAttributes, UiText };

/* ───── Flow helpers ───── */

export function csrfToken(flow: { ui: { nodes: UiNode[] } }): string {
  const node = flow.ui.nodes.find(
    (n) =>
      n.type === "input" &&
      n.attributes.node_type === "input" &&
      n.attributes.name === "csrf_token",
  );
  return node && node.attributes.node_type === "input"
    ? String(node.attributes.value ?? "")
    : "";
}

export function firstFlowError(
  flow:
    | { ui: { messages?: UiText[]; nodes: Array<{ messages?: UiText[] }> } }
    | null
    | undefined,
): string | null {
  if (!flow) return null;
  const top = flow.ui.messages?.find((m) => m.type === "error");
  if (top?.text) return top.text;
  for (const node of flow.ui.nodes ?? []) {
    const err = node.messages?.find((m) => m.type === "error");
    if (err?.text) return err.text;
  }
  return null;
}

function extractFlow<T>(err: unknown): T | undefined {
  if (!err || typeof err !== "object") return undefined;
  const response = (err as { response?: { data?: unknown } }).response;
  const data = response?.data;
  if (!data || typeof data !== "object") return undefined;
  const candidate = data as { id?: unknown; ui?: unknown };
  if (typeof candidate.id !== "string" || !candidate.ui) return undefined;
  return data as T;
}

/* ───── Hooks ───── */

function useSession(): Session {
  const query = useQuery({
    queryKey: ["auth", "session"],
    queryFn: async () => {
      const { data } = await kratos.toSession();
      const identity = data.identity;
      if (!identity) return null;
      return {
        id: identity.id,
        email:
          (identity.traits as { email?: string })?.email ?? identity.id,
      };
    },
    retry: false,
    staleTime: 1000 * 30,
  });

  return {
    user: query.data ?? null,
    isLoading: query.isLoading,
    isAuthenticated: !!query.data,
  };
}

function useInitLoginFlow() {
  return useQuery({
    queryKey: ["kratos", "flow", "login"],
    queryFn: async () => {
      const { data } = await kratos.createBrowserLoginFlow();
      return data;
    },
    staleTime: 0,
    retry: false,
  });
}

function useInitRegistrationFlow() {
  return useQuery({
    queryKey: ["kratos", "flow", "registration"],
    queryFn: async () => {
      const { data } = await kratos.createBrowserRegistrationFlow();
      return data;
    },
    staleTime: 0,
    retry: false,
  });
}

function useLogin() {
  const queryClient = useQueryClient();
  const initFlow = useInitLoginFlow();
  return useMutation({
    mutationFn: async (creds: Credentials): Promise<AuthResult> => {
      if (!initFlow.data) return { error: "Auth flow not ready" };
      const token = csrfToken(initFlow.data);
      try {
        await kratos.updateLoginFlow({
          flow: initFlow.data.id,
          updateLoginFlowBody: {
            method: "password",
            identifier: creds.email,
            password: creds.password,
            ...(token ? { csrf_token: token } : {}),
          },
        });
        await queryClient.invalidateQueries({ queryKey: ["auth", "session"] });
        return null;
      } catch (err) {
        const flowWithErrors = extractFlow<LoginFlow>(err);
        if (flowWithErrors) {
          return { error: firstFlowError(flowWithErrors) ?? "Invalid credentials" };
        }
        const msg = err instanceof Error ? err.message : "Login failed";
        return { error: msg };
      }
    },
  });
}

function useRegister() {
  const queryClient = useQueryClient();
  const initFlow = useInitRegistrationFlow();
  return useMutation({
    mutationFn: async (creds: Credentials): Promise<AuthResult> => {
      if (!initFlow.data) return { error: "Auth flow not ready" };
      const token = csrfToken(initFlow.data);
      try {
        await kratos.updateRegistrationFlow({
          flow: initFlow.data.id,
          updateRegistrationFlowBody: {
            method: "password",
            password: creds.password,
            traits: { email: creds.email },
            ...(token ? { csrf_token: token } : {}),
          },
        });
        await queryClient.invalidateQueries({ queryKey: ["auth", "session"] });
        return null;
      } catch (err) {
        const flowWithErrors = extractFlow<RegistrationFlow>(err);
        if (flowWithErrors) {
          return { error: firstFlowError(flowWithErrors) ?? "Registration failed" };
        }
        const msg = err instanceof Error ? err.message : "Registration failed";
        return { error: msg };
      }
    },
  });
}

function useLogout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: async () => {
      try {
        await kratos.performBrowserLogoutFlow();
      } catch {
        // Best-effort
      }
      queryClient.setQueryData(["auth", "session"], null);
      navigate("/auth");
    },
  });
}

export function useAuthProvider(): AuthProvider {
  return { useSession, useLogin, useRegister, useLogout };
}
`,
  },
  dependencies: {
    "@ory/kratos-client": "^26.2.0",
    axios: "^1.18.0",
  },
  devDependencies: {},
  scripts: {},
};
```

### 3.3 Dynamic file changes

#### `generateRouter()` — new function in scaffold.ts

The router template needs to be dynamic when `--auth` is on. Currently `router.ts` is a static template. We need to make it dynamic (generated in `generateDynamicFiles()`), similar to how `main.tsx` and `providers.tsx` are already dynamic.

When `--auth` is OFF, we keep the current single-route router. When ON, we generate:

```tsx
// src/router.tsx (with --auth)
import { Route, Routes } from "react-router";
import { AuthGuard } from "@/auth/guard";
import AuthPage from "@/auth/pages/auth";
import { HomePage } from "@/pages/home";
import { DashboardPage } from "@/pages/dashboard";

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
}
```

We also need to add a `src/pages/dashboard.tsx` (a simple protected page so the app runs out of the box):

```tsx
import { Button } from "@/components/ui/button";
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
              ? `Signed in as ${user?.email}`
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
}
```

#### Updated `generateDynamicFiles()` (scaffold.ts)

```ts
export function generateDynamicFiles(features: SelectedFeatures): Record<string, string> {
  const files: Record<string, string> = {};

  files["src/main.tsx"] = generateMain(features);
  files["src/providers.tsx"] = generateProviders(features);
  files["src/router.tsx"] = generateRouter(features);  // NEW

  if (features.auth) {
    files["src/pages/dashboard.tsx"] = generateDashboardPage(features);
  }

  // .env.example
  let envVars = "VITE_API_URL=http://localhost:3000/api";
  if (features.sentry) envVars = `VITE_SENTRY_DSN=\n${envVars}`;
  if (features.posthog) envVars = `VITE_POSTHOG_KEY=\nVITE_POSTHOG_HOST=\n${envVars}`;
  if (features.mock) envVars = `VITE_MOCK_API=true\nVITE_MOCK_DELAY=300\n${envVars}`;
  files[".env.example"] = envVars;

  return files;
}
```

#### New `generateRouter()` function (scaffold.ts)

```ts
function generateRouter(features: SelectedFeatures): string {
  if (!features.auth) {
    // Current static router — keep as-is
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

  // Auth-enabled router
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
```

> **Important**: Because `src/router.tsx` is now dynamic, we must REMOVE it from
> the static `router.ts` template. The static template keeps `src/pages/home.tsx`
> only. The dynamic file overwrites whatever the static template wrote, but
> cleaner to just not emit it from the static template.

#### Change to `src/templates/router.ts`

Remove the `src/router.tsx` entry from the static template (it's now dynamic). Keep `src/pages/home.tsx`:

```ts
export const router: Template = {
  files: {
    "src/pages/home.tsx": `import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Github } from "lucide-react";

export function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Welcome</CardTitle>
          <CardDescription>
            Your project is ready. Start building.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            This project ships with React, Tailwind CSS, shadcn/ui,
            React Router, TanStack Query, Zustand, React Hook Form + Zod,
            Ky, Lucide Icons, Vitest, and Biome.
          </p>
          <Button asChild>
            <a href="https://github.com" target="_blank" rel="noreferrer">
              <Github className="size-4" />
              View on GitHub
            </a>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}`,
  },
  dependencies: { "react-router": "^7" },
  devDependencies: {},
  scripts: {},
};
```

### 3.4 Updated `SelectedFeatures`

```ts
export type AuthProvider = "jwt" | "kratos";

export interface SelectedFeatures {
  sentry: boolean;
  posthog: boolean;
  playwright: boolean;
  framer: boolean;
  auth: AuthProvider | null;  // NEW — null means no auth
  orval: boolean;              // NEW
  mock: boolean;               // NEW
}
```

### 3.5 Updated `scaffold()` template array

```ts
const templates = [
  base, tailwind, shadcn, router, query, zustand, forms, ky, testing,
];

// Auth (must come before orval so orval can detect auth and wire hooks)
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
```

### 3.6 Updated `generateProviders()` (scaffold.ts)

The auth session probe doesn't need a provider wrapper (it's just a hook that runs on mount). The providers.tsx stays simple — the session query auto-fetches when `AuthGuard` or `AuthPage` calls `useSession()`. No change to the provider tree itself.

However, if both `--auth` and `--sentry` are on, the `ErrorBoundary` still wraps. No special auth handling needed in providers.tsx.

### 3.7 CLI changes (index.ts)

#### `FEATURE_FLAGS`

```ts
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
```

#### `parseArgs()` — new cases

```ts
case "--auth":
  const provider = args[++i];
  if (!provider || !["jwt", "kratos"].includes(provider)) {
    console.error(pc.red(`Invalid auth provider "${provider}". Use: jwt, kratos`));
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
```

#### `interactiveFlow()` — sub-prompt for auth provider

After the multiselect, if `auth` was selected, prompt for the provider:

```ts
const selectedKeys = new Set(optional as string[]);

const features: SelectedFeatures = {
  sentry: selectedKeys.has("sentry"),
  posthog: selectedKeys.has("posthog"),
  playwright: selectedKeys.has("playwright"),
  framer: selectedKeys.has("framer"),
  orval: selectedKeys.has("orval"),
  mock: selectedKeys.has("mock"),
  auth: null,
};

if (selectedKeys.has("auth")) {
  const provider = await select({
    message: "Auth provider:",
    options: Object.entries(AUTH_PROVIDERS).map(([key, info]) => ({
      value: key,
      label: info.label,
      hint: info.hint,
    })),
    initialValue: "jwt",
  });
  if (isCancel(provider)) {
    cancel("Cancelled.");
    process.exit(0);
  }
  features.auth = provider as AuthProvider;
}
```

### 3.8 Data flow (auth)

```
App mount
  └─ providers.tsx → QueryClientProvider → BrowserRouter → Router
       └─ /dashboard route → AuthGuard
            └─ useAuthProvider().useSession()
                 ├─ JWT: reads localStorage token → GET /auth/me → User | null
                 └─ Kratos: kratos.toSession() → identity → User | null
            ├─ isLoading → "Checking your session…"
            ├─ !isAuthenticated → <Navigate to="/auth" />
            └─ isAuthenticated → render children

/auth route → AuthPage
  └─ SignInForm | SignUpForm
       └─ useAuthProvider().useLogin() / useRegister()
            ├─ JWT: POST /auth/login → store token → invalidate session query
            └─ Kratos: init flow → updateLoginFlow → invalidate session query
       └─ on success → navigate(DASHBOARD_ROUTE)
```

### 3.9 Edge cases

| Case | Handling |
|---|---|
| Token exists but expired (JWT) | `GET /auth/me` returns 401 → query fails → `isAuthenticated: false` → AuthGuard redirects. Token stays in localStorage (harmless; will be overwritten on next login). |
| Kratos flow expired | `updateLoginFlow` returns 422 with flow JSON → `extractFlow` pulls it out → form shows error. User retries (flow refetches via `staleTime: 0`). |
| `--auth` without `--orval` | JWT provider uses `src/lib/api.ts` (ky). Works standalone. |
| `--auth kratos` + `--orval` | Kratos SDK is separate from Orval (Kratos has its own SDK). Orval handles the rest of the API. Both coexist. |
| `--auth` + `--mock` | Mock provider fills in fake session. See §5. |
| Network down on session probe | `retry: false` → query fails → `isAuthenticated: false` → redirect to `/auth`. Not ideal (user might be signed in), but safe. Could add a `--mock` fallback. |

---

## 4. Feature 2: Orval/OpenAPI Pipeline

### 4.1 Design

Generate the codegen pipeline: `openapi.yaml` (source of truth) → `orval` CLI → `src/api/generated.ts` (typed TanStack Query hooks) → thin wrapper hooks in `src/api/hooks/`.

The generated file is gitignored and regenerated on every `build` and manually via `bun run generate:api`.

```
my-app/
├── openapi.yaml                 # user edits this
├── orval.config.ts              # Orval config
└── src/
    ├── axios-instance.ts        # axios mutator for Orval
    ├── api/
    │   ├── generated.ts         # Orval output (gitignored)
    │   └── hooks/
    │       ├── index.ts         # barrel
    │       └── use-users.ts     # example wrapper
    └── lib/api.ts               # ky (kept — used by auth JWT provider)
```

### 4.2 New template file: `src/templates/orval.ts`

```ts
import type { Template } from "./types";

export const orval: Template = {
  files: {
    "openapi.yaml": `openapi: 3.1.0
info:
  title: My API
  version: 1.0.0
  description: API spec — edit this and run \`bun run generate:api\`.

servers:
  - url: http://localhost:3000/api
    description: Local dev

paths:
  /health:
    get:
      operationId: healthCheck
      tags: [health]
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema:
                type: object
                properties:
                  status:
                    type: string
                    example: ok

  /users:
    get:
      operationId: listUsers
      tags: [users]
      responses:
        "200":
          description: User list
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: "#/components/schemas/User"
    post:
      operationId: createUser
      tags: [users]
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/CreateUserInput"
      responses:
        "201":
          description: Created
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/User"

  /users/{id}:
    get:
      operationId: getUser
      tags: [users]
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      responses:
        "200":
          description: OK
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/User"
        "404":
          description: Not found
    put:
      operationId: updateUser
      tags: [users]
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: "#/components/schemas/UpdateUserInput"
      responses:
        "200":
          description: Updated
          content:
            application/json:
              schema:
                $ref: "#/components/schemas/User"
    delete:
      operationId: deleteUser
      tags: [users]
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      responses:
        "204":
          description: Deleted

components:
  schemas:
    User:
      type: object
      properties:
        id:
          type: string
        email:
          type: string
          format: email
        role:
          type: string
          enum: [admin, user]
        created:
          type: string
          format: date-time
      required: [id, email]

    CreateUserInput:
      type: object
      properties:
        email:
          type: string
          format: email
        role:
          type: string
          enum: [admin, user]
          default: user
      required: [email]

    UpdateUserInput:
      type: object
      properties:
        email:
          type: string
          format: email
        role:
          type: string
          enum: [admin, user]
`,

    "orval.config.ts": `import { defineConfig } from "orval";

export default defineConfig({
  api: {
    input: "./openapi.yaml",
    output: {
      mode: "single",
      target: "./src/api/generated.ts",
      client: "react-query",
      httpClient: "axios",
      clean: false,
      override: {
        mutator: {
          path: "./src/axios-instance.ts",
          name: "axiosInstance",
        },
      },
    },
  },
});
`,

    "src/axios-instance.ts": `import axios from "axios";

export const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
  headers: { "Content-Type": "application/json" },
});

axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.data) {
      const apiError = error.response.data as {
        error: string;
        details?: Record<string, string>;
      };
      error.message =
        apiError.error ||
        \`\${error.response.status} \${error.response.statusText}\`;
    }
    return Promise.reject(error);
  },
);
`,

    "src/api/hooks/index.ts": `export * from "./use-users";
`,

    "src/api/hooks/use-users.ts": `import {
  listUsersQueryKey,
  useCreateUserMutation,
  useDeleteUserMutation,
  useListUsersQuery,
  useUpdateUserMutation,
} from "@/api/generated";
import { useQueryClient } from "@tanstack/react-query";

export function useUsers() {
  return useListUsersQuery();
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useCreateUserMutation({
    mutation: {
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: listUsersQueryKey() }),
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useUpdateUserMutation({
    mutation: {
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: listUsersQueryKey() }),
    },
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useDeleteUserMutation({
    mutation: {
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: listUsersQueryKey() }),
    },
  });
}
`,
  },

  dependencies: {
    orval: "^8.18.0",
    axios: "^1.18.0",
  },

  devDependencies: {},

  scripts: {
    "generate:api": "orval --config ./orval.config.ts",
  },
};
```

### 4.3 Dynamic changes for Orval

#### `generateDynamicFiles()` — modify build script

Orval needs the `build` script to run `generate:api` first. This is tricky because `build` is defined in the `base` template as `tsc -b && vite build`. We need to override it when Orval is on.

Add to `generateDynamicFiles()`:

```ts
// scripts override — Orval prepends generate:api to build
if (features.orval) {
  files["__scripts_override__"] = JSON.stringify({
    build: "bun run generate:api && tsc -b && vite build",
  });
}
```

Wait — `generateDynamicFiles` returns a `Record<string, string>` of file paths → content, not scripts. We need a different mechanism. The cleanest approach: handle script overrides in `scaffold()` after merging.

Actually, the simplest approach: the Orval template itself includes the `build` script override. Since `mergeTemplates` uses `Object.assign`, the Orval template's `scripts.build` will overwrite base's `scripts.build`:

```ts
// In orval.ts template:
scripts: {
  "generate:api": "orval --config ./orval.config.ts",
  "build": "bun run generate:api && tsc -b && vite build",  // overrides base
},
```

This works because Orval is pushed after base in the template array.

#### `.gitignore` — add generated.ts

The `.gitignore` is in the `base` template (static). We can't easily modify it dynamically without making it dynamic. Two options:

**Option A (chosen)**: Add `src/api/generated.ts` to `.gitignore` in the base template unconditionally. It's a no-op if Orval isn't used (the file just doesn't exist).

**Option B**: Make `.gitignore` dynamic. More complex, not worth it.

Go with Option A. Add this line to base.ts `.gitignore`:

```
src/api/generated.ts
```

#### `vite-env.d.ts` — no change needed

Orval generates its own types. The existing `VITE_API_URL` declaration is sufficient (axios instance reads it).

### 4.4 Interaction with `--auth jwt`

When both `--auth` and `--orval` are on, the JWT provider's `src/auth/providers/jwt.ts` currently uses `api` (ky) for auth endpoints. With Orval, those endpoints would be in `openapi.yaml` and have generated hooks.

**Decision**: Keep the JWT auth provider using `ky` directly. Auth endpoints are special (token storage, session probing) and don't benefit much from Orval's generated CRUD hooks. The Orval pipeline handles the app's domain API; auth has its own client. This matches surge/views where Kratos has its own SDK separate from Orval.

If the user wants auth via Orval-generated hooks, they can edit `src/auth/providers/jwt.ts` to import from `@/api/generated` instead of `@/lib/api`. The scaffold gives them the seam; they make the call.

### 4.5 Data flow (Orval)

```
Developer workflow:
  1. Edit openapi.yaml (add/modify endpoint)
  2. Run `bun run generate:api`
       └─ orval reads openapi.yaml
       └─ orval reads orval.config.ts (mutator: src/axios-instance.ts)
       └─ orval writes src/api/generated.ts
            ├─ typed request/response interfaces
            ├─ queryKey functions (e.g. listUsersQueryKey)
            ├─ queryOptions functions
            └─ use*Query / use*Mutation hooks
  3. Import hooks in pages via src/api/hooks/* wrappers
  4. Run `bun run build`
       └─ generate:api runs first (ensures generated.ts is fresh)
       └─ tsc -b (type-checks against generated types)
       └─ vite build (bundles)

Runtime:
  Page calls useUsers()
    └─ useListUsersQuery() (from generated.ts)
         └─ queryFn calls axiosInstance.get("/users")
              └─ axiosInstance sends to VITE_API_URL
              └─ response interceptor normalizes errors
         └─ TanStack Query caches by listUsersQueryKey()
```

### 4.6 Edge cases

| Case | Handling |
|---|---|
| `openapi.yaml` has syntax errors | `orval` CLI fails with a parse error. `generate:api` script exits non-zero. `build` fails. User fixes the spec. |
| Backend doesn't match spec | Runtime 404/500. TanStack Query shows error state. No compile-time protection (this is inherent to spec-first). |
| `generated.ts` deleted | `.gitignore` excludes it, so it's not in git. `bun run build` regenerates it. `bun run dev` does NOT regenerate (Vite doesn't run generate:api). User must run `bun run generate:api` manually after pulling. |
| `--orval` without `--auth` | Fine. Orval is standalone. |
| `--orval` + `--mock` | See §6.3. Mock layer wraps generated hooks with fallback. |
| Orval generates a huge file | `mode: "single"` puts everything in one `generated.ts`. For large APIs, user can switch to `mode: "split"` in `orval.config.ts`. We scaffold `single` for simplicity. |

---

## 5. Feature 3: Mock API Layer

### 5.1 Design

Generate a mock API module with:
- In-memory fixture data
- Artificial delays (simulating network latency)
- TanStack Query hooks that wrap the mock functions
- Optional auto-fallback when the real API is unreachable

```
src/
├── lib/mock-api.ts              # mock functions + fixtures + delay helper
└── api/
    └── hooks/
        └── use-mock.ts          # TanStack Query wrappers
```

### 5.2 New template file: `src/templates/mock.ts`

```ts
import type { Template } from "./types";

export const mockApi: Template = {
  files: {
    "src/lib/mock-api.ts": `/** Mock API — simulates backend calls with artificial delays.
 *  Set VITE_MOCK_DELAY (ms) in .env to control latency. Default 300ms.
 */

const DELAY = Number(import.meta.env.VITE_MOCK_DELAY ?? 300);

function delay(ms: number = DELAY): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ───── Types ───── */

export interface User {
  id: string;
  email: string;
  role: "admin" | "user";
  created: string;
}

export interface CreateUserInput {
  email: string;
  role?: "admin" | "user";
}

/* ───── Fixtures ───── */

const users: User[] = [
  {
    id: "1",
    email: "admin@example.com",
    role: "admin",
    created: "2025-01-01T00:00:00.000Z",
  },
  {
    id: "2",
    email: "user@example.com",
    role: "user",
    created: "2025-03-15T00:00:00.000Z",
  },
  {
    id: "3",
    email: "jane@example.com",
    role: "user",
    created: "2025-06-20T00:00:00.000Z",
  },
];

/* ───── Mock functions ───── */

export async function listUsers(): Promise<User[]> {
  await delay();
  return [...users];
}

export async function getUser(id: string): Promise<User> {
  await delay();
  const user = users.find((u) => u.id === id);
  if (!user) throw new Error("User not found");
  return { ...user };
}

export async function createUser(input: CreateUserInput): Promise<User> {
  await delay();
  if (!input.email.includes("@")) throw new Error("Invalid email");
  const user: User = {
    id: crypto.randomUUID(),
    email: input.email,
    role: input.role ?? "user",
    created: new Date().toISOString(),
  };
  users.push(user);
  return user;
}

export async function updateUser(
  id: string,
  input: Partial<CreateUserInput>,
): Promise<User> {
  await delay();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) throw new Error("User not found");
  users[idx] = { ...users[idx]!, ...input };
  return { ...users[idx]! };
}

export async function deleteUser(id: string): Promise<void> {
  await delay();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) throw new Error("User not found");
  users.splice(idx, 1);
}

/* ───── Auth mocks (only useful with --auth) ───── */

export async function mockSession(): Promise<User | null> {
  await delay(200);
  return users[0] ?? null;
}

export async function mockLogin(email: string, _password: string): Promise<{ token: string }> {
  await delay(500);
  return { token: "mock-jwt-token-" + email };
}

export async function mockRegister(email: string, _password: string): Promise<{ token: string }> {
  await delay(600);
  return { token: "mock-jwt-token-" + email };
}
`,

    "src/api/hooks/use-mock.ts": `import {
  type CreateUserInput,
  type User,
  createUser,
  deleteUser,
  getUser,
  listUsers,
  mockLogin,
  mockRegister,
  mockSession,
  updateUser,
} from "@/lib/mock-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

/* ───── User CRUD ───── */

export function useMockUsers() {
  return useQuery({
    queryKey: ["mock", "users"],
    queryFn: listUsers,
    placeholderData: (prev) => prev,
  });
}

export function useMockUser(id: string) {
  return useQuery({
    queryKey: ["mock", "users", id],
    queryFn: () => getUser(id),
    enabled: !!id,
  });
}

export function useMockCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserInput) => createUser(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mock", "users"] }),
  });
}

export function useMockUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<CreateUserInput> }) =>
      updateUser(id, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mock", "users"] }),
  });
}

export function useMockDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mock", "users"] }),
  });
}

/* ───── Auth (for --auth + --mock combo) ───── */

export function useMockSession() {
  return useQuery({
    queryKey: ["mock", "session"],
    queryFn: mockSession,
    staleTime: 1000 * 30,
  });
}

export function useMockLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      mockLogin(email, password),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mock", "session"] }),
  });
}

export function useMockRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      mockRegister(email, password),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mock", "session"] }),
  });
}
`,
  },

  dependencies: {},

  devDependencies: {},

  scripts: {},
};
```

### 5.3 Env vars

`generateDynamicFiles()` adds to `.env.example`:

```
VITE_MOCK_API=true
VITE_MOCK_DELAY=300
```

### 5.4 Auto-fallback integration (Orval + Mock)

When both `--orval` and `--mock` are on, we generate a fallback wrapper in `src/api/hooks/use-users.ts` that tries the real API first, falls back to mock on failure:

This is generated by a **new dynamic file** `src/api/hooks/use-users.ts` that overrides the Orval template's static version:

```ts
function generateUsersHook(features: SelectedFeatures): string {
  if (!features.orval) {
    // No Orval — no wrapper needed (mock hooks are used directly)
    return "";
  }

  if (features.mock) {
    // Orval + Mock — fallback wrapper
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

  // Orval only — thin wrapper (same as the Orval template's static version)
  return `import { useListUsersQuery } from "@/api/generated";

export function useUsers() {
  return useListUsersQuery();
}
`;
}
```

When `--mock` is on AND `--orval` is off, the user imports mock hooks directly:

```ts
import { useMockUsers } from "@/api/hooks/use-mock";
```

### 5.5 Mock + Auth integration

When `--auth jwt` + `--mock` are both on, generate a mock auth provider:

Dynamic file `src/auth/providers/active.ts` (overrides the JWT template's version):

```ts
// When auth=jwt and mock=true
export {
  useAuthProvider,
  useSession,
  useLogin,
  useRegister,
  useLogout,
} from "./mock";
```

And a new dynamic file `src/auth/providers/mock.ts`:

```ts
import type { AuthProvider, AuthResult, Credentials, Session } from "@/auth/types";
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
```

### 5.6 Edge cases

| Case | Handling |
|---|---|
| `--mock` only (no orval, no auth) | User imports `useMockUsers` directly from `@/api/hooks/use-mock`. Works standalone. |
| `--mock` + `--auth` (no orval) | Mock auth provider generated. Login/register/session all use mock functions. |
| `--mock` + `--orval` (no auth) | `useUsers()` wrapper tries real API, falls back to mock. Other generated hooks stay as-is (user can add fallback wrappers manually). |
| All three on | Mock auth provider + Orval fallback wrappers for domain API. |
| Mock data mutated during session | In-memory — resets on page reload. Sufficient for dev/testing. |
| `VITE_MOCK_API=false` | Currently not wired (mock hooks always use mock functions). Could add a conditional in the fallback wrapper to skip mock when disabled. **Decision**: leave as always-on when `--mock` is selected. User removes the `--mock` hooks if they don't want them. |

---

## 6. Cross-Feature Interactions

### 6.1 Interaction matrix

| auth | orval | mock | Generated output |
|------|-------|------|-------------------|
| — | — | — | Current fab output (unchanged) |
| jwt | — | — | JWT auth provider (ky), AuthGuard, AuthPage, /dashboard route |
| kratos | — | — | Kratos auth provider (SDK), AuthGuard, AuthPage, /dashboard route |
| — | ✓ | — | openapi.yaml, orval.config.ts, axios-instance.ts, generated hooks, build script |
| — | — | ✓ | mock-api.ts, use-mock.ts, env vars |
| jwt | ✓ | — | JWT auth (ky) + Orval for domain API. Two HTTP clients (ky for auth, axios for Orval). |
| kratos | ✓ | — | Kratos SDK + Orval. Three HTTP clients (ky, axios, Kratos SDK). |
| jwt | — | ✓ | JWT auth uses mock login/register/session. Mock data for domain. |
| kratos | — | ✓ | Kratos auth (real) + mock domain data. Kratos doesn't mock (it needs a real Kratos server). |
| jwt | ✓ | ✓ | JWT auth (mock) + Orval domain API with mock fallback. |
| kratos | ✓ | ✓ | Kratos auth (real) + Orval domain API with mock fallback. |

### 6.2 Template merge order (updated)

```
base → tailwind → shadcn → router → query → zustand → forms → ky → testing
  → [authTypes → authGuard → authPage → authJwt|authKratos]    (if auth)
  → [orval]                                                      (if orval)
  → [mockApi]                                                    (if mock)
  → [framer] → [playwright] → [sentry] → [posthog]              (if optionals)
```

Then `generateDynamicFiles()` runs and overrides:
- `src/main.tsx` (sentry)
- `src/providers.tsx` (sentry, posthog)
- `src/router.tsx` (auth — adds /auth and /dashboard routes)
- `src/pages/dashboard.tsx` (auth — new file)
- `src/auth/providers/active.ts` (auth + mock → mock provider override)
- `src/auth/providers/mock.ts` (auth + mock → new file)
- `src/api/hooks/use-users.ts` (orval + mock → fallback wrapper override)
- `.env.example` (all features)

### 6.3 Dynamic file generation logic

```ts
function generateDynamicFiles(features: SelectedFeatures): Record<string, string> {
  const files: Record<string, string> = {};

  files["src/main.tsx"] = generateMain(features);
  files["src/providers.tsx"] = generateProviders(features);
  files["src/router.tsx"] = generateRouter(features);

  if (features.auth) {
    files["src/pages/dashboard.tsx"] = generateDashboardPage();

    // Mock override for auth provider
    if (features.mock) {
      files["src/auth/providers/active.ts"] = generateMockActiveProvider();
      files["src/auth/providers/mock.ts"] = generateMockAuthProvider();
    }
  }

  // Orval + Mock fallback wrapper
  if (features.orval && features.mock) {
    files["src/api/hooks/use-users.ts"] = generateUsersFallbackHook();
  }

  // .env.example
  let envVars = "VITE_API_URL=http://localhost:3000/api";
  if (features.sentry) envVars = `VITE_SENTRY_DSN=\n${envVars}`;
  if (features.posthog) envVars = `VITE_POSTHOG_KEY=\nVITE_POSTHOG_HOST=\n${envVars}`;
  if (features.mock) envVars = `VITE_MOCK_API=true\nVITE_MOCK_DELAY=300\n${envVars}`;
  files[".env.example"] = envVars;

  return files;
}
```

---

## 7. Refactor: Provider Composition

### Problem

The current `generateProviders()` (scaffold.ts:97-165) has a hardcoded 4-combo matrix for sentry/posthog. Adding auth and mock would explode the combinatorial complexity.

### Solution: Array-based provider composition

Rewrite `generateProviders()` to build an array of provider wrappers and join them:

```ts
function generateProviders(features: SelectedFeatures): string {
  const imports: string[] = [
    'import { QueryClient, QueryClientProvider } from "@tanstack/react-query";',
    'import { BrowserRouter } from "react-router";',
    'import { Router } from "@/router";',
  ];

  const wrappers: Array<{ import: string; component: string; indent: number }> = [];

  if (features.sentry) {
    imports.push('import * as Sentry from "@sentry/react";');
    wrappers.push({
      import: "",
      component: "Sentry.ErrorBoundary fallback={<ErrorFallback />}",
      indent: 2,
    });
  }

  if (features.posthog) {
    imports.push('import { PostHogProvider } from "@/lib/posthog";');
    wrappers.push({
      import: "",
      component: "PostHogProvider",
      indent: 2,
    });
  }

  // Build nested JSX
  let innerJsx = "<Router />";
  for (let i = wrappers.length - 1; i >= 0; i--) {
    const w = wrappers[i]!;
    const indent = " ".repeat(w.indent);
    innerJsx = `<${w.component}>\n${indent}  ${innerJsx}\n${indent}</${w.component.split(" ")[0]}>`;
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
        ${innerJsx}
      </BrowserRouter>
    </QueryClientProvider>
  );
}`;
}
```

This eliminates the combinatorial explosion. Any number of providers can be added by pushing to the `wrappers` array.

---

## 8. Test Plan

### 8.1 fab CLI tests (manual)

Since fab has no test suite currently, we verify manually:

| Test | Command | Expected |
|------|---------|----------|
| No features | `bun src/index.ts test-app --yes --no-install` | Current behavior, no auth/orval/mock files |
| Auth JWT | `bun src/index.ts test-app --yes --auth jwt --no-install` | `src/auth/` dir with types, guard, page, jwt provider. Router has /auth + /dashboard. |
| Auth Kratos | `bun src/index.ts test-app --yes --auth kratos --no-install` | Same as JWT but with kratos.ts, `@ory/kratos-client` + `axios` in deps |
| Orval | `bun src/index.ts test-app --yes --orval --no-install` | `openapi.yaml`, `orval.config.ts`, `src/axios-instance.ts`, `generate:api` script, modified `build` script |
| Mock | `bun src/index.ts test-app --yes --mock --no-install` | `src/lib/mock-api.ts`, `src/api/hooks/use-mock.ts`, env vars |
| Auth + Orval | `bun src/index.ts test-app --yes --auth jwt --orval --no-install` | Both feature sets generated, no conflicts |
| Auth + Mock | `bun src/index.ts test-app --yes --auth jwt --mock --no-install` | Mock auth provider overrides JWT, mock session/login/register |
| All three | `bun src/index.ts test-app --yes --auth jwt --orval --mock --no-install` | Full stack: mock auth, orval domain API with mock fallback |
| Interactive auth prompt | `bun src/index.ts` → select Auth → select JWT | Provider sub-prompt appears, selection respected |
| Invalid auth provider | `bun src/index.ts test-app --auth foo` | Error: "Invalid auth provider 'foo'. Use: jwt, kratos" |

### 8.2 Generated project tests

After scaffolding, verify the generated project:

| Test | Command | Expected |
|------|---------|----------|
| Type-check (no auth) | `cd test-app && bunx tsc --noEmit` | No errors |
| Type-check (auth jwt) | `cd test-app && bunx tsc --noEmit` | No errors (auth types resolve) |
| Type-check (auth kratos) | `cd test-app && bun install && bunx tsc --noEmit` | No errors (after installing kratos-client) |
| Type-check (orval) | `cd test-app && bun install && bun run generate:api && bunx tsc --noEmit` | No errors (generated.ts exists) |
| Lint | `cd test-app && bun run lint` | Biome passes |
| Build (no orval) | `cd test-app && bun run build` | Vite build succeeds |
| Build (orval) | `cd test-app && bun run build` | `generate:api` runs first, then build succeeds |
| Dev server | `cd test-app && bun run dev` | Server starts, page loads |
| Auth flow (mock) | Open `/auth`, fill form, submit | Redirects to /dashboard (mock) |
| Auth guard | Visit /dashboard without session | Redirects to /auth |

### 8.3 Regression tests

| Test | What to verify |
|------|----------------|
| Sentry still works | `--sentry` generates same main.tsx and providers.tsx as before |
| PostHog still works | `--posthog` generates same posthog.ts and providers.tsx |
| Playwright still works | `--playwright` generates same config and spec |
| Framer still works | `--framer` adds `motion` dep |
| All optionals + all new | `--sentry --posthog --playwright --framer --auth jwt --orval --mock` — everything coexists |

---

## 9. Implementation Order

### Phase 1: Refactor provider composition (prerequisite)

1. Rewrite `generateProviders()` in scaffold.ts to use array-based composition (§7)
2. Verify all 4 sentry/posthog combos still produce identical output
3. This unblocks adding more providers without combinatorial explosion

### Phase 2: Make router.tsx dynamic

1. Remove `src/router.tsx` from `src/templates/router.ts` (keep `src/pages/home.tsx`)
2. Add `generateRouter()` function in scaffold.ts
3. When `features.auth` is false, generate the same router as before (regression-safe)
4. Verify no-auth output is byte-identical to current

### Phase 3: Auth system

1. Create `src/templates/auth/` directory with 5 files:
   - `types.ts` (authTypes template)
   - `guard.tsx` (authGuard template)
   - `page.tsx` (authPage template)
   - `jwt.ts` (authJwt template)
   - `kratos.ts` (authKratos template)
2. Update `src/templates/index.ts` barrel exports
3. Update `SelectedFeatures` in scaffold.ts (add `auth: AuthProvider | null`)
4. Update `scaffold()` to push auth templates
5. Update `generateDynamicFiles()` for router + dashboard page
6. Update CLI (index.ts): FEATURE_FLAGS, AUTH_PROVIDERS, parseArgs, interactiveFlow, printFeatureSummary, showHelp
7. Test all auth combos manually

### Phase 4: Orval pipeline

1. Create `src/templates/orval.ts`
2. Update `src/templates/index.ts` barrel
3. Update `SelectedFeatures` (add `orval: boolean`)
4. Update `scaffold()` to push orval template
5. Update `.gitignore` in base.ts (add `src/api/generated.ts`)
6. Update CLI (index.ts)
7. Test orval alone and orval + auth

### Phase 5: Mock API layer

1. Create `src/templates/mock.ts`
2. Update `src/templates/index.ts` barrel
3. Update `SelectedFeatures` (add `mock: boolean`)
4. Update `scaffold()` to push mock template
5. Update `generateDynamicFiles()` for env vars + mock auth provider override + orval fallback hook
6. Update CLI (index.ts)
7. Test all mock combos

### Phase 6: Cross-feature integration

1. Implement mock auth provider dynamic generation
2. Implement orval + mock fallback hook dynamic generation
3. Test all 8 combinations from the interaction matrix (§6.1)
4. Update README.md with new flags
5. Update AGENTS.md with new architecture notes

---

## 10. Risk Register

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Orval generated code has type errors against our tsconfig | Medium | High | Test `tsc --noEmit` after `generate:api` in the scaffolded project. Fix tsconfig if needed. Orval generates standard TS — should work with our strict config. |
| Kratos SDK version mismatch with proxy | Low | Medium | Pin `@ory/kratos-client: ^26.2.0` (same as surge/views). User can bump. |
| Provider composition JSX indentation is wrong | Medium | Low | Unit-test the `generateProviders()` output by string comparison for all combos. |
| `active.ts` mock override conflicts with jwt template | Medium | Medium | Dynamic files merge AFTER static templates, so the mock `active.ts` overwrites the JWT `active.ts`. Verified by merge order. |
| `build` script override by Orval breaks `--no-install` flow | Low | Low | The script is in package.json regardless. `generate:api` only runs when orval is installed. If `--no-install`, `bun run build` will fail on `generate:api` (orval not found) — acceptable (user must install first). |
| Auth page imports `useAuthProvider` at bottom of file | Low | Low | ESM hoisting handles this. Tested in surge/views (same pattern). |
| Orval + Kratos both install axios | None | None | `Object.assign` merge — same key, same value. No conflict. |
| Mock data not resetting between tests | Medium | Medium | Document that mock data is in-memory and resets on reload. For Vitest, user can import mock functions as fixture factories (deterministic). |
| `src/api/generated.ts` in .gitignore breaks apps that commit it | Low | Low | User can remove the line from .gitignore if they want to commit generated code. Default is to gitignore (matches surge/views). |

---

## Appendix A: Full file tree after all features

With `--auth jwt --orval --mock`:

```
my-app/
├── index.html
├── vite.config.ts
├── tsconfig.json
├── tsconfig.node.json
├── biome.json
├── components.json
├── vitest.config.ts
├── playwright.config.ts          # if --playwright
├── orval.config.ts               # NEW (orval)
├── openapi.yaml                  # NEW (orval)
├── .env.example                  # dynamic (all features)
├── .gitignore                    # base + src/api/generated.ts
├── package.json
├── public/favicon.svg
├── e2e/home.spec.ts              # if --playwright
└── src/
    ├── main.tsx                  # dynamic (sentry)
    ├── providers.tsx             # dynamic (sentry, posthog)
    ├── router.tsx                # dynamic (auth)
    ├── axios-instance.ts         # NEW (orval)
    ├── vite-env.d.ts
    ├── pages/
    │   ├── home.tsx
    │   └── dashboard.tsx         # NEW (auth)
    ├── auth/                     # NEW (auth)
    │   ├── types.ts
    │   ├── guard.tsx
    │   ├── pages/
    │   │   └── auth.tsx
    │   └── providers/
    │       ├── active.ts         # dynamic (mock overrides jwt)
    │       ├── jwt.ts
    │       └── mock.ts           # dynamic (auth + mock)
    ├── api/
    │   ├── generated.ts          # gitignored (orval)
    │   └── hooks/
    │       ├── index.ts          # (orval)
    │       ├── use-users.ts      # dynamic (orval + mock fallback)
    │       └── use-mock.ts       # NEW (mock)
    ├── stores/
    │   └── app.ts
    ├── styles/
    │   └── globals.css
    ├── lib/
    │   ├── api.ts                # ky (always)
    │   ├── utils.ts              # cn()
    │   ├── mock-api.ts           # NEW (mock)
    │   ├── posthog.ts            # if --posthog
    │   └── kratos.ts             # if --auth kratos (not in this combo)
    ├── components/
    │   └── ui/
    │       ├── button.tsx
    │       ├── card.tsx
    │       ├── input.tsx
    │       ├── label.tsx
    │       └── textarea.tsx
    └── test/
        ├── setup.ts
        ├── providers.tsx
        └── basic.test.tsx
```

## Appendix B: package.json dependencies (all features)

```json
{
  "dependencies": {
    "@hookform/resolvers": "^3",
    "@ory/kratos-client": "^26.2.0",        // --auth kratos
    "@radix-ui/react-slot": "^1.3.0",
    "@sentry/react": "^9",                   // --sentry
    "@tanstack/react-query": "^5",
    "axios": "^1.18.0",                      // --orval or --auth kratos
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "ky": "^1",
    "lucide-react": "^0.545.0",
    "motion": "^12",                         // --framer
    "orval": "^8.18.0",                      // --orval
    "posthog-js": "^1",                      // --posthog
    "radix-ui": "^1.5.0",
    "react": "^19",
    "react-dom": "^19",
    "react-hook-form": "^7",
    "react-router": "^7",
    "tailwind-merge": "^3.3.1",
    "zod": "^3",
    "zustand": "^5"
  },
  "devDependencies": {
    "@biomejs/biome": "^1.9.4",
    "@playwright/test": "^1",                // --playwright
    "@tailwindcss/vite": "^4",
    "@testing-library/jest-dom": "^6",
    "@testing-library/react": "^16",
    "@testing-library/user-event": "^14",
    "@types/node": "^22",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "@vitejs/plugin-react": "^4",
    "jsdom": "^26",
    "tailwindcss": "^4",
    "typescript": "^5",
    "vite": "^6",
    "vitest": "^3"
  }
}
```

## Appendix C: scripts (all features)

```json
{
  "scripts": {
    "build": "bun run generate:api && tsc -b && vite build",  // --orval overrides
    "dev": "vite",
    "e2e": "playwright test",                                  // --playwright
    "e2e:ui": "playwright test --ui",                          // --playwright
    "format": "biome format --write",
    "generate:api": "orval --config ./orval.config.ts",        // --orval
    "lint": "biome check",
    "lint:fix": "biome check --write",
    "preview": "vite preview",
    "test": "vitest run",
    "test:coverage": "vitest run --coverage",
    "test:watch": "vitest"
  }
}
```
