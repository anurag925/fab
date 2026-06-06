import type { Template } from "./types";

export const testing: Template = {
  files: {
    "vitest.config.ts": `import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    css: true,
  },
});`,

    "src/test/setup.ts": `import "@testing-library/jest-dom/vitest";`,

    "src/test/basic.test.tsx": `import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { HomePage } from "@/pages/home";
import { TestProviders } from "@/test/providers";

describe("HomePage", () => {
  it("renders the welcome message", () => {
    render(
      <TestProviders>
        <HomePage />
      </TestProviders>,
    );
    expect(screen.getByText("Welcome")).toBeInTheDocument();
  });
});`,

    "src/test/providers.tsx": `import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false },
  },
});

export function TestProviders({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}`,
  },

  dependencies: {},
  devDependencies: {
    vitest: "^3",
    jsdom: "^26",
    "@vitejs/plugin-react": "^4",
    "@testing-library/react": "^16",
    "@testing-library/jest-dom": "^6",
    "@testing-library/user-event": "^14",
  },
  scripts: {
    test: "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
  },
};
