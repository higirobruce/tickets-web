"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { API_URL, reach } from "../lib/api";
import { useT } from "../lib/i18n/client";
import { languageHeader } from "../lib/i18n/language";
import AuthShell from "../components/AuthShell";
import { homeFor, readError, setSession } from "../lib/session";

function ResetForm() {
  const t = useT();
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token");
  const invited = Boolean(token) && params.get("invite") === "1"; // someone setting up a new account
  const [email, setEmail] = useState(params.get("email") || "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [state, setState] = useState({ busy: false, error: null });

  function submit(e) {
    e.preventDefault();
    setState({ busy: true, error: null });
    reach(`${API_URL}/users/reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...languageHeader() },
      body: JSON.stringify(token ? { token, password } : { email, code, password }),
    })
      .then(async (res) => {
        if (!res.ok) throw Error(await readError(res));
        return res.json();
      })
      .then((session) => {
        // An account that is not active gets its new password, but no login.
        if (!session.token) return setState({ busy: false, error: null, done: session.message });
        setSession(session);
        router.push(homeFor(session.user));
      })
      .catch((err) => setState({ busy: false, error: `${err.message || err}` }));
  }

  if (state.done) {
    return (
      <div className="card p-6 sm:p-8 space-y-4 w-full max-w-md">
        <h1 className="font-display font-medium text-2xl">{t("Password changed")}</h1>
        <p role="status" className="notice-warn">{state.done}</p>
        <Link href="/" className="btn-primary btn-lg w-full">{t("Back to events")}</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="card p-6 sm:p-8 space-y-4 w-full max-w-md">
      <h1 className="font-display font-medium text-2xl">{invited ? t("Choose your password") : t("Choose a new password")}</h1>
      {invited && <p className="text-sm text-ink-soft">{t("You have been added to TikEventz. Choose a password to log in with.")}</p>}
      {!token && (
        <>
          <div>
            <label htmlFor="email" className="label">{t("Email (your username)")}</label>
            <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="code" className="label">{t("6-digit code from the SMS")}</label>
            <input id="code" inputMode="numeric" className="input tracking-widest" value={code} onChange={(e) => setCode(e.target.value)} required />
          </div>
        </>
      )}
      <div>
        <label htmlFor="password" className="label">{invited ? t("Password") : t("New password")}</label>
        <input id="password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={6} />
      </div>
      {state.error && <div role="alert" className="notice-bad">{state.error}</div>}
      <button type="submit" className="btn-primary btn-lg w-full" disabled={state.busy}>{state.busy ? t("Saving...") : t("Save and log in")}</button>
    </form>
  );
}

export default function Reset() {
  return (
    <AuthShell>
      <Suspense>
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}
