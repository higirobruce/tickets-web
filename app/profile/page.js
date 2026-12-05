"use client";
import { useEffect, useState } from "react";
import AuthShell from "../components/AuthShell";
import Admin from "../admin/page";
import { API_URL, reach } from "../lib/api";
import { useT } from "../lib/i18n/client";
import { authHeaders, clearSession, getSession, onSessionChange } from "../lib/session";
import { ROLE_LABELS, displayName } from "../lib/account";

const EMPTY = { current: "", password: "", again: "" };

function ChangePassword() {
  const t = useT();
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState({ busy: false, error: null, done: false });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const fail = (error) => setState({ busy: false, error, done: false });
    if (!form.current || !form.password) return fail(t("Enter your current password and a new one."));
    if (form.password.length < 6) return fail(t("Use a new password of at least 6 characters."));
    if (form.password !== form.again) return fail(t("The two new passwords are not the same."));
    setState({ busy: true, error: null, done: false });
    try {
      const res = await reach(`${API_URL}/users/password`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ current: form.current, password: form.password }),
      });
      if (!res.ok) {
        const failure = await res.json().catch(() => null);
        const message = failure?.errorMessage || t("Could not change the password");
        // A wrong current password is also a 401; only an ended login should sign the person out.
        if (res.status === 401 && !failure?.wrongPassword) clearSession(failure?.accountBlocked ? message : undefined);
        return fail(message);
      }
      setForm(EMPTY);
      setState({ busy: false, error: null, done: true });
    } catch {
      fail(t("Could not reach the server. Try again."));
    }
  }

  return (
    <form onSubmit={submit} className="card p-5 sm:p-6 space-y-4">
      <h2 className="font-display font-medium text-lg">{t("Change password")}</h2>
      <div>
        <label htmlFor="current" className="label">{t("Current password")}</label>
        <input id="current" type="password" className="input" value={form.current} onChange={set("current")} autoComplete="current-password" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="password" className="label">{t("New password")}</label>
          <input id="password" type="password" className="input" value={form.password} onChange={set("password")} autoComplete="new-password" />
        </div>
        <div>
          <label htmlFor="again" className="label">{t("New password again")}</label>
          <input id="again" type="password" className="input" value={form.again} onChange={set("again")} autoComplete="new-password" />
        </div>
      </div>
      {state.error && <div role="alert" className="notice-bad">{state.error}</div>}
      {state.done && <div role="status" className="notice-ok">{t("Your password has been changed.")}</div>}
      <button type="submit" className="btn-primary" disabled={state.busy}>{state.busy ? t("Saving...") : t("Change password")}</button>
    </form>
  );
}

/** The logged-in account's own details and password. */
export default function Profile() {
  const t = useT();
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    const read = () => setUser(getSession()?.user || null);
    read();
    return onSessionChange(read);
  }, []);

  if (user === undefined) return null;
  if (!user) {
    return (
      <AuthShell>
        <Admin dashboard={false} onLogin={(u) => setUser(u)} />
      </AuthShell>
    );
  }

  const phone = user.phoneNumber?.phone ? `+${user.phoneNumber.countryCode} ${user.phoneNumber.phone}` : null;
  const details = [
    [t("Name"), displayName(user)],
    [t("Email (your username)"), user.email],
    [t("Organisation"), user.organisation],
    [t("Phone"), phone],
    [t("Account type"), ROLE_LABELS[user.role] && t(ROLE_LABELS[user.role])],
  ].filter(([, value]) => value);

  return (
    <main className="page py-9">
      <div className="max-w-3xl space-y-6">
        <h1 className="page-title">{t("My profile")}</h1>
        <dl className="card divide-y divide-mist text-sm">
          {details.map(([label, value]) => (
            <div key={label} className="grid gap-1 px-5 py-3 sm:grid-cols-[200px_1fr]">
              <dt className="text-ink-soft">{label}</dt>
              <dd className="font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <ChangePassword />
      </div>
    </main>
  );
}
