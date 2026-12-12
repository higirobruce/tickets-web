"use client";
import { useState } from "react";
import { api } from "@/app/lib/api";
import Modal from "@/app/components/Modal";
import PhoneField from "@/app/components/PhoneField";
import { useConfirm } from "@/app/components/Confirm";
import useCountries from "@/app/hooks/useCountries";
import usePhoneInput from "@/app/hooks/usePhoneInput";
import { useT } from "@/app/lib/i18n/client";
import { deactivationWarning, nameOf, revenueText, STATUS, statusOf } from "@/app/lib/organisers";
import SetPassword from "@/app/components/team/SetPassword";

function Figure({ label, value }) {
  return (
    <div className="min-w-0 rounded-[var(--radius-control)] bg-head px-3 py-2.5 ring-1 ring-hair">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums break-words">{value}</dd>
    </div>
  );
}

/**
 * One organiser, beside the list: their figures, their details to correct, and whether they may log in.
 * Roles are handled elsewhere. `manages` allows changes at all; `contact` the email and phone too, and giving
 * a new password, which they can be reset through, so they stay with full admins.
 */
export default function OrganiserPanel({ account, onClose, onSaved, onStatus, onAccess, manages = true, contact = true, money = true }) {
  const t = useT();
  const start = {
    organisation: account.organisation || "",
    firstName: account.firstName || "",
    lastName: account.lastName || "",
    email: account.email || "",
  };
  const [form, setForm] = useState(start);
  const had = account.phoneNumber?.phone || "";
  const hadCode = account.phoneNumber?.countryCode;
  const known = useCountries();
  // The number on the account keeps its country, even one this server cannot text.
  const countries = had && hadCode && !known.includes(hadCode) ? [...known, hadCode] : known;
  const phone = usePhoneInput(countries, hadCode || undefined, had);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [ask, asking] = useConfirm();
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const phoneChanged = phone.value !== had || (Boolean(had) && phone.code !== hadCode);
  const changed = phoneChanged || Object.keys(start).some((key) => form[key] !== start[key]);
  const status = statusOf(account);
  const name = nameOf(account);

  async function save(e) {
    e.preventDefault();
    setError(null);
    if (!form.organisation.trim() || !form.firstName.trim() || !form.email.trim()) {
      return setError(t("Organisation, first name and email are required."));
    }
    const body = { ...form };
    // The number is checked and sent only when it was changed, so an old one never blocks other corrections.
    if (phoneChanged) {
      const wrong = phone.problem();
      if (wrong) return setError(wrong);
      const number = phone.value.trim() ? phone.read() : null;
      body.phoneNumber = number ? { countryCode: number.code, phone: number.local } : null;
    }
    const email = form.email.trim();
    if (contact && email.toLowerCase() !== (account.email || "").toLowerCase() && (await ask({ title: t("Change their login to {email}?", { email }), text: t("They log in with the new email from now on. Their password stays the same."), action: t("Change email"), back: t("Keep editing") })) === null) return;
    setSaving(true);
    try {
      await api.put(`/admin/users/${account._id}/profile`, body);
      await onSaved(t("Saved changes for {name}.", { name: form.organisation.trim() }));
    } catch (err) {
      setError(`${err.message || err}`);
      setSaving(false);
    }
  }

  async function changeStatus(next) {
    const question = next === "active"
      ? { title: t("Activate {name}?", { name }), text: t("They will be able to log in."), action: t("Activate account") }
      : { title: t("Deactivate {name}?", { name }), text: deactivationWarning(account, t), action: t("Deactivate account"), danger: true };
    if ((await ask(question)) === null) return;
    setError(null);
    try {
      await onStatus(account, next);
    } catch (err) {
      setError(`${err.message || err}`);
    }
  }

  async function setAccess(viewOnly) {
    if (Boolean(account.viewOnly) === viewOnly) return;
    setError(null);
    try {
      await onAccess(account, viewOnly);
    } catch (err) {
      setError(`${err.message || err}`);
    }
  }

  async function leave() {
    if (changed && (await ask({ title: t("Discard your changes?"), text: t("The changes to {name} have not been saved.", { name }), action: t("Discard"), back: t("Keep editing"), danger: true })) === null) return;
    onClose();
  }

  return (
    <>
      <Modal
        side
        title={name}
        subtitle={account.email}
        onClose={leave}
        footer={
          <>
            {error && <div role="alert" className="notice-bad w-full">{error}</div>}
            <button type="button" className="btn-ghost" onClick={leave}>{manages ? t("Cancel") : t("Close")}</button>
            {manages && <button type="submit" form="organiser-details" className="btn-primary" disabled={saving || !changed}>{saving ? t("Saving...") : t("Save changes")}</button>}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className={STATUS[status].chip}>{t(STATUS[status].label)}</span>
          {account.viewOnly && <span className="chip-muted">{t("View only")}</span>}
          <span className="text-xs text-muted">{t("Joined {date}", { date: t.date(account.createdAt, "D MMM YYYY") })}</span>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <Figure label={t("Events")} value={account.events} />
          <Figure label={t("Paid")} value={account.paid ?? 0} />
          <Figure label={t("Free")} value={account.complimentary ?? 0} />
          {money && <div className="col-span-3"><Figure label={t("Revenue")} value={revenueText(account.revenue, t)} /></div>}
        </dl>

        <section aria-label={t("Details")} className="space-y-3 border-b border-hair pb-6 pt-2">
          <h3 className="font-semibold text-[15px]">{t("Details")}</h3>
          <form id="organiser-details" onSubmit={save} noValidate>
            <fieldset disabled={!manages} className="space-y-3 disabled:opacity-70">
            <div>
              <label htmlFor="o-organisation" className="label">{t("Organisation or promoter name")}</label>
              <input id="o-organisation" className="input" value={form.organisation} onChange={set("organisation")} maxLength={100} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="o-first" className="label">{t("First name")}</label>
                <input id="o-first" className="input" value={form.firstName} onChange={set("firstName")} maxLength={100} />
              </div>
              <div>
                <label htmlFor="o-last" className="label">{t("Last name")}</label>
                <input id="o-last" className="input" value={form.lastName} onChange={set("lastName")} maxLength={100} />
              </div>
            </div>
            <div>
              <label htmlFor="o-email" className="label">{t("Email (their username)")}</label>
              <input id="o-email" type="email" className="input disabled:bg-head" value={form.email} onChange={set("email")} autoComplete="off" disabled={!contact} />
              {form.email.trim().toLowerCase() !== (account.email || "").toLowerCase() && (
                <p role="status" className="notice-warn mt-2">{t("They will log in with the new email from now on. Their password stays the same.")}</p>
              )}
            </div>
            <div>
              <label htmlFor="o-phone" className="label">{t("Phone (optional)")}</label>
              <PhoneField id="o-phone" phone={phone} disabled={!contact} />
              {manages && !contact && <p className="mt-1.5 text-xs text-muted">{t("Only a full admin can change the email or phone number.")}</p>}
            </div>
            </fieldset>
          </form>
        </section>

        {manages && <section aria-label={t("Account")} className="space-y-3">
          <h3 className="font-semibold text-[15px]">{t("Account")}</h3>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 basis-52">
              <p className="text-sm font-medium">{t("Access")}</p>
              <p className="text-xs text-muted">{account.viewOnly ? t("They can see everything of theirs but cannot change anything.") : t("They can create and change their events, tickets and team.")}</p>
            </div>
            <div role="group" aria-label={t("Access")} className="flex gap-1">
              <button type="button" aria-pressed={!account.viewOnly} className={`btn-sm ${account.viewOnly ? "btn-ghost" : "btn-primary"}`} onClick={() => setAccess(false)}>{t("Full access")}</button>
              <button type="button" aria-pressed={Boolean(account.viewOnly)} className={`btn-sm ${account.viewOnly ? "btn-primary" : "btn-ghost"}`} onClick={() => setAccess(true)}>{t("View only")}</button>
            </div>
          </div>
          {contact && <SetPassword path={`/users/${account._id}/password`} name={name} />}
          {status !== "active" && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 basis-52 text-xs text-muted">{status === "pending" ? t("Waiting for approval: they cannot log in yet.") : t("They cannot log in, and their events are off sale.")}</p>
              <button type="button" className="btn-primary btn-sm" onClick={() => changeStatus("active")}>{t("Activate")}</button>
            </div>
          )}
          {status !== "deactivated" && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 basis-52 text-xs text-muted">{t("Signs them and their gate staff out, and takes their upcoming events off sale.")}</p>
              <button type="button" className="btn-ghost btn-sm !text-bad !ring-bad/40 hover:!bg-bad-soft" onClick={() => changeStatus("deactivated")}>{t("Deactivate")}</button>
            </div>
          )}
        </section>}
      </Modal>
      {asking}
    </>
  );
}
