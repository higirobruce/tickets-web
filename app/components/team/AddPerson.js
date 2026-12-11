"use client";
import { useState } from "react";
import { CheckCircleIcon, CheckIcon } from "@heroicons/react/24/outline";
import { api } from "@/app/lib/api";
import Modal from "@/app/components/Modal";
import Confirm from "@/app/components/Confirm";
import PhoneField from "@/app/components/PhoneField";
import useCountries from "@/app/hooks/useCountries";
import usePhoneInput from "@/app/hooks/usePhoneInput";
import { Choice, DeskAccess, EventAccess, ROLES, deskOwner } from "./access";
import { msg } from "@/app/lib/i18n/core";
import { useT } from "@/app/lib/i18n/client";

const EMPTY = { firstName: "", lastName: "", email: "", password: "", events: [], allEvents: false, pointOfSale: "", merchants: [] };

/** Ten characters without the ones easily mistaken for each other, to be read out or typed on a phone. */
function suggestPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => letters[n % letters.length]).join("");
}

function Steps({ steps, current }) {
  const t = useT();
  return (
    <ol className="flex items-center gap-2" aria-label={t("Steps")}>
      {steps.map((label, i) => (
        <li key={label} aria-current={i === current ? "step" : undefined} className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span aria-hidden="true" className={`h-1 rounded-full ${i <= current ? "bg-brand" : "bg-mist"}`} />
          <span className={`flex items-center gap-1 text-xs ${i === current ? "font-semibold text-brand" : "text-muted"}`}>
            {i < current && <CheckIcon aria-hidden="true" className="size-3.5 shrink-0" />}
            <span className="truncate">{label}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The account just made, with what to pass on. The password cannot be seen again once this is closed. */
function Added({ person, onAnother, onClose }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const rows = [[t("Sign in at"), `${window.location.origin}/admin`], [t("Username"), person.email], [t("Password"), person.password]];
  async function copy() {
    try {
      await navigator.clipboard.writeText(rows.map(([k, v]) => t("{label}: {value}", { label: k, value: v })).join("\n"));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <Modal
      title={t("{name} has been added", { name: person.firstName })}
      onClose={onClose}
      media={<CheckCircleIcon aria-hidden="true" className="size-9 shrink-0 text-ok" />}
      footer={
        <>
          <button type="button" className="btn-ghost mr-auto" onClick={onAnother}>{t("Add another")}</button>
          <button type="button" className="btn-primary" onClick={onClose}>{t("Done")}</button>
        </>
      }
    >
      <p className="text-sm text-ink-soft">{t("Send them these sign-in details now. The password is not shown again.")}</p>
      <dl className="space-y-2.5 rounded-[var(--radius-control)] bg-head p-4 text-sm ring-1 ring-hair">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-medium break-all select-all">{value}</dd>
          </div>
        ))}
      </dl>
      <button type="button" className="btn-ghost w-full" onClick={copy}>{copied ? t("Copied") : t("Copy sign-in details")}</button>
    </Modal>
  );
}

/** Adds a gate account or an agent a step at a time: who they are, where an agent sits, then their events. */
export default function AddPerson({ role: startRole, kinds, isAdmin, events, desk, onAdded, onClose }) {
  const t = useT();
  const [role, setRole] = useState(startRole);
  const [form, setForm] = useState(EMPTY);
  const [step, setStep] = useState(0);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const phone = usePhoneInput(useCountries());
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const steps = ["account", ...(role === "agent" ? ["desk"] : []), "events"];
  const titles = { account: msg("Account"), desk: msg("Point of sale"), events: msg("Events") };
  const at = steps[step];
  const last = step === steps.length - 1;
  // An agent works only on the events of the organiser whose point of sale and merchant codes they use.
  const owner = role === "agent" ? deskOwner(desk, form).owner : null;
  const typed = Boolean(form.firstName || form.lastName || form.email || form.password || phone.value);

  function problem() {
    if (at === "account") {
      if (!form.firstName.trim() || !form.email.trim() || form.password.length < 6) return t("First name, email and a password of at least 6 characters are required.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return t("That email address does not look right.");
      if (role === "agent") {
        if (!phone.value.trim()) return t("Enter the agent's phone number.");
        if (phone.problem()) return phone.problem();
      }
    }
    if (at === "desk" && (!form.pointOfSale || !form.merchants.length)) return t("Choose the agent's point of sale and at least one merchant code.");
    if (at === "desk" && deskOwner(desk, form).mixed) return t("A point of sale and merchant codes of different organisers cannot be mixed.");
    return null;
  }

  async function next(e) {
    e.preventDefault();
    const wrong = problem();
    setError(wrong);
    if (wrong) return;
    if (!last) return setStep(step + 1);
    setSaving(true);
    try {
      const number = role === "agent" ? phone.read() : null;
      await api.post("/users/staff", { ...form, role, ...(number && { phoneNumber: { countryCode: number.code, phone: number.local } }) });
      setAdded({ ...form, email: form.email.trim().toLowerCase() });
      await onAdded(role);
    } catch (err) {
      setError(`${err.message || err}`);
      // A refused email or password is put right on the first step.
      if (err.status === 409 || /e-?mail|password|phone|mot de passe|téléphone|numéro/i.test(err.message)) setStep(0);
    } finally {
      setSaving(false);
    }
  }

  if (added) {
    return <Added person={added} onClose={onClose} onAnother={() => { setAdded(null); setForm(EMPTY); phone.reset(); setStep(0); }} />;
  }

  const leave = () => (typed ? setLeaving(true) : onClose());

  return (
    <>
      <Modal
        title={t("Add a person")}
        onClose={leave}
        wide
        footer={
          <>
            <button type="button" className="btn-ghost mr-auto" onClick={step ? () => { setError(null); setStep(step - 1); } : leave}>{step ? t("Back") : t("Cancel")}</button>
            <button type="submit" form="add-person" className="btn-primary" disabled={saving}>{!last ? t("Continue") : saving ? t("Adding...") : t(ROLES[role].add)}</button>
          </>
        }
      >
        <Steps steps={steps.map((s) => t(titles[s]))} current={step} />
        <form id="add-person" aria-label={t("Add a person")} noValidate onSubmit={next} className="space-y-4">
          {at === "account" && (
            <>
              {kinds.length > 1 && (
                <div role="radiogroup" aria-label={t("Account type")} className="grid gap-2 sm:grid-cols-2">
                  {Object.entries(ROLES).filter(([id]) => kinds.includes(id)).map(([id, r]) => (
                    <Choice key={id} name="account-type" checked={role === id} onChange={() => setRole(id)} title={t(r.name)} text={t(r.does)} />
                  ))}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label htmlFor="firstName" className="label">{t("First name")}</label><input id="firstName" className="input" autoFocus autoComplete="off" value={form.firstName} onChange={set("firstName")} /></div>
                <div><label htmlFor="lastName" className="label">{t("Last name")}</label><input id="lastName" className="input" autoComplete="off" value={form.lastName} onChange={set("lastName")} /></div>
              </div>
              <div><label htmlFor="email" className="label">{t("Email (their username)")}</label><input id="email" type="email" className="input" autoComplete="off" value={form.email} onChange={set("email")} /></div>
              {role === "agent" && (
                <div>
                  <label htmlFor="agent-phone" className="label">{t("Phone number")}</label>
                  <PhoneField id="agent-phone" phone={phone} />
                  <p className="mt-1.5 text-xs text-muted">{t("Buyers see it and call it, so use their work number.")}</p>
                </div>
              )}
              <div>
                <label htmlFor="password" className="label">{t("Password")}</label>
                <div className="flex gap-2">
                  <input id="password" type="text" className="input" autoComplete="off" spellCheck={false} value={form.password} onChange={set("password")} />
                  <button type="button" className="btn-ghost" onClick={() => setForm({ ...form, password: suggestPassword() })}>{t("Suggest")}</button>
                </div>
                <p className="mt-1.5 text-xs text-muted">{t("At least 6 characters.")}</p>
              </div>
            </>
          )}
          {at === "desk" && <DeskAccess desk={desk} value={form} onChange={setForm} />}
          {at === "events" && (
            <>
              <EventAccess events={role === "agent" && owner ? events.filter((e) => e.owner === owner) : events} value={form} onChange={setForm} scope={isAdmin ? undefined : "own"} />
              {!form.allEvents && !form.events.length && <p className="text-xs text-muted">{t(ROLES[role].later)}</p>}
            </>
          )}
          {error && <div role="alert" className="notice-bad">{error}</div>}
        </form>
      </Modal>
      {leaving && <Confirm title={t("Discard this person?")} text={t("What you have typed will be lost.")} action={t("Discard")} danger onConfirm={onClose} onClose={() => setLeaving(false)} />}
    </>
  );
}
