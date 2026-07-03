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
            {register.isPending ? "Creating account\u2026" : "Sign Up"}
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
              <p className="text-xs text-destructive">
                {errors.email.message}
              </p>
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
            {login.isPending ? "Signing in\u2026" : "Sign In"}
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
`,
  },
  dependencies: {},
  devDependencies: {},
  scripts: {},
};
