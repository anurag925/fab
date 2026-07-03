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
