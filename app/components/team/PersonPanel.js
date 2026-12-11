"use client";
import { useState } from "react";
import { api } from "@/app/lib/api";
import Modal from "@/app/components/Modal";
import Confirm, { useConfirm } from "@/app/components/Confirm";
import PhoneField from "@/app/components/PhoneField";
import useCountries from "@/app/hooks/useCountries";
import usePhoneInput from "@/app/hooks/usePhoneInput";
import { validEmail } from "@/app/lib/email";
import { DeskAccess, EventAccess, ROLES } from "./access";
import Avatar from "./Avatar";
import SetPassword from "./SetPassword";
import { useT } from "@/app/lib/i18n/client";

const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

function Section({ title, hint, children }) {
  return (
    <section aria-label={title} className="space-y-3 border-b border-hair pb-6 last:border-b-0 last:pb-0">
      <div>
        <h3 className="font-semibold text-[15px]">{title}</h3>
        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function AccountAction({ title, text, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 basis-52">
        <div className="text-sm font-medium">{title}</div>
        <div className="text-xs text-muted">{text}</div>
      </div>
      {children}
    </div>
  );
}

/** One person: their details, their events, an agent's point of sale and codes, and what can be done with the account. */
export default function PersonPanel({ member, events, desk, organisers = [], isAdmin, onSaved, onRemoved, onClose }) {
  const t = useT();
  const agent = member.role === "agent" && isAdmin;
  const active = member.status !== "deactivated";
  // An organiser's own staff can only work that organiser's events.
  const [organiser, setOrganiser] = useState(""); // the organiser an agent is being linked or moved to, when it is not the one they have
  const chosen = organisers.find((o) => o._id === organiser);
  const owner = organiser || member.organiser;
  const open = owner && isAdmin ? events.filter((e) => e.owner === owner) : events;
  const scope = !owner ? undefined : isAdmin ? chosen?.name || member.organiserName : "own";
  const had = (member.events || []).filter((id) => open.some((e) => e._id === id));
  const startDesk = {
    pointOfSale: desk.places.some((p) => p._id === member.pointOfSale) ? member.pointOfSale : "",
    merchants: (member.merchants || []).filter((id) => desk.merchants.some((m) => m._id === id)),
  };
  const hadPhone = member.phoneNumber?.phone || "";
  const hadCode = member.phoneNumber?.countryCode;
  const known = useCountries();
  // The number on the account keeps its country, even one this server cannot text.
  const countries = hadPhone && hadCode && !known.includes(hadCode) ? [...known, hadCode] : known;
  const phone = usePhoneInput(countries, hadCode || undefined, hadPhone);
  const start = { firstName: member.firstName || "", lastName: member.lastName || "", email: member.email || "" };
  const [details, setDetails] = useState(start);
  const set = (key) => (e) => setDetails({ ...details, [key]: e.target.value });
  const newEmail = details.email.trim().toLowerCase();
  const emailChanged = newEmail !== start.email.toLowerCase();
  const [confirm, confirming] = useConfirm();
  const [access, setAccess] = useState({ events: had, allEvents: Boolean(member.allEvents) });
  const [post, setPost] = useState(startDesk);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(null); // "remove", "status" or "discard"

  const eventsChanged = access.allEvents !== Boolean(member.allEvents) || !same(access.events, had);
  const phoneChanged = agent && (phone.value !== hadPhone || (Boolean(hadPhone) && phone.code !== hadCode));
  const deskChanged = agent && (phoneChanged || Boolean(organiser) || post.pointOfSale !== startDesk.pointOfSale || !same(post.merchants, startDesk.merchants));
  const detailsChanged = Object.keys(start).some((key) => details[key] !== start[key]);
  const changed = detailsChanged || eventsChanged || deskChanged;
  const name = [member.firstName, member.lastName].filter(Boolean).join(" ") || member.email;

  /** Picks another organiser for the agent: their events and records then have to be that organiser's, or nobody's. */
  function change(value) {
    const id = value === member.organiser ? "" : value;
    setOrganiser(id);
    const fits = (r) => !r.organiser || r.organiser === id;
    setAccess((was) => ({ ...was, events: id ? was.events.filter((ev) => events.some((x) => x._id === ev && x.owner === id)) : had }));
    setPost((was) => (id ? { pointOfSale: desk.places.some((p) => p._id === was.pointOfSale && fits(p)) ? was.pointOfSale : "", merchants: was.merchants.filter((m) => desk.merchants.some((x) => x._id === m && fits(x))) } : startDesk));
  }

  async function run(request, done) {
    setBusy(true);
    setError(null);
    try {
      await request();
      await done();
    } catch (err) {
      setAsking(null);
      setError(`${err.message || err}`);
    } finally {
      setBusy(false);
    }
  }

  async function save(e) {
    e.preventDefault();
    setError(null);
    if (detailsChanged && !details.firstName.trim()) return setError(t("Enter the first name."));
    // The email is checked only when it was changed, so an old one never blocks other corrections.
    if (emailChanged && !validEmail(newEmail)) return setError(t("Enter a valid email address."));
    if (deskChanged && (!post.pointOfSale || !post.merchants.length)) return setError(t("Choose the agent's point of sale and at least one merchant code."));
    // The number is checked and sent only when it was changed, so an old one never blocks other corrections.
    let number;
    if (phoneChanged) {
      if (!phone.value.trim()) return setError(t("Enter the agent's phone number."));
      if (phone.problem()) return setError(phone.problem());
      const typed = phone.read();
      number = { countryCode: typed.code, phone: typed.local };
    }
    if (emailChanged && (await confirm({ title: t("Change their login to {email}?", { email: newEmail }), text: t("They log in with the new email from now on. Their password stays the same."), action: t("Change email"), back: t("Keep editing") })) === null) return;
    // Linking an agent to an organiser leaves them with that organiser's events only.
    if (organiser) {
      const lost = (member.events || []).filter((id) => events.some((ev) => ev._id === id && ev.owner !== organiser)).length;
      if ((lost || member.allEvents) && (await confirm({ title: member.organiser ? t("Move {name} to {organiser}?", { name, organiser: chosen?.name || "" }) : t("Link {name} to {organiser}?", { name, organiser: chosen?.name || "" }), text: member.allEvents ? t("They will sell only this organiser's events from now on.") : t.n(lost, "They lose {count} event that belongs to another organiser.", "They lose {count} events that belong to other organisers."), action: member.organiser ? t("Move to {organiser}", { organiser: chosen?.name || "" }) : t("Link to {organiser}", { organiser: chosen?.name || "" }), back: t("Keep editing") })) === null) return;
    }
    const saved = [details.firstName.trim(), details.lastName.trim()].filter(Boolean).join(" ") || name;
    run(async () => {
      // Details first: an email that is already taken stops everything else too.
      if (detailsChanged) await api.put(`/users/staff/${member._id}/profile`, { firstName: details.firstName, lastName: details.lastName, ...(emailChanged && { email: newEmail }) });
      if (deskChanged) await api.put(`/users/staff/${member._id}/desk`, { ...post, ...(organiser && { organiser }), ...(number && { phoneNumber: number }) });
      if (eventsChanged) await api.put(`/users/staff/${member._id}/events`, access);
    }, () => onSaved(t("Saved changes for {name}.", { name: saved }), true));
  }

  const setStatus = () => {
    const status = active ? "deactivated" : "active";
    run(() => api.put(`/admin/users/${member._id}/status`, { status }), async () => {
      setAsking(null);
      await onSaved(active ? t("{name} is deactivated.", { name }) : t("{name} is active again.", { name }), false);
    });
  };
  const remove = () => run(() => api.delete(`/users/staff/${member._id}`), () => onRemoved(t("Removed {name}.", { name })));
  const leave = () => (changed ? setAsking("discard") : onClose());

  return (
    <>
      <Modal
        side
        title={name}
        subtitle={member.email}
        media={<Avatar member={member} />}
        onClose={leave}
        footer={
          <>
            {error && <div role="alert" className="notice-bad w-full">{error}</div>}
            <button type="button" className="btn-ghost" onClick={leave}>{t("Cancel")}</button>
            <button type="submit" form="person-details" className="btn-primary" disabled={busy || !changed}>{busy && !asking ? t("Saving...") : t("Save changes")}</button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="chip-muted">{t(ROLES[member.role].name)}</span>
          <span className={active ? "chip-ok" : "chip-bad"}>{active ? t("Active") : t("Deactivated")}</span>
          {member.organiserName && <span className="text-xs text-muted">{t("Works for {name}", { name: member.organiserName })}</span>}
        </div>
        <div className="space-y-6 pt-1">
          <Section title={t("Details")}>
            <form id="person-details" onSubmit={save} noValidate className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="person-first" className="label">{t("First name")}</label>
                  <input id="person-first" className="input" value={details.firstName} onChange={set("firstName")} maxLength={100} autoComplete="off" />
                </div>
                <div>
                  <label htmlFor="person-last" className="label">{t("Last name")}</label>
                  <input id="person-last" className="input" value={details.lastName} onChange={set("lastName")} maxLength={100} autoComplete="off" />
                </div>
              </div>
              <div>
                <label htmlFor="person-email" className="label">{t("Email (their username)")}</label>
                <input id="person-email" type="email" className="input" value={details.email} onChange={set("email")} autoComplete="off" />
                {emailChanged && <p role="status" className="notice-warn mt-2">{t("They will log in with the new email from now on. Their password stays the same.")}</p>}
              </div>
              {agent && (
                <div>
                  <label htmlFor="agent-phone" className="label">{t("Phone number")}</label>
                  <PhoneField id="agent-phone" phone={phone} />
                  <p className="mt-1 text-xs text-muted">{t("Buyers see it and call it, so use their work number.")}</p>
                  {!hadPhone && <p className="notice-warn mt-2">{t("Without a number, buyers only see this agent's point of sale.")}</p>}
                </div>
              )}
            </form>
          </Section>
          {agent && (
            <Section title={t("Point of sale and codes")} hint={t("They see payments to these codes only.")}>
              {isAdmin && !member.organiser && <p role="status" className="notice-warn">{t("Not linked to an organiser, so this agent can sell events of any organiser.")}</p>}
              {member.organiser && !organiser && <p className="text-sm text-ink-soft">{t("Works for {name}. Choose among this organiser's records and the ones with no organiser yet.", { name: member.organiserName || t("this organiser") })}</p>}
              {isAdmin && organisers.length > 0 && (
                <div>
                  <label htmlFor="agent-link-organiser" className="label">{t("Organiser")}</label>
                  <select id="agent-link-organiser" className="input" value={owner || ""} onChange={(e) => change(e.target.value)}>
                    {!member.organiser && <option value="">{t("Not linked yet")}</option>}
                    {organisers.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
                  </select>
                  <p className="mt-1.5 text-xs text-muted">{t("Their point of sale and merchant codes must be this organiser's or have no organiser yet.")}</p>
                  {member.organiser && organiser && <p role="status" className="notice-warn mt-2">{t("Moving them leaves them with this organiser's events only. Choose their point of sale and merchant codes again from this organiser's, or the ones with no organiser yet.")}</p>}
                </div>
              )}
              <DeskAccess desk={owner ? { ...desk, places: desk.places.filter((p) => !p.organiser || p.organiser === owner), merchants: desk.merchants.filter((m) => !m.organiser || m.organiser === owner) } : desk} value={post} onChange={setPost} />
            </Section>
          )}
          <Section title={t("Events they work on")} hint={t(ROLES[member.role].without)}>
            <EventAccess events={open} had={had} value={access} onChange={setAccess} scope={scope} />
          </Section>
          <Section title={t("Account")}>
            <SetPassword path={`/users/staff/${member._id}/password`} name={name} />
            {isAdmin && (
              <AccountAction title={active ? t("Deactivate") : t("Activate")} text={active ? t("Signs them out and stops them logging in.") : t("Lets them log in again.")}>
                <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={() => setAsking("status")}>{active ? t("Deactivate") : t("Activate")}</button>
              </AccountAction>
            )}
            <AccountAction title={t("Remove")} text={t("Deletes the account for good.")}>
              <button type="button" className="btn-ghost btn-sm !text-bad !ring-bad/40 hover:!bg-bad-soft" disabled={busy} onClick={() => setAsking("remove")}>{t("Remove")}</button>
            </AccountAction>
          </Section>
        </div>
      </Modal>
      {confirming}
      {asking === "remove" && (
        <Confirm title={t("Remove {name}?", { name })} text={t("{email} will no longer be able to log in. This cannot be undone.", { email: member.email })} action={t("Remove account")} danger busy={busy} onConfirm={remove} onClose={() => setAsking(null)} />
      )}
      {asking === "status" && (
        <Confirm title={active ? t("Deactivate {name}?", { name }) : t("Activate {name}?", { name })} text={active ? t("They are signed out and cannot log in until activated again.") : t("They will be able to log in.")} action={active ? t("Deactivate account") : t("Activate account")} danger={active} busy={busy} onConfirm={setStatus} onClose={() => setAsking(null)} />
      )}
      {asking === "discard" && (
        <Confirm title={t("Discard your changes?")} text={t("The changes to {name} have not been saved.", { name })} action={t("Discard")} danger onConfirm={onClose} onClose={() => setAsking(null)} />
      )}
    </>
  );
}
