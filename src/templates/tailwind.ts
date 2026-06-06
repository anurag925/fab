import type { Template } from "./types";

export const tailwind: Template = {
  files: {
    "src/styles/globals.css": `@import "tailwindcss";

@custom-variant dark (&:is(.dark *));

:root {
  --background: oklch(1.0000 0 0);
  --foreground: oklch(0.1451 0 0);
  --card: oklch(1.0000 0 0);
  --card-foreground: oklch(0.1451 0 0);
  --popover: oklch(1.0000 0 0);
  --popover-foreground: oklch(0.1451 0 0);
  --primary: oklch(0.2055 0 0);
  --primary-foreground: oklch(0.9851 0 0);
  --secondary: oklch(0.9670 0 0);
  --secondary-foreground: oklch(0.2055 0 0);
  --muted: oklch(0.9670 0 0);
  --muted-foreground: oklch(0.5561 0 0);
  --accent: oklch(0.9670 0 0);
  --accent-foreground: oklch(0.2055 0 0);
  --destructive: oklch(0.5775 0.2441 29.2339);
  --destructive-foreground: oklch(0.9851 0 0);
  --border: oklch(0.9222 0 0);
  --input: oklch(0.9222 0 0);
  --ring: oklch(0.1451 0 0);
  --chart-1: oklch(0.6383 0.1971 27.5865);
  --chart-2: oklch(0.5861 0.1597 183.2054);
  --chart-3: oklch(0.3761 0.1274 276.0687);
  --chart-4: oklch(0.7626 0.1583 64.0909);
  --chart-5: oklch(0.7541 0.1639 76.1775);
  --sidebar: oklch(0.9851 0 0);
  --sidebar-foreground: oklch(0.1451 0 0);
  --sidebar-primary: oklch(0.2055 0 0);
  --sidebar-primary-foreground: oklch(0.9851 0 0);
  --sidebar-accent: oklch(0.9670 0 0);
  --sidebar-accent-foreground: oklch(0.2055 0 0);
  --sidebar-border: oklch(0.9222 0 0);
  --sidebar-ring: oklch(0.1451 0 0);
  --radius: 0.625rem;
  --shadow-2xs: 0px 1px 3px 0px hsl(0 0% 0% / 0.05);
  --shadow-xs: 0px 1px 3px 0px hsl(0 0% 0% / 0.05);
  --shadow-sm: 0px 1px 3px 0px hsl(0 0% 0% / 0.1), 0px 1px 2px -1px hsl(0 0% 0% / 0.1);
  --shadow: 0px 1px 3px 0px hsl(0 0% 0% / 0.1), 0px 1px 2px -1px hsl(0 0% 0% / 0.1);
  --shadow-md: 0px 1px 3px 0px hsl(0 0% 0% / 0.1), 0px 2px 4px -1px hsl(0 0% 0% / 0.1);
  --shadow-lg: 0px 1px 3px 0px hsl(0 0% 0% / 0.1), 0px 4px 6px -1px hsl(0 0% 0% / 0.1);
  --shadow-xl: 0px 1px 3px 0px hsl(0 0% 0% / 0.1), 0px 8px 10px -1px hsl(0 0% 0% / 0.1);
  --shadow-2xl: 0px 1px 3px 0px hsl(0 0% 0% / 0.25);
  --tracking-normal: 0rem;
  --spacing: 0.25rem;
}

.dark {
  --background: oklch(0.1451 0 0);
  --foreground: oklch(0.9851 0 0);
  --card: oklch(0.1451 0 0);
  --card-foreground: oklch(0.9851 0 0);
  --popover: oklch(0.1451 0 0);
  --popover-foreground: oklch(0.9851 0 0);
  --primary: oklch(0.9851 0 0);
  --primary-foreground: oklch(0.2055 0 0);
  --secondary: oklch(0.2687 0 0);
  --secondary-foreground: oklch(0.9851 0 0);
  --muted: oklch(0.2687 0 0);
  --muted-foreground: oklch(0.7081 0 0);
  --accent: oklch(0.2687 0 0);
  --accent-foreground: oklch(0.9851 0 0);
  --destructive: oklch(0.3961 0.1405 25.7230);
  --destructive-foreground: oklch(0.6374 0.2354 25.3899);
  --border: oklch(0.2687 0 0);
  --input: oklch(0.2687 0 0);
  --ring: oklch(0.5551 0 0);
  --chart-1: oklch(0.4892 0.1690 265.2335);
  --chart-2: oklch(0.6999 0.1217 155.6060);
  --chart-3: oklch(0.7483 0.1442 63.6085);
  --chart-4: oklch(0.5632 0.1527 281.2582);
  --chart-5: oklch(0.5345 0.1637 1.2622);
  --sidebar: oklch(0.2055 0 0);
  --sidebar-foreground: oklch(0.9670 0 0);
  --sidebar-primary: oklch(0.4892 0.1690 265.2335);
  --sidebar-primary-foreground: oklch(0.9670 0 0);
  --sidebar-accent: oklch(0.2687 0 0);
  --sidebar-accent-foreground: oklch(0.9670 0 0);
  --sidebar-border: oklch(0.2687 0 0);
  --sidebar-ring: oklch(0.5551 0 0);
  --shadow-2xs: 0px 1px 3px 0px hsl(0 0% 0% / 0.05);
  --shadow-xs: 0px 1px 3px 0px hsl(0 0% 0% / 0.05);
  --shadow-sm: 0px 1px 3px 0px hsl(0 0% 0% / 0.1), 0px 1px 2px -1px hsl(0 0% 0% / 0.1);
}

@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);

  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);

  --shadow-2xs: var(--shadow-2xs);
  --shadow-xs: var(--shadow-xs);
  --shadow-sm: var(--shadow-sm);
  --shadow: var(--shadow);
  --shadow-md: var(--shadow-md);
  --shadow-lg: var(--shadow-lg);
  --shadow-xl: var(--shadow-xl);
  --shadow-2xl: var(--shadow-2xl);
}

@layer base {
  * {
    @apply border-border outline-ring/50;
  }
  body {
    @apply bg-background text-foreground;
    letter-spacing: var(--tracking-normal);
  }
}`,
  },

  dependencies: {},
  devDependencies: {
    tailwindcss: "^4",
    "@tailwindcss/vite": "^4",
  },
  scripts: {},
};
