"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) throw signInError;
      window.location.assign("/dashboard");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to sign in. Please try again.");
      setBusy(false);
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-brand-panel">
        <div className="auth-brand-inner">
          <Image src="/vti-logo.webp" alt="Vision Trade International" width={270} height={120} priority className="auth-logo" />
          <div className="auth-brand-copy">
            <span className="eyebrow eyebrow-light">VISION TRADE INTERNATIONAL</span>
            <h1>People. Time.<br />Progress.</h1>
            <p>A simpler way to manage attendance, people and everyday work.</p>
          </div>
          <span className="auth-brand-foot">VTI Employee Management System</span>
        </div>
      </section>

      <section className="auth-form-panel">
        <div className="auth-form-wrap">
          <div className="mobile-auth-logo"><Image src="/vti-logo.webp" alt="VTI" width={170} height={76} priority /></div>
          <span className="eyebrow">EMPLOYEE PORTAL</span>
          <h2>Welcome back</h2>
          <p className="muted auth-intro">Sign in to access your VTI workspace.</p>

          <form className="form-stack" onSubmit={handleSubmit}>
            <label className="field-label" htmlFor="email">Email address</label>
            <div className="input-wrap">
              <Mail size={18} aria-hidden="true" />
              <input id="email" type="email" autoComplete="email" placeholder="you@company.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </div>

            <label className="field-label" htmlFor="password">Password</label>
            <div className="input-wrap">
              <LockKeyhole size={18} aria-hidden="true" />
              <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button type="button" className="icon-button password-toggle" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>

            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <button className="button button-primary button-full" type="submit" disabled={busy}>
              {busy ? "Signing in..." : "Sign in"}<ArrowRight size={17} />
            </button>
          </form>

          <p className="auth-switch">New to VTI? <Link href="/register">Create an employee account</Link></p>
          <p className="auth-security">Access is available only to approved VTI accounts.</p>
        </div>
      </section>
    </main>
  );
}
