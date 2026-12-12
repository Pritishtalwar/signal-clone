"use client";

import { useState } from "react";
import {
  X, Moon, Sun, Bell, Lock,
  MonitorSmartphone, LogOut, ChevronRight
} from "lucide-react";

import { api } from "../../lib/api";
import type { User } from "../../types";
import Avatar from "../ui/Avatar";

export default function Settings({
  user, dark, onTheme, onClose,
  onLogout, onUpdate, onToast
}: {
  user: User;
  dark: boolean;
  onTheme: (dark: boolean) => void;
  onClose: () => void;
  onLogout: () => void;
  onUpdate: (user: User) => void;
  onToast: (message: string) => void;
}) {
  const [name, setName] = useState(user.display_name);
  const [bio, setBio] = useState(user.bio || "");
  const [avatar, setAvatar] = useState(user.avatar || "blue");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);

    try {
      const updated = await api.updateProfile({
        display_name: name.trim(),
        avatar,
        bio
      });

      onUpdate(updated);
      onToast("Profile updated successfully");
    } catch (e) {
      onToast(e instanceof Error ? e.message : "Unable to save profile");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        onClick={e => e.stopPropagation()}
      >
        <header className="modal-header">
          <h2>Settings</h2>
          <button className="icon-btn" onClick={onClose} title="Close">
            <X size={22} />
          </button>
        </header>

        <div className="modal-body">
          <div className="details-profile">
            <Avatar name={name} avatar={avatar} size={78} />
            <strong>
              {user.username ? `@${user.username}` : user.phone}
            </strong>
          </div>

          <form className="profile-form" onSubmit={save}>
            <div className="color-picker">
              {["blue", "teal", "rose", "purple", "green", "orange"].map(color => (
                <button
                  type="button"
                  title={`${color} avatar`}
                  key={color}
                  className={`color-option ${avatar === color ? "chosen" : ""}`}
                  style={{ background: color }}
                  onClick={() => setAvatar(color)}
                />
              ))}
            </div>

            <label>Display name</label>
            <input
              className="field"
              required
              value={name}
              maxLength={100}
              onChange={e => setName(e.target.value)}
            />

            <label>About</label>
            <input
              className="field"
              value={bio}
              maxLength={250}
              onChange={e => setBio(e.target.value)}
            />

            <button className="primary-btn" disabled={busy}>
              {busy ? "Saving..." : "Save profile"}
            </button>
          </form>

          <div className="section-label">Preferences</div>

          <button className="settings-row" onClick={() => onTheme(!dark)}>
            {dark ? <Moon size={21} /> : <Sun size={21} />}

            <span>
              Appearance
              <small>{dark ? "Dark mode" : "Light mode"}</small>
            </span>

            <div className={`toggle ${dark ? "on" : ""}`}>
              <i />
            </div>
          </button>

          {[
            { name: "Privacy", icon: Lock },
            { name: "Notifications", icon: Bell },
            { name: "Linked devices", icon: MonitorSmartphone }
          ].map(item => (
            <button
              className="settings-row"
              key={item.name}
              onClick={() => onToast(`${item.name} - Coming soon`)}
            >
              <item.icon size={21} />
              <span>{item.name}</span>
              <ChevronRight size={18} />
            </button>
          ))}

          <button className="settings-row danger-text" onClick={onLogout}>
            <LogOut size={21} />
            <span>Log out</span>
          </button>

          <p className="helper">
            Signal-inspired messaging platform - Version 1.0
          </p>
        </div>
      </section>
    </div>
  );
}
