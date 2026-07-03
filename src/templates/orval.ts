import type { Template } from "./types";

export const orval: Template = {
  files: {
    "openapi.yaml": `openapi: 3.1.0
info:
  title: My API
  version: 1.0.0
  description: API spec \u2014 edit this and run \`bun run generate:api\`.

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
    build: "bun run generate:api && tsc -b && vite build",
  },
};
