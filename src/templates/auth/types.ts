import type { Template } from "../types";

export const authTypes: Template = {
  files: {
    "src/auth/types.ts": `export interface User {
  id: string;
  email: string;
  [key: string]: unknown;
}

export interface Credentials {
  email: string;
  password: string;
}

export interface Session {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

export type AuthResult = { error: string } | null;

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

export const DASHBOARD_ROUTE = "/dashboard";
`,
  },
  dependencies: {},
  devDependencies: {},
  scripts: {},
};
