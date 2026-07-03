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
