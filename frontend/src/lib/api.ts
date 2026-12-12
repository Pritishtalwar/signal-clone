import type {
  User,
  Conversation,
  Message,
  AuthResponse,
} from "../types";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export const WS_URL =
  process.env.NEXT_PUBLIC_WS_URL ||
  API_URL.replace(/^http/, "ws") + "/ws";

const TOKEN_KEY = "signal_access_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();

  const headers = new Headers(options.headers);

  headers.set("Content-Type", "application/json");

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    cache: "no-store",
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));

    if (response.status === 401) {
      clearToken();

      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("signal:unauthorized"));
      }
    }

    throw new Error(
      typeof error.detail === "string"
        ? error.detail
        : `Request failed (${response.status})`
    );
  }

  return response.json() as Promise<T>;
}

export const api = {
  requestOTP: (identity: string) =>
    request<{ message: string; mock_otp: string }>(
      "/auth/request-otp",
      {
        method: "POST",
        body: JSON.stringify({ identity }),
      }
    ),

  verifyOTP: (
    identity: string,
    otp: string,
    display_name?: string,
    avatar?: string
  ) =>
    request<AuthResponse>("/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify({
        identity,
        otp,
        display_name,
        avatar,
      }),
    }),

  me: () => request<User>("/auth/me"),

  updateProfile: (data: Partial<User>) =>
    request<User>("/auth/me", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  logout: () =>
    request<{ message: string }>("/auth/logout", {
      method: "POST",
    }),

  contacts: () => request<User[]>("/contacts"),

  searchUsers: (query: string) =>
    request<User[]>(
      `/contacts/search?q=${encodeURIComponent(query)}`
    ),

  addContact: (id: number) =>
    request<User>(`/contacts/${id}`, {
      method: "POST",
    }),

  removeContact: (id: number) =>
    request(`/contacts/${id}`, {
      method: "DELETE",
    }),

  conversations: () =>
    request<Conversation[]>("/conversations"),

  conversation: (id: number) =>
    request<Conversation>(`/conversations/${id}`),

  createDirect: (user_id: number) =>
    request<Conversation>("/conversations/direct", {
      method: "POST",
      body: JSON.stringify({ user_id }),
    }),

  createGroup: (name: string, member_ids: number[]) =>
    request<Conversation>("/conversations/group", {
      method: "POST",
      body: JSON.stringify({ name, member_ids }),
    }),

  messages: (id: number, before?: number) =>
    request<Message[]>(
      `/conversations/${id}/messages` +
      (before ? `?before=${before}` : "")
    ),

  addMember: (conversationId: number, user_id: number) =>
    request<Conversation>(
      `/conversations/${conversationId}/members`,
      {
        method: "POST",
        body: JSON.stringify({ user_id }),
      }
    ),

  removeMember: (conversationId: number, userId: number) =>
    request<Conversation>(
      `/conversations/${conversationId}/members/${userId}`,
      {
        method: "DELETE",
      }
    ),
};
