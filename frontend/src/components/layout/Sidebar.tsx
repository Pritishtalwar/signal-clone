"use client";

import { useState } from "react";
import {
  MessageSquare, SquarePen, Search, Settings,
  Phone, CircleDashed, Users, X
} from "lucide-react";

import type { User, Conversation } from "../../types";
import Avatar from "../ui/Avatar";

interface Props {
  user: User;
  conversations: Conversation[];
  selectedId: number | null;
  online: Set<number>;
  onSelect: (id: number) => void;
  onNewChat: () => void;
  onSettings: () => void;
  onPlaceholder: (message: string) => void;
}

function chatTime(value: string) {
  const date = new Date(value);
  const now = new Date();

  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], {
      hour: "numeric", minute: "2-digit"
    });
  }

  return date.toLocaleDateString([], {
    month: "short", day: "numeric"
  });
}

export default function Sidebar({
  user, conversations, selectedId, online,
  onSelect, onNewChat, onSettings, onPlaceholder
}: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const chats = conversations.filter(chat => {
    const text = (
      chat.name + " " + (chat.last_message?.content || "")
    ).toLowerCase();

    return text.includes(search.toLowerCase()) &&
      (filter !== "unread" || chat.unread_count > 0) &&
      (filter !== "groups" || chat.type === "group");
  });

  return (
    <aside className="sidebar-shell">
      <nav className="navigation-rail">
        <button
          className="rail-profile"
          onClick={onSettings}
          title="Your profile"
        >
          <Avatar name={user.display_name} avatar={user.avatar} size={37} />
        </button>

        <button className="rail-btn selected" title="Chats" onClick={() => setFilter("all")}>
          <MessageSquare size={23} />
        </button>

        <button className="rail-btn" title="Calls"
          onClick={() => onPlaceholder("Voice and video calls — coming soon")}>
          <Phone size={22} />
        </button>

        <button className="rail-btn" title="Stories"
          onClick={() => onPlaceholder("Stories — coming soon")}>
          <CircleDashed size={24} />
        </button>

        <div className="rail-spacer" />

        <button className="rail-btn" title="Settings" onClick={onSettings}>
          <Settings size={23} />
        </button>
      </nav>

      <section className="conversation-sidebar">
        <div className="sidebar-heading">
          <h1>Chats</h1>
          <button className="icon-btn" title="New message" onClick={onNewChat}>
            <SquarePen size={23} />
          </button>
        </div>

        <div className="search-box">
          <Search size={18} />
          <input
            placeholder="Search chats"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && <button className="icon-btn" onClick={() => setSearch("")} aria-label="Clear search"><X size={15} /></button>}
        </div>

        <div className="filters">
          {[
            ["all", "All"],
            ["unread", "Unread"],
            ["groups", "Groups"]
          ].map(([value, label]) => (
            <button
              key={value}
              className={filter === value ? "active" : ""}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="conversation-list">
          {chats.map(chat => (
            <button
              className={`conversation-row ${selectedId === chat.id ? "active" : ""}`}
              key={chat.id}
              onClick={() => onSelect(chat.id)}
            >
              <Avatar
                name={chat.name}
                avatar={chat.avatar}
                size={50}
                group={chat.type === "group"}
                online={Boolean(chat.other_user && online.has(chat.other_user.id))}
              />

              <div className="conversation-text">
                <div className="conversation-topline">
                  <strong>{chat.name}</strong>
                  <time>{chatTime(chat.updated_at)}</time>
                </div>

                <div className="conversation-bottomline">
                  <span className={chat.unread_count ? "unread-text" : ""}>
                    {chat.last_message
                      ? `${chat.last_message.sender_id === user.id
                        ? "You: "
                        : chat.type === "group"
                        ? chat.last_message.sender_name + ": "
                        : ""}${chat.last_message.content}`
                      : "Start a conversation"}
                  </span>

                  {chat.unread_count > 0 && (
                    <b className="unread-badge">{chat.unread_count}</b>
                  )}
                </div>
              </div>
            </button>
          ))}

          {chats.length === 0 && (
            <div className="empty-list">
              <Users size={34} strokeWidth={1.4} />
              <p>No conversations found</p>
              <button className="text-btn" onClick={onNewChat}>Start a conversation</button>
            </div>
          )}
        </div>
      </section>
    </aside>
  );
}
