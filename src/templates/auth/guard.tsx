import type { Template } from "../types";

export const authGuard: Template = {
  files: {
    "src/auth/guard.tsx": `import { useAuthProvider } from "@/auth/providers/active";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

interface AuthGuardProps {
  children: ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const { isAuthenticated, isLoading } = useAuthProvider().useSession();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-muted-foreground">Checking your session\u2026</p>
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
