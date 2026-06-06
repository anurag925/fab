import type { Template } from "./types";

export const ky: Template = {
  files: {
    "src/lib/api.ts": `import ky from "ky";

export const api = ky.create({
  prefixUrl: import.meta.env.VITE_API_URL,
  hooks: {
    beforeError: [
      (error) => {
        const { response } = error;
        if (response?.body) {
          error.name = "APIError";
          error.message = \`\${response.status} - \${response.statusText}\`;
        }
        return error;
      },
    ],
  },
});`,
  },

  dependencies: {
    ky: "^1",
  },
  devDependencies: {},
  scripts: {},
};
