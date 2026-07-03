import type { Template } from "./types";

export const mockApi: Template = {
  files: {
    "src/lib/mock-api.ts": `const DELAY = Number(import.meta.env.VITE_MOCK_DELAY ?? 300);

function delay(ms: number = DELAY): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface User {
  id: string;
  email: string;
  role: "admin" | "user";
  created: string;
}

export interface CreateUserInput {
  email: string;
  role?: "admin" | "user";
}

const users: User[] = [
  {
    id: "1",
    email: "admin@example.com",
    role: "admin",
    created: "2025-01-01T00:00:00.000Z",
  },
  {
    id: "2",
    email: "user@example.com",
    role: "user",
    created: "2025-03-15T00:00:00.000Z",
  },
  {
    id: "3",
    email: "jane@example.com",
    role: "user",
    created: "2025-06-20T00:00:00.000Z",
  },
];

export async function listUsers(): Promise<User[]> {
  await delay();
  return [...users];
}

export async function getUser(id: string): Promise<User> {
  await delay();
  const user = users.find((u) => u.id === id);
  if (!user) throw new Error("User not found");
  return { ...user };
}

export async function createUser(input: CreateUserInput): Promise<User> {
  await delay();
  if (!input.email.includes("@")) throw new Error("Invalid email");
  const user: User = {
    id: crypto.randomUUID(),
    email: input.email,
    role: input.role ?? "user",
    created: new Date().toISOString(),
  };
  users.push(user);
  return user;
}

export async function updateUser(
  id: string,
  input: Partial<CreateUserInput>,
): Promise<User> {
  await delay();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) throw new Error("User not found");
  users[idx] = { ...users[idx]!, ...input };
  return { ...users[idx]! };
}

export async function deleteUser(id: string): Promise<void> {
  await delay();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) throw new Error("User not found");
  users.splice(idx, 1);
}

export async function mockSession(): Promise<User | null> {
  await delay(200);
  return users[0] ?? null;
}

export async function mockLogin(_email: string, _password: string): Promise<{ token: string }> {
  await delay(500);
  return { token: "mock-jwt-token" };
}

export async function mockRegister(_email: string, _password: string): Promise<{ token: string }> {
  await delay(600);
  return { token: "mock-jwt-token" };
}
`,

    "src/api/hooks/use-mock.ts": `import {
  type CreateUserInput,
  type User,
  createUser,
  deleteUser,
  getUser,
  listUsers,
  mockLogin,
  mockRegister,
  mockSession,
  updateUser,
} from "@/lib/mock-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export function useMockUsers() {
  return useQuery({
    queryKey: ["mock", "users"],
    queryFn: listUsers,
    placeholderData: (prev) => prev,
  });
}

export function useMockUser(id: string) {
  return useQuery({
    queryKey: ["mock", "users", id],
    queryFn: () => getUser(id),
    enabled: !!id,
  });
}

export function useMockCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserInput) => createUser(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mock", "users"] }),
  });
}

export function useMockUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<CreateUserInput> }) =>
      updateUser(id, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mock", "users"] }),
  });
}

export function useMockDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mock", "users"] }),
  });
}

export function useMockSession() {
  return useQuery({
    queryKey: ["mock", "session"],
    queryFn: mockSession,
    staleTime: 1000 * 30,
  });
}

export function useMockLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      mockLogin(email, password),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mock", "session"] }),
  });
}

export function useMockRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) =>
      mockRegister(email, password),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mock", "session"] }),
  });
}
`,
  },

  dependencies: {},

  devDependencies: {},

  scripts: {},
};
