"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, MessageCircle, X } from "lucide-react";

import { api, getToken, saveToken, clearToken } from "../lib/api";
import { useSocket } from "../hooks/useSocket";

import type {
  AuthResponse, Conversation, Message, SocketEvent, User
} from "../types";

import Onboarding from "../components/auth/Onboarding";
import Sidebar from "../components/layout/Sidebar";
import ChatWindow from "../components/chat/ChatWindow";
import NewChatModal from "../components/chat/NewChatModal";
import GroupInfo from "../components/chat/GroupInfo";
import Settings from "../components/settings/Settings";

function mergeMessages(old: Message[], incoming: Message[]) {
  const result = [...old];

  for (const message of incoming) {
    const index = result.findIndex(m =>
      m.id === message.id ||
      Boolean(message.client_id && m.client_id === message.client_id)
    );

    if (index >= 0) result[index] = message;
    else result.push(message);
  }

  return result.sort((a, b) =>
    new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    || a.id - b.id
  );
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [online, setOnline] = useState<Set<number>>(new Set());

  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [modal, setModal] = useState<"new" | "settings" | "details" | null>(null);

  const [dark, setDark] = useState(false);
  const [mobileChat, setMobileChat] = useState(false);
  const [toast, setToast] = useState("");

  const selectedRef = useRef<number | null>(null);
  const tokenRef = useRef<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const selected = conversations.find(c => c.id === selectedId) || null;

  const notify = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3500);
  }, []);

  const selectChat = useCallback((id: number | null) => {
    selectedRef.current = id;
    setSelectedId(id);
    setMessages([]);
    setMobileChat(id !== null);
  }, []);

  const resetSession = useCallback(() => {
    clearToken();
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    setConversations([]);
    setOnline(new Set());
    setTypingUsers({});
    setModal(null);
    Object.values(typingTimers.current).forEach(clearTimeout);
    Object.values(pendingTimers.current).forEach(clearTimeout);
    selectChat(null);
  }, [selectChat]);

  const refreshChats = useCallback(async () => {
    const currentToken = tokenRef.current;
    if (!currentToken) return;

    try {
      const chats = await api.conversations();

      if (tokenRef.current !== currentToken) return;

      setConversations(chats);

      if (selectedRef.current !== null &&
          !chats.some(c => c.id === selectedRef.current)) {
        selectChat(null);
      }
    } catch (e) {
      if (tokenRef.current === currentToken) {
        notify(e instanceof Error ? e.message : "Unable to load conversations");
      }
    }
  }, [notify, selectChat]);

  useEffect(() => {
    setDark(localStorage.getItem("signal_theme") === "dark");

    const stored = getToken();

    if (!stored) {
      setLoading(false);
      return;
    }

    api.me().then(profile => {
      tokenRef.current = stored;
      setToken(stored);
      setUser(profile);
    }).catch(e => {
      notify(e.message);
      resetSession();
    }).finally(() => setLoading(false));
  }, [notify, resetSession]);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("signal_theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    function unauthorized() {
      resetSession();
      notify("Your session ended. Please sign in again.");
    }

    window.addEventListener("signal:unauthorized", unauthorized);
    return () => window.removeEventListener("signal:unauthorized", unauthorized);
  }, [resetSession, notify]);

  const sendRef = useRef<(event: Record<string, unknown>) => boolean>(() => false);

  function acknowledge(message: Message) {
    if (message.sender_id === user?.id) return;

    const isReading =
      selectedRef.current === message.conversation_id &&
      document.visibilityState === "visible" &&
      document.hasFocus();

    sendRef.current({
      type: "receipt",
      conversation_id: message.conversation_id,
      message_id: message.id,
      status: isReading ? "read" : "delivered"
    });
  }

  function handleEvent(event: SocketEvent) {
    if (event.type === "ready") {
      setOnline(new Set(event.online_users));
      void refreshChats();
    }

    if (event.type === "presence") {
      setOnline(old => {
        const next = new Set(old);
        if (event.online) next.add(event.user_id);
        else next.delete(event.user_id);
        return next;
      });

      if (!event.online) void refreshChats();
    }

    if (event.type === "message.new" || event.type === "message.updated") {
      const message = event.message;

      if (message.client_id && pendingTimers.current[message.client_id]) {
        clearTimeout(pendingTimers.current[message.client_id]);
        delete pendingTimers.current[message.client_id];
      }

      if (message.conversation_id === selectedRef.current) {
        setMessages(old => mergeMessages(old, [message]));
      }

      if (event.type === "message.new" && message.sender_id !== user?.id) {
        acknowledge(message);

        if (message.conversation_id !== selectedRef.current ||
            document.visibilityState !== "visible") {
          notify(`${message.sender_name}: ${message.content.slice(0, 70)}`);
        }
      }

      void refreshChats();
    }

    if (event.type === "typing") {
      const key = `${event.conversation_id}:${event.user_id}`;

      clearTimeout(typingTimers.current[key]);

      setTypingUsers(old => {
        const next = { ...old };
        if (event.active) next[key] = event.display_name;
        else delete next[key];
        return next;
      });

      if (event.active) {
        typingTimers.current[key] = setTimeout(() => {
          setTypingUsers(old => {
            const next = { ...old };
            delete next[key];
            return next;
          });
        }, 2500);
      }
    }

    if (event.type === "error") {
      notify(event.message);

      if (event.client_id) {
        setMessages(old => old.map(m =>
          m.client_id === event.client_id
            ? { ...m, status: "failed" }
            : m
        ));
      }
    }
  }

  const { connected, send } = useSocket(token, handleEvent);

  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  useEffect(() => {
    if (!token) return;

    void refreshChats();

    const interval = setInterval(refreshChats, 10000);
    return () => clearInterval(interval);
  }, [token, refreshChats]);

  useEffect(() => {
    if (selectedId === null || !token) return;

    let cancelled = false;

    api.messages(selectedId).then(history => {
      if (!cancelled) setMessages(old => mergeMessages(old, history));
    }).catch(e => {
      if (!cancelled) notify(e.message);
    });

    return () => { cancelled = true; };
  }, [selectedId, token, connected, notify]);

  useEffect(() => {
    if (!connected || !user || selectedId === null) return;

    function markRead() {
      if (document.visibilityState !== "visible" ||
          !document.hasFocus()) return;

      const ids = messages.filter(m =>
        m.id > 0 &&
        m.sender_id !== user?.id &&
        m.receipts.some(r =>
          r.user_id === user?.id && !r.read_at
        )
      ).map(m => m.id);

      if (ids.length) {
        send({
          type: "receipt",
          conversation_id: selectedId,
          message_ids: ids.slice(-100),
          status: "read"
        });
      }
    }

    markRead();

    document.addEventListener("visibilitychange", markRead);
    window.addEventListener("focus", markRead);

    return () => {
      document.removeEventListener("visibilitychange", markRead);
      window.removeEventListener("focus", markRead);
    };
  }, [messages, user, connected, selectedId, send]);

  function login(data: AuthResponse) {
    saveToken(data.access_token);
    tokenRef.current = data.access_token;
    setToken(data.access_token);
    setUser(data.user);
  }

  async function logout() {
    try {
      await api.logout();
      resetSession();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Logout failed. Try again.");
    }
  }

  function queueMessage(message: Message) {
    const ok = send({
      type: "message.send",
      conversation_id: message.conversation_id,
      content: message.content,
      client_id: message.client_id,
      reply_to_id: message.reply_to_id
    });

    if (!ok) {
      notify("Not connected. Please try again.");
      return false;
    }

    setMessages(old => mergeMessages(old, [
      { ...message, status: "sending" }
    ]));

    if (message.client_id) {
      clearTimeout(pendingTimers.current[message.client_id]);

      pendingTimers.current[message.client_id] = setTimeout(() => {
        setMessages(old => old.map(m =>
          m.client_id === message.client_id && m.status === "sending"
            ? { ...m, status: "failed" }
            : m
        ));
      }, 10000);
    }

    return true;
  }

  function sendMessage(text: string, reply: Message | null) {
    if (!user || selectedId === null || !text.trim()) return false;

    return queueMessage({
      id: -Date.now(),
      conversation_id: selectedId,
      sender_id: user.id,
      sender_name: user.display_name,
      sender_avatar: user.avatar,
      content: text.trim(),
      message_type: "text",
      client_id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      attachment_url: null,
      reply_to_id: reply?.id || null,
      reply: reply ? {
        id: reply.id, content: reply.content, sender_id: reply.sender_id
      } : null,
      status: "sending",
      receipts: [],
      reactions: []
    });
  }

  async function loadOlder() {
    if (selectedId === null) return;

    const cid = selectedId;
    const first = messages.find(m => m.id > 0);

    if (!first) return;

    try {
      const older = await api.messages(cid, first.id);

      if (selectedRef.current !== cid) return;

      setMessages(old => mergeMessages(old, older));

      if (!older.length) notify("You have reached the beginning of this chat");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Unable to load messages");
    }
  }

  function upsertConversation(chat: Conversation) {
    setConversations(old =>
      [chat, ...old.filter(c => c.id !== chat.id)]
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    );
  }

  if (loading) return (
    <div className="boot-screen">
      <MessageCircle size={64} />
      <LoaderCircle className="spin" size={25} />
    </div>
  );

  if (!user) return <Onboarding onLogin={login} />;

  return (
    <main className={`messenger ${mobileChat ? "mobile-chat-open" : ""}`}>
      <Sidebar
        user={user}
        conversations={conversations}
        selectedId={selectedId}
        online={online}
        onSelect={selectChat}
        onNewChat={() => setModal("new")}
        onSettings={() => setModal("settings")}
        onPlaceholder={notify}
      />

      <ChatWindow
        key={selectedId || "empty"}
        conversation={selected}
        messages={messages}
        user={user}
        online={online}
        connected={connected}
        typing={Object.entries(typingUsers)
          .filter(([key]) => key.startsWith(`${selectedId}:`))
          .map(([, name]) => name)}
        onSend={sendMessage}
        onTyping={active => {
          if (selectedId !== null) send({
            type: "typing",
            conversation_id: selectedId,
            active
          });
        }}
        onReaction={(id, emoji) => {
          if (!send({
            type: "reaction",
            conversation_id: selectedId,
            message_id: id,
            emoji
          })) notify("Not connected");
        }}
        onRetry={queueMessage}
        onDetails={() => setModal("details")}
        onBack={() => selectChat(null)}
        onOlder={loadOlder}
        onPlaceholder={notify}
      />

      {modal === "new" && (
        <NewChatModal
          onClose={() => setModal(null)}
          onCreated={chat => {
            upsertConversation(chat);
            selectChat(chat.id);
            setModal(null);
            void refreshChats();
          }}
        />
      )}

      {modal === "details" && selected && (
        <GroupInfo
          conversation={selected}
          user={user}
          onClose={() => setModal(null)}
          onUpdate={upsertConversation}
          onToast={notify}
        />
      )}

      {modal === "settings" && (
        <Settings
          user={user}
          dark={dark}
          onTheme={setDark}
          onClose={() => setModal(null)}
          onLogout={logout}
          onUpdate={setUser}
          onToast={notify}
        />
      )}

      {toast && <div className="toast" role="status">
        <span>{toast}</span>
        <button className="icon-btn" title="Dismiss" onClick={() => setToast("")}><X size={17} /></button>
      </div>}
    </main>
  );
}
