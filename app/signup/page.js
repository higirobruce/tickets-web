"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { API_URL, reach } from "../lib/api";
import { useT } from "../lib/i18n/client";
import { languageHeader } from "../lib/i18n/language";
import { readError, setSession } from "../lib/session";
import PhoneField from "../components/PhoneField";
import useCountries from "../hooks/useCountries";
import usePhoneInput from "../hooks/usePhoneInput";
import Message from "../components/Message";
import Captcha, { CAPTCHA_SITE_KEY } from "../components/Captcha";

export default function Signup() {
  const t = useT();
  const router = useRouter();
  const [form, setForm] = useState({ organisation: "", firstName: "", lastName: "", email: "", password: "" });
  const phone = usePhoneInput(useCountries());
  const [hidden, setHidden] = useState(""); // only a script fills this one in
  const [captcha, setCaptcha] = useState(null); // proof from the robot check, when the site has one
  const [again, setAgain] = useState(0); // changed to ask for a new proof, as each works once
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [waiting, setWaiting] = useState(null); // what the server says about the new account
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  // The button sits low on a phone; the answer replaces the form at the top.
  useEffect(() => { if (waiting) window.scrollTo(0, 0); }, [waiting]);

  function submit(e) {
    e.preventDefault();
    setError(null);
    if (!form.organisation || !form.firstName || !form.email || !form.password) {
      setError(t("Organisation, first name, email and password are required."));
      return;
    }
    if (form.password.length < 6) {
      setError(t("Use a password of at least 6 characters."));
      return;
    }
    const wrong = phone.problem();
    if (wrong) {
      setError(wrong);
      return;
    }
    if (CAPTCHA_SITE_KEY && !captcha) {
      setError(t("Please confirm that you are not a robot."));
      return;
    }
    const number = phone.value.trim() ? phone.read() : null;
    setSubmitting(true);
    reach(`${API_URL}/users/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...languageHeader() },
      body: JSON.stringify({
        organisation: form.organisation,
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        password: form.password,
        phoneNumber: number ? { countryCode: number.code, phone: number.local } : undefined,
        hp: hidden || undefined,
        captcha: captcha || undefined,
      }),
    })
      .then(async (res) => {
        if (!res.ok) throw Error(await readError(res, t("Could not create the account")));
        return res.json();
      })
      .then((result) => {
        if (!result.token) return setWaiting(result.message);
        setSession(result);
        router.push("/organiser");
      })
      .catch((err) => {
        setError(`${err.message || err}`);
        setCaptcha(null);
        setAgain((n) => n + 1);
      })
      .finally(() => setSubmitting(false));
  }

  if (waiting) {
    return (
      <Message title={t("Account created")} text={waiting}>
        <Link href="/" className="btn-primary">{t("Back to events")}</Link>
      </Message>
    );
  }

  return (
    <main className="hero flex-1">
      <div className="page py-12 sm:py-16 grid gap-10 lg:grid-cols-[1fr_460px] items-start">
      <section className="space-y-5 max-w-prose">
        <h1 className="text-4xl sm:text-5xl leading-[1.12]">{t("Sell tickets for your event")}</h1>
        <p className="text-ink-soft">
          {t("Publish an event in minutes, take mobile money payments, and follow sales live. Every ticket carries a QR code your team scans at the gate.")}
        </p>
        <ul className="space-y-2 text-sm text-ink-soft list-disc pl-5 marker:text-brand">
          <li>{t("As many events and ticket packages as you need.")}</li>
          <li>{t("A dashboard per event: sales, revenue, who has checked in.")}</li>
          <li>{t("Buyers get their ticket by SMS the moment they pay.")}</li>
        </ul>
      </section>
      <form className="card p-6 sm:p-8 space-y-4" onSubmit={submit}>
        <div className="relative">
          {/* A trap for sign-up scripts: out of sight, out of the tab order, and not read aloud. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
            <input name="hp_check" tabIndex={-1} autoComplete="off" value={hidden} onChange={(e) => setHidden(e.target.value)} />
          </div>
          <label htmlFor="organisation" className="label">{t("Organisation or promoter name")}</label>
          <input id="organisation" className="input" value={form.organisation} onChange={set("organisation")} placeholder={t("TikEventz Ltd")} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="firstName" className="label">{t("First name")}</label>
            <input id="firstName" className="input" value={form.firstName} onChange={set("firstName")} autoComplete="given-name" />
          </div>
          <div>
            <label htmlFor="lastName" className="label">{t("Last name")}</label>
            <input id="lastName" className="input" value={form.lastName} onChange={set("lastName")} autoComplete="family-name" />
          </div>
        </div>
        <div>
          <label htmlFor="email" className="label">{t("Email (your username)")}</label>
          <input id="email" type="email" className="input" value={form.email} onChange={set("email")} autoComplete="email" />
        </div>
        <div>
          <label htmlFor="phone" className="label">{t("Phone (optional)")}</label>
          <PhoneField id="phone" phone={phone} />
        </div>
        <div>
          <label htmlFor="password" className="label">{t("Password")}</label>
          <input id="password" type="password" className="input" value={form.password} onChange={set("password")} autoComplete="new-password" />
        </div>
        <Captcha onToken={setCaptcha} again={again} />
        {error && <div role="alert" className="notice-bad">{error}</div>}
        <button type="submit" disabled={submitting} className="btn-primary btn-lg w-full">
          {submitting ? t("Creating your account...") : t("Create account")}
        </button>
        <p className="text-sm text-ink-soft">{t("New accounts are activated by our team before the first login.")}</p>
        <p className="text-sm text-ink-soft">
          {t("Already have an account?")} <Link href="/admin" className="link">{t("Log in")}</Link>
        </p>
      </form>
      </div>
    </main>
  );
}
