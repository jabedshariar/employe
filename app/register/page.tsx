"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { ArrowRight, Building2, LockKeyhole, Mail, MapPin, Phone, UserRound, CreditCard } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const [form, setForm] = useState({ full_name: "", nid_number: "", email: "", phone: "", address: "", password: "", confirm_password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (form.password.length < 8) return setError("Use a password with at least 8 characters.");
    if (form.password !== form.confirm_password) return setError("The passwords do not match.");
    setBusy(true);

    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: {
          data: {
            full_name: form.full_name.trim(),
            nid_number: form.nid_number.trim(),
            phone: form.phone.trim(),
            address: form.address.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        window.location.assign("/dashboard");
        return;
      }
      setSuccess(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to create your account. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (success) {
    return (
      <main className="auth-layout">
        <section className="auth-brand-panel"><div className="auth-brand-inner"><Image src="/vti-logo.webp" alt="VTI" width={270} height={120} className="auth-logo" /><div className="auth-brand-copy"><span className="eyebrow eyebrow-light">VISION TRADE INTERNATIONAL</span><h1>Your next step<br />starts here.</h1><p>Thank you for registering with VTI.</p></div></div></section>
        <section className="auth-form-panel"><div className="auth-form-wrap"><div className="success-mark">✓</div><span className="eyebrow">REGISTRATION RECEIVED</span><h2>Check your email</h2><p className="muted">If email confirmation is enabled, use the link sent to your email address. Your employee account will remain pending until HR or an administrator approves it.</p><Link className="button button-primary button-full button-link" href="/login">Return to sign in <ArrowRight size={17} /></Link></div></section>
      </main>
    );
  }

  return (
    <main className="auth-layout auth-layout-register">
      <section className="auth-brand-panel"><div className="auth-brand-inner"><Image src="/vti-logo.webp" alt="Vision Trade International" width={270} height={120} priority className="auth-logo" /><div className="auth-brand-copy"><span className="eyebrow eyebrow-light">VISION TRADE INTERNATIONAL</span><h1>One team.<br />One place.</h1><p>Create your account to join the VTI employee portal.</p></div><span className="auth-brand-foot">Registration requires HR approval</span></div></section>
      <section className="auth-form-panel auth-form-panel-scroll"><div className="auth-form-wrap auth-form-wrap-wide">
        <div className="mobile-auth-logo"><Image src="/vti-logo.webp" alt="VTI" width={170} height={76} priority /></div>
        <span className="eyebrow">EMPLOYEE REGISTRATION</span><h2>Create your account</h2><p className="muted auth-intro">Enter your details. HR will review your request before access is activated.</p>
        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-grid-two">
            <div><label className="field-label" htmlFor="full_name">Full name</label><div className="input-wrap"><UserRound size={18} /><input id="full_name" autoComplete="name" placeholder="Your full name" value={form.full_name} onChange={(e) => update("full_name", e.target.value)} required /></div></div>
            <div><label className="field-label" htmlFor="nid_number">NID number</label><div className="input-wrap"><CreditCard size={18} /><input id="nid_number" placeholder="National ID number" value={form.nid_number} onChange={(e) => update("nid_number", e.target.value)} required /></div></div>
            <div><label className="field-label" htmlFor="email">Email address</label><div className="input-wrap"><Mail size={18} /><input id="email" type="email" autoComplete="email" placeholder="you@company.com" value={form.email} onChange={(e) => update("email", e.target.value)} required /></div></div>
            <div><label className="field-label" htmlFor="phone">Phone number</label><div className="input-wrap"><Phone size={18} /><input id="phone" type="tel" autoComplete="tel" placeholder="Phone number" value={form.phone} onChange={(e) => update("phone", e.target.value)} required /></div></div>
          </div>
          <div><label className="field-label" htmlFor="address">Current address</label><div className="input-wrap"><MapPin size={18} /><input id="address" autoComplete="street-address" placeholder="House, road, area, city" value={form.address} onChange={(e) => update("address", e.target.value)} required /></div></div>
          <div className="form-grid-two">
            <div><label className="field-label" htmlFor="password">Password</label><div className="input-wrap"><LockKeyhole size={18} /><input id="password" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={form.password} onChange={(e) => update("password", e.target.value)} required minLength={8} /></div></div>
            <div><label className="field-label" htmlFor="confirm_password">Confirm password</label><div className="input-wrap"><LockKeyhole size={18} /><input id="confirm_password" type="password" autoComplete="new-password" placeholder="Re-enter password" value={form.confirm_password} onChange={(e) => update("confirm_password", e.target.value)} required minLength={8} /></div></div>
          </div>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <div className="notice"><Building2 size={17} /><span>Your information will be reviewed by VTI HR/Admin. Your account cannot access attendance until approved.</span></div>
          <button className="button button-primary button-full" type="submit" disabled={busy}>{busy ? "Submitting..." : "Submit registration"}<ArrowRight size={17} /></button>
        </form>
        <p className="auth-switch">Already registered? <Link href="/login">Sign in</Link></p>
        <p className="auth-security">Your NID is restricted to your own account and authorized HR/Admin users.</p>
      </div></section>
    </main>
  );
}
