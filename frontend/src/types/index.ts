export interface User {
  id: number;
  username: string | null;
  phone: string | null;
  display_name: string;
  avatar: string | null;
  bio: string | null;
  last_seen: string | null;
  role?: "admin" | "member";
}

export interface Receipt {
  user_id: number;
  delivered_at: string | null;
  read_at: string | null;
}

export interface Reaction {
  user_id: number;
  emoji: string;
}

export interface Message {
  id: number;
  conversation_id: number;
  sender_id: number;
  sender_name: string;
  sender_avatar: string | null;
  content: string;
  message_type: string;
  client_id: string | null;
  created_at: string;
  attachment_url: string | null;
  reply_to_id: number | null;
  reply: {
    id: number;
    content: string;
    sender_id: number;
  } | null;
  status: "sending" | "sent" | "delivered" | "read" | "failed";
  receipts: Receipt[];
  reactions: Reaction[];
}

export interface Conversation {
  id: number;
  type: "direct" | "group";
  name: string;
  avatar: string | null;
  members: User[];
  other_user: User | null;
  my_role: "admin" | "member";
  unread_count: number;
  updated_at: string;
  last_message: Message | null;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  is_new_user: boolean;
  user: User;
}

export type SocketEvent =
  | { type: "ready"; user_id: number; online_users: number[] }
  | { type: "message.new" | "message.updated"; message: Message }
  | { type: "presence"; user_id: number; online: boolean; last_seen?: string }
  | { type: "typing"; conversation_id: number; user_id: number; display_name: string; active: boolean }
  | { type: "error"; message: string; client_id?: string }
  | { type: "pong" };
