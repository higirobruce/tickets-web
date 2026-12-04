"use client";
import { useState } from "react";
import { api } from "@/app/lib/api";
import Modal from "@/app/components/Modal";
import PhoneField from "@/app/components/PhoneField";
import useCountries from "@/app/hooks/useCountries";
import usePhoneInput from "@/app/hooks/usePhoneInput";

/** An admin correcting an organiser's own details. Passwords, role and status are handled elsewhere. */
export default function EditOrganiser({ account, onClose, onSaved }) {
  const [form, setForm] = useState({
    organisation: account.organisation || "",
    firstName: account.firstName || "",
    lastName: account.lastName || "",
    email: account.email || "",
  });
  const had = account.phoneNumber?.phone || "";
  const hadCode = account.phoneNumber?.countryCode;
  const known = useCountries();
  // The number on the account keeps its country, even one this server cannot text.
  const countries = had && hadCode && !known.includes(hadCode) ? [...known, hadCode] : known;
  const phone = usePhoneInput(countries, hadCode || undefined, had);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function save(e) {
    e.preventDefault();
    setError(null);
    if (!form.organisation.trim() || !form.firstName.trim() || !form.email.trim()) {
      return setError("Organisation, first name and email are required.");
    }
    const body = { ...form };
    // The number is checked and sent only when it was changed, so an old one never blocks other corrections.
    if (phone.value !== had || (had && phone.code !== hadCode)) {
      const wrong = phone.problem();
      if (wrong) return setError(wrong);
      const number = phone.value.trim() ? phone.read() : null;
      body.phoneNumber = number ? { countryCode: number.code, phone: number.local } : null;
    }
    setSaving(true);
    try {
      await api.put(`/admin/users/${account._id}/profile`, body);
      onSaved();
    } catch (err) {
      setError(`${err.message || err}`);
      setSaving(false);
    }
  }

  return (
    <Modal title="Edit organiser" subtitle={account.organisation || account.email} onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-3">
        <div>
          <label htmlFor="o-organisation" className="label">Organisation or promoter name</label>
          <input id="o-organisation" className="input" value={form.organisation} onChange={set("organisation")} maxLength={100} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="o-first" className="label">First name</label>
            <input id="o-first" className="input" value={form.firstName} onChange={set("firstName")} maxLength={100} />
          </div>
          <div>
            <label htmlFor="o-last" className="label">Last name</label>
            <input id="o-last" className="input" value={form.lastName} onChange={set("lastName")} maxLength={100} />
          </div>
        </div>
        <div>
          <label htmlFor="o-email" className="label">Email (their username)</label>
          <input id="o-email" type="email" className="input" value={form.email} onChange={set("email")} autoComplete="off" />
          {form.email.trim().toLowerCase() !== (account.email || "").toLowerCase() && (
            <p role="status" className="notice-warn mt-2">They will log in with the new email from now on. Their password stays the same.</p>
          )}
        </div>
        <div>
          <label htmlFor="o-phone" className="label">Phone (optional)</label>
          <PhoneField id="o-phone" phone={phone} />
        </div>
        {error && <div role="alert" className="notice-bad">{error}</div>}
        <div className="flex gap-2">
          <button type="submit" className="btn-primary btn-sm" disabled={saving}>{saving ? "Saving..." : "Save"}</button>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}
