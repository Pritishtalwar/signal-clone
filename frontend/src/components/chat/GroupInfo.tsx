"use client";

import { useState } from "react";
import { X, UserPlus, UserMinus, ShieldCheck, Search } from "lucide-react";
import { api } from "../../lib/api";
import type { Conversation, User } from "../../types";
import Avatar from "../ui/Avatar";

export default function GroupInfo({
  conversation, user, onClose, onUpdate, onToast
}: {
  conversation: Conversation;
  user: User;
  onClose: () => void;
  onUpdate: (chat: Conversation) => void;
  onToast: (message: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<User[]>([]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  const group = conversation.type === "group";
  const admin = group && conversation.my_role === "admin";

  async function search() {
    try {
      const users = await api.searchUsers(query);
      setResults(users.filter(u => !conversation.members.some(m => m.id === u.id)));
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Search failed");
    }
  }

  async function changeMember(id: number, remove: boolean) {
    if (remove && !window.confirm("Remove this member from the group?")) return;

    setBusy(true);

    try {
      const result = remove
        ? await api.removeMember(conversation.id, id)
        : await api.addMember(conversation.id, id);

      onUpdate(result);
      setResults(old => old.filter(u => u.id !== id));
      onToast(remove ? "Member removed" : "Member added");
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Operation failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <section className="modal" role="dialog" aria-modal="true" aria-label="Conversation details" onClick={e => e.stopPropagation()}>
        <header className="modal-header">
          <h2>{group ? "Group details" : "Contact details"}</h2>
          <button className="icon-btn" onClick={onClose} title="Close"><X /></button>
        </header>

        <div className="modal-body">
          <div className="details-profile">
            <Avatar name={conversation.name} avatar={conversation.avatar} size={85} group={group} />
            <h2>{conversation.name}</h2>
            <p>{group ? `${conversation.members.length} members` : conversation.other_user?.bio || "Signal contact"}</p>
          </div>

          <div className="info-strip"><ShieldCheck size={18} /> Encryption simulated</div>

          {group ? (
            <>
              <div className="section-label">{conversation.members.length} members</div>

              {admin && <button className="action-row" onClick={() => setAdding(!adding)}>
                <span className="action-circle"><UserPlus size={22} /></span>
                Add members
              </button>}

              {adding && (
                <>
                  <form className="search-box" onSubmit={e => { e.preventDefault(); search(); }}>
                    <Search size={18} />
                    <input placeholder="Search registered users" value={query} onChange={e => setQuery(e.target.value)} />
                    <button className="text-btn">Search</button>
                  </form>

                  {results.map(person => (
                    <button className="person-row" disabled={busy} key={person.id} onClick={() => changeMember(person.id, false)}>
                      <Avatar name={person.display_name} avatar={person.avatar} />
                      <span>{person.display_name}</span><UserPlus size={20} />
                    </button>
                  ))}
                </>
              )}

              {conversation.members.map(member => (
                <div key={member.id} className="person-row">
                  <Avatar name={member.display_name} avatar={member.avatar} />
                  <span>
                    <strong>{member.display_name}{member.id === user.id ? " (You)" : ""}</strong>
                    <small>{member.role === "admin" ? "Admin" : "Member"}</small>
                  </span>

                  {admin && member.id !== user.id && (
                    <button className="icon-btn danger-text" disabled={busy} title="Remove member" onClick={() => changeMember(member.id, true)}><UserMinus size={19} /></button>
                  )}
                </div>
              ))}
            </>
          ) : (
            <div className="contact-details">
              <p>{conversation.other_user?.username && `@${conversation.other_user.username}`}</p>
              <p>{conversation.other_user?.phone}</p>
              <button className="secondary-btn" onClick={async () => {
                if (!conversation.other_user) return;
                try {
                  await api.addContact(conversation.other_user.id);
                  onToast("Contact saved");
                } catch (e) {
                  onToast(e instanceof Error ? e.message : "Unable to save contact");
                }
              }}>Save contact</button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
