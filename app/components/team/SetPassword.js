"use client";
import { useState } from "react";
import { api } from "@/app/lib/api";
import Modal from "@/app/components/Modal";
import { useT } from "@/app/lib/i18n/client";

const MIN = 6;

/**
 * Gives someone a new password to be passed on: made here, or typed. A made one is shown once and not kept;
 * it is not emailed. The server signs them out everywhere and emails them that it changed, without it.
 */
function PasswordDialog({ path, name, onClose }) {
  const t = useT();
  const [mode, setMode] = useState("make");
  const [typed, setTyped] = useState("");
  const [state, setState] = useState({ busy: false, error: null, done: null });
  const [copied, setCopied] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (mode === "type" && typed.length < MIN) return setState({ busy: false, error: t("A password needs at least {count} characters.", { count: MIN }), done: null });
    setState({ busy: true, error: null, done: null });
    try {
      const res = await api.post(path, mode === "make" ? { generate: true } : { password: typed });
      setTyped("");
      setState({ busy: false, error: null, done: { password: res.password } });
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}`, done: null });
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(state.done.password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const { busy, error, done } = state;
  return (
    <Modal
      title={t("New password for {name}", { name })}
      onClose={onClose}
      footer={
        done ? (
          <button type="button" className="btn-primary" onClick={onClose}>{t("Done")}</button>
        ) : (
          <>
            {error && <div role="alert" className="notice-bad w-full">{error}</div>}
            <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>{t("Cancel")}</button>
            <button type="submit" form="set-password" className="btn-primary" disabled={busy}>{busy ? t("Saving...") : t("Set password")}</button>
          </>
        )
      }
    >
      {done ? (
        <div className="space-y-3">
          {done.password ? (
            <>
              <p className="text-sm">{t("Give {name} this password.", { name })}</p>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] bg-head px-4 py-3 ring-1 ring-hair">
                <code className="select-all break-all font-mono text-xl font-semibold tracking-wide">{done.password}</code>
                <button type="button" className="btn-secondary btn-sm" onClick={copy}>{t("Copy")}</button>
              </div>
              <p role="status" className="min-h-5 text-xs text-ok">{copied ? t("Copied") : ""}</p>
              <p className="notice-warn">{t("It is shown only now and is not sent to them. Copy it or write it down before you close this.")}</p>
            </>
          ) : (
            <p className="notice-ok">{t("{name}'s password is set. Give it to them yourself.", { name })}</p>
          )}
          <p className="text-xs text-muted">{t("They are signed out everywhere and log in with it from now on.")}</p>
        </div>
      ) : (
        <form id="set-password" onSubmit={submit} noValidate className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="sr-only">{t("How to choose the password")}</legend>
            <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-control)] p-3 ring-1 ring-line has-[:checked]:ring-2 has-[:checked]:ring-brand">
              <input type="radio" name="how" className="mt-1" checked={mode === "make"} onChange={() => setMode("make")} />
              <span>
                <span className="block text-sm font-semibold">{t("Make one for me")}</span>
                <span className="block text-xs text-muted">{t("Easy to read out over the phone, like kx4m-9tqd-w2hn.")}</span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-control)] p-3 ring-1 ring-line has-[:checked]:ring-2 has-[:checked]:ring-brand">
              <input type="radio" name="how" className="mt-1" checked={mode === "type"} onChange={() => setMode("type")} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{t("I will type one")}</span>
                <span className="block text-xs text-muted">{t("At least {count} characters.", { count: MIN })}</span>
              </span>
            </label>
          </fieldset>
          {mode === "type" && (
            <div>
              <label htmlFor="new-password" className="label">{t("New password")}</label>
              <input id="new-password" type="text" className="input" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
            </div>
          )}
          <p className="notice-warn">{t("They are signed out everywhere and must log in with the new one. If they have an email, they are told it changed.")}</p>
        </form>
      )}
    </Modal>
  );
}

/** A row for a person's panel: what it does, and the button that opens the dialog. */
export default function SetPassword({ path, name }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <div className="text-sm font-medium">{t("New password")}</div>
          <div className="text-xs text-muted">{t("For someone who forgot theirs or cannot reach their email. You give it to them yourself.")}</div>
        </div>
        <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(true)}>{t("Set password")}</button>
      </div>
      {open && <PasswordDialog path={path} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}
