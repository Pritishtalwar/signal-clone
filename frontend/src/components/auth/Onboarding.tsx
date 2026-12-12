"use client";

import { useState } from "react";
import {
  ArrowLeft, ArrowRight, ShieldCheck,
  Smartphone, MessageCircle, LoaderCircle
} from "lucide-react";

import { api } from "../../lib/api";
import type { AuthResponse } from "../../types";
import Avatar from "../ui/Avatar";

interface Props {
  onLogin: (data: AuthResponse) => void;
}

const colors = ["blue", "teal", "rose", "purple", "green", "orange"];

export default function Onboarding({ onLogin }: Props) {
  const [step, setStep] = useState(0);
  const [identity, setIdentity] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState("blue");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (step === 0) {
        await api.requestOTP(identity.trim());
        setStep(1);
      } else {
        const result = await api.verifyOTP(
          identity.trim(), otp,
          step === 2 ? name.trim() : undefined,
          step === 2 ? avatar : undefined
        );
        onLogin(result);
      }
    } catch (err) {
      const message = err instanceof Error
        ? err.message : "Something went wrong";

      if (step === 1 && message.includes("Display name required")) {
        setStep(2);
      } else {
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }

  async function demoLogin(username: string) {
    setLoading(true);
    setError("");

    try {
      const result = await api.verifyOTP(
        username, "123456"
      );
      onLogin(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="onboarding">
      <section className="auth-card">
        {step > 0 && (
          <button
            className="icon-btn auth-back"
            onClick={() => {
              setStep(step - 1);
              setError("");
            }}
            aria-label="Go back"
          >
            <ArrowLeft size={22} />
          </button>
        )}

        <div className="signal-logo">
          <MessageCircle size={54} strokeWidth={2.2} />
        </div>

        <div className="auth-steps">
          {[0, 1, 2].map(i => (
            <span key={i} className={i <= step ? "active" : ""} />
          ))}
        </div>

        <h1>
          {step === 0 ? "Welcome to Signal"
            : step === 1 ? "Verify your account"
            : "Set up your profile"}
        </h1>

        <p className="auth-description">
          {step === 0
            ? "A simple and private messaging experience."
            : step === 1
            ? `Enter the verification code for ${identity}.`
            : "Choose how you appear to your contacts."}
        </p>

        <form onSubmit={submit} className="auth-form">

          {step === 0 && (
            <>
              <label>Phone number or username</label>
              <div className="input-icon">
                <Smartphone size={19} />
                <input
                  autoFocus
                  required
                  value={identity}
                  onChange={e => setIdentity(e.target.value)}
                  placeholder="+91 9876543210 or username"
                />
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <label>Verification code</label>
              <input
                autoFocus
                className="otp-input"
                required
                inputMode="numeric"
                maxLength={6}
                pattern="[0-9]{6}"
                value={otp}
                onChange={e => setOtp(
                  e.target.value.replace(/\D/g, "")
                )}
                placeholder="000000"
              />
              <p className="helper">Demo verification code: 123456</p>
            </>
          )}

          {step === 2 && (
            <>
              <div className="profile-preview">
                <Avatar name={name || "You"} avatar={avatar} size={82} />
              </div>

              <div className="color-picker">
                {colors.map(color => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Choose ${color} avatar`}
                    className={`color-option ${avatar === color ? "chosen" : ""}`}
                    style={{ background: color }}
                    onClick={() => setAvatar(color)}
                  />
                ))}
              </div>

              <label>Display name</label>
              <input
                required
                maxLength={100}
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Your name"
              />
            </>
          )}

          {error && <div className="form-error">{error}</div>}

          <button className="primary-btn" disabled={loading}>
            {loading ? <LoaderCircle className="spin" size={20} />
              : <>{step === 2 ? "Get started" : "Continue"} <ArrowRight size={18} /></>}
          </button>
        </form>

        {step === 0 && (
          <div className="demo-section">
            <div className="demo-divider">Explore the demo</div>

            <div className="demo-buttons">
              <button disabled={loading} onClick={() => demoLogin("demo")}>
                <Avatar name="Alex Morgan" avatar="blue" size={34} />
                <span>Alex Morgan<small>@demo</small></span>
              </button>

              <button disabled={loading} onClick={() => demoLogin("aarav")}>
                <Avatar name="Aarav Sharma" avatar="teal" size={34} />
                <span>Aarav Sharma<small>@aarav</small></span>
              </button>
            </div>
          </div>
        )}

        <div className="privacy-note">
          <ShieldCheck size={15} />
          Educational demo · Encryption simulated
        </div>
      </section>
    </main>
  );
}
