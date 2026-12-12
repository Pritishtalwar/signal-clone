"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Phone, Video, MoreVertical,
  Smile, Plus, SendHorizontal, Reply, X,
  Check, CheckCheck, Clock, AlertCircle,
  MessageCircle, ShieldCheck, ChevronUp
} from "lucide-react";

import type { Conversation, Message, User } from "../../types";
import Avatar from "../ui/Avatar";
import AttachmentView from "./AttachmentView";
import { uploadAttachment } from "../../lib/attachments";

interface Props {
  conversation: Conversation | null;
  messages: Message[];
  user: User;
  online: Set<number>;
  typing: string[];
  connected: boolean;
  onSend: (text: string, reply: Message | null) => boolean;
  onTyping: (active: boolean) => void;
  onReaction: (id: number, emoji: string) => void;
  onRetry: (message: Message) => void;
  onDetails: () => void;
  onBack: () => void;
  onOlder: () => Promise<void>;
  onPlaceholder: (message: string) => void;
}

const emojis = ["❤️", "👍", "😂", "😮", "😢", "🔥", "😊", "🎉"];

function time(value: string) {
  return new Date(value).toLocaleTimeString([], {
    hour: "numeric", minute: "2-digit"
  });
}

function dateLabel(value: string) {
  const date = new Date(value);
  if (date.toDateString() === new Date().toDateString()) return "Today";

  return date.toLocaleDateString([], {
    day: "numeric", month: "long", year: "numeric"
  });
}

function Status({ status }: { status: Message["status"] }) {
  if (status === "sending") return <Clock size={13} />;
  if (status === "failed") return <AlertCircle size={14} />;
  if (status === "sent") return <Check size={15} />;
  return <CheckCheck size={16} className={status === "read" ? "read-check" : ""} />;
}

