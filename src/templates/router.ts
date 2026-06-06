import type { Template } from "./types";

export const router: Template = {
  files: {
    "src/router.tsx": `import { Routes, Route } from "react-router";
import { HomePage } from "@/pages/home";

export function Router() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
    </Routes>
  );
}`,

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

  dependencies: {
    "react-router": "^7",
  },
  devDependencies: {},
  scripts: {},
};
