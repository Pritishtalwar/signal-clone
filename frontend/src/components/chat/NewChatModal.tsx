"use client";

import { useEffect, useState } from "react";
import { X, Search, Users, Check, ArrowLeft } from "lucide-react";
import { api } from "../../lib/api";
import type { User, Conversation } from "../../types";
import Avatar from "../ui/Avatar";

export default function NewChatModal({
  onClose, onCreated
}: {
  onClose: () => void;
  onCreated: (chat: Conversation) => void;
}) {
  const [contacts, setContacts] = useState<User[]>([]);
  const [results, setResults] = useState<User[]>([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState(false);
  const [name, setName] = useState("");
  const [members, setMembers] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.contacts().then(setContacts).catch(e => setError(e.message));
  }, []);

  useEffect(() => {
    if (!query.trim()) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      api.searchUsers(query).then(users => {
        if (!cancelled) setResults(users);
      }).catch(e => {
        if (!cancelled) setError(e.message);
      });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  async function select(person: User) {
    if (group) {
      setMembers(old => old.includes(person.id)
        ? old.filter(id => id !== person.id)
        : [...old, person.id]);
      return;
    }

    setBusy(true);

    try {
      await api.addContact(person.id);
      onCreated(await api.createDirect(person.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to start chat");
    } finally {
      setBusy(false);
    }
  }

  async function createGroup() {
    setBusy(true);

    try {
      onCreated(await api.createGroup(name.trim(), members));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create group");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <section className="modal" role="dialog" aria-modal="true" aria-label="New conversation" onClick={e => e.stopPropagation()}>
        <header className="modal-header">
          {group && <button className="icon-btn" onClick={() => setGroup(false)} title="Back"><ArrowLeft size={21} /></button>}
          <h2>{group ? "New group" : "New message"}</h2>
          <button className="icon-btn" onClick={onClose} title="Close"><X size={22} /></button>
        </header>

        <div className="modal-body">
          {!group ? (
            <button className="action-row" onClick={() => setGroup(true)}>
              <span className="action-circle"><Users size={24} /></span>
              <strong>New group</strong>
            </button>
          ) : (
            <input className="field" placeholder="Group name" maxLength={100} value={name} onChange={e => setName(e.target.value)} />
          )}

          <div className="search-box modal-search">
            <Search size={19} />
            <input autoFocus placeholder="Search name, username or phone number"
              value={query} onChange={e => setQuery(e.target.value)} />
          </div>

          <p className="section-label">
            {group ? `${members.length} selected` : query ? "Search results" : "Contacts"}
          </p>

          <div className="people-list">
            {(query.trim() ? results : contacts).map(person => (
              <button className="person-row" key={person.id} disabled={busy}
                onClick={() => select(person)}>
                <Avatar name={person.display_name} avatar={person.avatar} />
                <span>
                  <strong>{person.display_name}</strong>
                  <small>{person.username ? `@${person.username}` : person.phone}</small>
                </span>
                {group && <span className={`select-check ${members.includes(person.id) ? "checked" : ""}`}>
                  {members.includes(person.id) && <Check size={16} />}
                </span>}
              </button>
            ))}
          </div>

          {!query.trim() && contacts.length === 0 && <p className="helper">Search for a registered user to add a contact.</p>}

          {error && <p className="form-error">{error}</p>}

          {group && <button className="primary-btn" disabled={busy || !name.trim() || !members.length} onClick={createGroup}>
            {busy ? "Creating…" : "Create group"}
          </button>}
        </div>
      </section>
    </div>
  );
}