export default function ChatWindow({
  conversation, messages, user, online, typing, connected,
  onSend, onTyping, onReaction, onRetry, onDetails,
  onBack, onOlder, onPlaceholder
}: Props) {
  const [draft, setDraft] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [reply, setReply] = useState<Message | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [reactionFor, setReactionFor] = useState<number | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipScroll = useRef(false);

  useEffect(() => {
    if (skipScroll.current) return;

    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, conversation?.id, typing.length]);

  useEffect(() => {
    return () => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, []);

  async function handleAttachment(file?: File) {
    if (!file || !conversation) return;

    setUploading(true);

    try {
      await uploadAttachment(conversation.id, file);
      onPlaceholder("Attachment sent");
    } catch (error) {
      onPlaceholder(
        error instanceof Error ? error.message : "Upload failed"
      );
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function submit() {
    if (!draft.trim()) return;

    if (!onSend(draft, reply)) return;

    setDraft("");
    setReply(null);
    setEmojiOpen(false);
    onTyping(false);

    if (typingTimer.current) clearTimeout(typingTimer.current);
    inputRef.current?.focus();
  }

  function updateDraft(value: string) {
    setDraft(value);
    onTyping(Boolean(value.trim()));

    if (typingTimer.current) clearTimeout(typingTimer.current);

    typingTimer.current = setTimeout(() => {
      onTyping(false);
    }, 1500);
  }

  async function older() {
    const el = scrollRef.current;
    const previousHeight = el?.scrollHeight || 0;

    skipScroll.current = true;
    setLoadingOlder(true);

    try {
      await onOlder();
    } finally {
      setLoadingOlder(false);

      requestAnimationFrame(() => {
        if (el) el.scrollTop += el.scrollHeight - previousHeight;
        skipScroll.current = false;
      });
    }
  }

  if (!conversation) {
    return (
      <section className="chat-window empty-chat">
        <div className="empty-signal"><MessageCircle size={76} strokeWidth={1.5} /></div>
        <h2>Signal</h2>
        <p>Select a conversation to start messaging.</p>
        <div className="privacy-note"><ShieldCheck size={15} /> Educational messaging demo</div>
      </section>
    );
  }

  const isOnline = Boolean(
    conversation.other_user && online.has(conversation.other_user.id)
  );

  const subtitle = conversation.type === "group"
    ? `${conversation.members.length} members`
    : isOnline ? "Online"
    : conversation.other_user?.last_seen
      ? `Last seen ${new Date(conversation.other_user.last_seen).toLocaleString([], {
          month: "short", day: "numeric", hour: "numeric", minute: "2-digit"
        })}`
      : "Offline";

  return (
    <section className="chat-window">
      <header className="chat-header">
        <button className="icon-btn mobile-back" title="Back" onClick={onBack}><ArrowLeft /></button>

        <button className="chat-person" onClick={onDetails}>
          <Avatar name={conversation.name} avatar={conversation.avatar}
            size={42} group={conversation.type === "group"} online={isOnline} />
          <span>
            <strong>{conversation.name}</strong>
            <small>{subtitle}</small>
          </span>
        </button>

        <div className="header-actions">
          <button className="icon-btn" title="Video call" onClick={() => onPlaceholder("Video calls — coming soon")}><Video size={22} /></button>
          <button className="icon-btn" title="Voice call" onClick={() => onPlaceholder("Voice calls — coming soon")}><Phone size={21} /></button>
          <button className="icon-btn" title="Conversation details" onClick={onDetails}><MoreVertical size={23} /></button>
        </div>
      </header>

      {!connected && <div className="connection-banner">Connecting to messaging server…</div>}

      <div className="message-area" ref={scrollRef}>
        {messages.length >= 100 && (
          <button className="load-older" disabled={loadingOlder} onClick={older}>
            <ChevronUp size={16} /> {loadingOlder ? "Loading…" : "Load older messages"}
          </button>
        )}

        <div className="conversation-intro">
          <Avatar name={conversation.name} avatar={conversation.avatar} size={70} group={conversation.type === "group"} />
          <h3>{conversation.name}</h3>
          <p><ShieldCheck size={14} /> Encryption simulated for this demo</p>
        </div>

        {messages.map((message, index) => {
          const own = message.sender_id === user.id;
          const previous = messages[index - 1];
          const newDay = !previous ||
            dateLabel(previous.created_at) !== dateLabel(message.created_at);
          const showSender = !own && conversation.type === "group" &&
            (!previous || previous.sender_id !== message.sender_id || newDay);

          return (
            <div key={message.client_id || message.id}>
              {newDay && <div className="date-divider"><span>{dateLabel(message.created_at)}</span></div>}

              <div className={`message-row ${own ? "own" : "incoming"}`}>
                {!own && conversation.type === "group" && (
                  <div className="message-avatar">
                    {showSender && <Avatar name={message.sender_name} avatar={message.sender_avatar} size={30} />}
                  </div>
                )}

                <div className="bubble-stack">
                  {showSender && <div className="sender-name">{message.sender_name}</div>}

                  <div className={`message-bubble ${message.status === "failed" ? "failed" : ""}`}>
                    {message.reply && (
                      <div className="quoted-message">
                        <strong>{message.reply.sender_id === user.id ? "You" : "Reply"}</strong>
                        <span>{message.reply.content}</span>
                      </div>
                    )}

                    {message.attachment_url ? (
                      <AttachmentView
                        message={message}
                        onError={onPlaceholder}
                      />
                    ) : (
                      <div className="message-content">{message.content}</div>
                    )}

                    <div className="message-meta">
                      <time>{time(message.created_at)}</time>
                      {own && <Status status={message.status} />}
                    </div>

                    {message.status === "failed" && (
                      <button className="retry-btn" onClick={() => onRetry(message)}>Retry</button>
                    )}
                  </div>

                  {message.reactions.length > 0 && (
                    <div className="message-reactions">
                      {Array.from(new Set(message.reactions.map(r => r.emoji))).map(emoji => (
                        <button
                          key={emoji}
                          onClick={() => onReaction(message.id, emoji)}
                          className={message.reactions.some(r => r.emoji === emoji && r.user_id === user.id) ? "reacted" : ""}
                        >
                          {emoji} {message.reactions.filter(r => r.emoji === emoji).length}
                        </button>
                      ))}
                    </div>
                  )}

                  {message.id > 0 && (
                    <div className="message-tools">
                      <button className="icon-btn" title="Reply" onClick={() => {
                        setReply(message);
                        inputRef.current?.focus();
                      }}><Reply size={17} /></button>

                      <button className="icon-btn" title="React" onClick={() => setReactionFor(reactionFor === message.id ? null : message.id)}><Smile size={17} /></button>

                      {reactionFor === message.id && (
                        <div className="reaction-picker">
                          {emojis.map(emoji => (
                            <button key={emoji} onClick={() => {
                              onReaction(message.id, emoji);
                              setReactionFor(null);
                            }}>{emoji}</button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {typing.length > 0 && (
          <div className="typing-row">
            <div className="typing-dots"><i /><i /><i /></div>
            <span>{typing.join(", ")} {typing.length > 1 ? "are" : "is"} typing…</span>
          </div>
        )}
      </div>

      <footer className="composer">
        {reply && (
          <div className="reply-preview">
            <Reply size={19} />
            <div><strong>Reply to {reply.sender_name}</strong><span>{reply.content}</span></div>
            <button className="icon-btn" onClick={() => setReply(null)} title="Cancel reply"><X size={20} /></button>
          </div>
        )}

        <div className="composer-row">
          <input
            ref={fileRef}
            type="file"
            hidden
            onChange={e => handleAttachment(e.target.files?.[0])}
          />

          <button
            className="icon-btn attach-btn"
            title="Send attachment"
            disabled={uploading || !connected}
            onClick={() => fileRef.current?.click()}
          >
            <Plus size={25} className={uploading ? "spin" : ""} />
          </button>

          <div className="composer-input">
            <textarea
              ref={inputRef}
              rows={1}
              placeholder="Message"
              value={draft}
              maxLength={10000}
              onChange={e => updateDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
            />

            <button className="icon-btn" title="Emoji" onClick={() => setEmojiOpen(!emojiOpen)}><Smile size={23} /></button>

            {emojiOpen && <div className="emoji-picker">
              {emojis.map(emoji => <button key={emoji} onClick={() => {
                updateDraft(draft + emoji);
                setEmojiOpen(false);
                inputRef.current?.focus();
              }}>{emoji}</button>)}
            </div>}
          </div>

          <button className="send-btn" title="Send message" disabled={!draft.trim() || !connected} onClick={submit}><SendHorizontal size={21} /></button>
        </div>
      </footer>
    </section>
  );
}
