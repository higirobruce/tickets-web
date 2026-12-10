"use client";
import { useState } from "react";
import { api } from "@/app/lib/api";
import { validEmail } from "@/app/lib/email";
import Modal from "@/app/components/Modal";
import Confirm, { useConfirm } from "@/app/components/Confirm";
import Pager from "@/app/components/Pager";
import RowList from "@/app/components/RowList";
import usePage from "@/app/hooks/usePage";
import { summary } from "@/app/lib/rights";
import { msg } from "@/app/lib/i18n/core";
import { useT } from "@/app/lib/i18n/client";
import Avatar from "./Avatar";
import RightsEditor from "./RightsEditor";
import SetPassword from "./SetPassword";

const CHIPS = 3;

/**
 * Two kinds of people with chosen rights share these screens: the platform's own, whom full admins add, and an
 * organiser's own, whom the organiser adds for their events. An organiser cannot set a member's password.
 */
const SCOPES = {
  platform: {
    list: "/admin/platform-users",
    status: (id) => `/admin/users/${id}/status`,
    password: true,
    kind: msg("Platform user"),
    add: msg("Add a platform user"),
    addShort: msg("Add platform user"),
    none: msg("No platform users yet"),
    noneText: msg("Add people who work with you, and choose what each may see and do."),
  },
  member: {
    list: "/organiser/users",
    status: (id) => `/organiser/users/${id}/status`,
    password: false,
    kind: msg("User"),
    add: msg("Add a user"),
    addShort: msg("Add user"),
    none: msg("No users yet"),
    noneText: msg("Add people who help you run your events, and choose what each may see and do."),
  },
};
const nameOf = (person) => [person.firstName, person.lastName].filter(Boolean).join(" ") || person.email;

function Chips({ person, scope }) {
  const t = useT();
  const held = summary(t, person.rights, scope);
  const more = held.length - CHIPS;
  if (!held.length) return <span className="chip-warn !whitespace-normal">{t("No access to anything")}</span>;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {held.slice(0, CHIPS).map((text) => <span key={text} className="chip-muted !whitespace-normal">{text}</span>)}
      {more > 0 && <span className="text-xs text-muted" title={held.slice(CHIPS).join(", ")}>{t.n(more, "and {count} more", "and {count} more")}</span>}
    </div>
  );
}

/** The name and email, shared by adding and editing. */
function Details({ form, setForm }) {
  const t = useT();
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor="platform-first" className="label">{t("First name")}</label><input id="platform-first" className="input" autoComplete="off" maxLength={100} value={form.firstName} onChange={set("firstName")} /></div>
        <div><label htmlFor="platform-last" className="label">{t("Last name")}</label><input id="platform-last" className="input" autoComplete="off" maxLength={100} value={form.lastName} onChange={set("lastName")} /></div>
      </div>
      <div><label htmlFor="platform-email" className="label">{t("Email (their username)")}</label><input id="platform-email" type="email" className="input" autoComplete="off" value={form.email} onChange={set("email")} /></div>
    </div>
  );
}

function problem(t, form) {
  if (!form.firstName.trim()) return t("Enter the first name.");
  if (!validEmail(form.email)) return t("Enter a valid email address.");
  if (!form.rights.length) return t("Choose at least one thing they may see or do.");
  return null;
}

const EMPTY = { firstName: "", lastName: "", email: "", rights: [] };

/** The invitation is written in the language of the page it is sent from, chosen or not. */
const asShown = (t) => ({ headers: { "X-Language": t.lang } });

/** Adds someone: who they are and what they may do. They choose their own password from the email. */
function AddPlatformUser({ scope, onAdded, onClose }) {
  const t = useT();
  const kind = SCOPES[scope];
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const typed = Boolean(form.firstName || form.lastName || form.email || form.rights.length);
  const leave = () => (typed ? setLeaving(true) : onClose());

  async function submit(e) {
    e.preventDefault();
    const wrong = problem(t, form);
    setError(wrong);
    if (wrong) return;
    setSaving(true);
    try {
      const made = await api.post(kind.list, form, asShown(t));
      await onAdded(made.sent
        ? t("{name} has been added. An email to {email} lets them choose a password.", { name: made.firstName, email: made.email })
        : t("{name} has been added, but the email could not be sent. Open their name to send it again.", { name: made.firstName }));
    } catch (err) {
      setError(`${err.message || err}`);
      setSaving(false);
    }
  }

  return (
    <>
      <Modal
        title={t(kind.add)}
        subtitle={t("They get an email to choose their own password.")}
        onClose={leave}
        wide
        footer={
          <>
            {error && <div role="alert" className="notice-bad w-full">{error}</div>}
            <button type="button" className="btn-ghost mr-auto" onClick={leave}>{t("Cancel")}</button>
            <button type="submit" form="add-platform-user" className="btn-primary" disabled={saving}>{saving ? t("Adding...") : t("Add and send invitation")}</button>
          </>
        }
      >
        <form id="add-platform-user" aria-label={t(kind.add)} noValidate onSubmit={submit} className="space-y-5">
          <Details form={form} setForm={setForm} />
          <RightsEditor kind={scope} value={form.rights} onChange={(rights) => setForm((was) => ({ ...was, rights }))} />
        </form>
      </Modal>
      {leaving && <Confirm title={t("Discard this person?")} text={t("What you have typed will be lost.")} action={t("Discard")} danger onConfirm={onClose} onClose={() => setLeaving(false)} />}
    </>
  );
}

/** One platform user beside the list: their details, what they may do, and their account. */
function PlatformPanel({ scope, person, onSaved, onClose }) {
  const t = useT();
  const kind = SCOPES[scope];
  const start = { firstName: person.firstName || "", lastName: person.lastName || "", email: person.email, rights: person.rights };
  const [form, setForm] = useState(start);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ask, asking] = useConfirm();
  const active = person.status !== "deactivated";
  const name = nameOf(person);
  const emailChanged = form.email.trim().toLowerCase() !== person.email;
  const changed = ["firstName", "lastName"].some((key) => form[key] !== start[key]) || emailChanged || [...form.rights].sort().join() !== [...start.rights].sort().join();

  async function run(request) {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await request();
    } catch (err) {
      setError(`${err.message || err}`);
    } finally {
      setBusy(false);
    }
  }

  async function save(e) {
    e.preventDefault();
    const wrong = problem(t, form);
    setError(wrong);
    if (wrong) return;
    if (emailChanged && (await ask({ title: t("Change their login to {email}?", { email: form.email.trim() }), text: t("They log in with the new email from now on. Their password stays the same."), action: t("Change email"), back: t("Keep editing") })) === null) return;
    run(async () => {
      await api.put(`${kind.list}/${person._id}`, form, asShown(t));
      await onSaved(t("Saved changes for {name}.", { name: form.firstName.trim() }), true);
    });
  }

  async function setStatus() {
    const question = active
      ? { title: t("Deactivate {name}?", { name }), text: t("They are signed out and cannot log in until activated again."), action: t("Deactivate account"), danger: true }
      : { title: t("Activate {name}?", { name }), text: t("They will be able to log in."), action: t("Activate account") };
    if ((await ask(question)) === null) return;
    run(async () => {
      await api.put(kind.status(person._id), { status: active ? "deactivated" : "active" });
      await onSaved(active ? t("{name} is deactivated.", { name }) : t("{name} is active again.", { name }), false);
    });
  }

  const invite = () => run(async () => {
    const { sent } = await api.post(`${kind.list}/${person._id}/invite`, undefined, asShown(t));
    if (sent) setNote(t("A new invitation is on its way to {email}.", { email: person.email }));
    else setError(t("The email could not be sent. Try again."));
  });

  async function leave() {
    if (changed && (await ask({ title: t("Discard your changes?"), text: t("The changes to {name} have not been saved.", { name }), action: t("Discard"), back: t("Keep editing"), danger: true })) === null) return;
    onClose();
  }

  return (
    <>
      <Modal
        side
        title={name}
        subtitle={person.email}
        media={<Avatar member={person} />}
        onClose={leave}
        footer={
          <>
            {error && <div role="alert" className="notice-bad w-full">{error}</div>}
            <button type="button" className="btn-ghost" onClick={leave}>{t("Cancel")}</button>
            <button type="submit" form="platform-user" className="btn-primary" disabled={busy || !changed}>{busy ? t("Saving...") : t("Save changes")}</button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="chip-muted">{t(kind.kind)}</span>
          <span className={active ? "chip-ok" : "chip-bad"}>{active ? t("Active") : t("Deactivated")}</span>
          {person.invitePending && <span className="chip-warn">{t("Invitation not accepted yet")}</span>}
        </div>
        {person.changed && <p className="text-xs text-muted">{t("Access last changed {date} by {name}", { date: t.date(person.changed.at, "D MMM YYYY, HH:mm"), name: person.changed.by })}</p>}
        <form id="platform-user" onSubmit={save} noValidate className="space-y-5 border-b border-hair pb-6 pt-1">
          <Details form={form} setForm={setForm} />
          {emailChanged && <p role="status" className="notice-warn">{t("They will log in with the new email from now on. Their password stays the same.")}</p>}
          <RightsEditor kind={scope} value={form.rights} onChange={(rights) => setForm((was) => ({ ...was, rights }))} />
        </form>
        <section aria-label={t("Account")} className="space-y-3">
          <h3 className="font-semibold text-[15px]">{t("Account")}</h3>
          {person.invitePending && active && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="min-w-0 flex-1 basis-52 text-xs text-muted">{t("The link in the email works for 48 hours.")}</p>
              <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={invite}>{t("Send invitation again")}</button>
            </div>
          )}
          {note && <div role="status" className="notice-ok">{note}</div>}
          {kind.password && <SetPassword path={`/users/${person._id}/password`} name={name} />}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 basis-52 text-xs text-muted">{active ? t("Signs them out and stops them logging in.") : t("Lets them log in again.")}</p>
            <button type="button" className={active ? "btn-ghost btn-sm !text-bad !ring-bad/40 hover:!bg-bad-soft" : "btn-primary btn-sm"} disabled={busy} onClick={setStatus}>{active ? t("Deactivate") : t("Activate")}</button>
          </div>
        </section>
      </Modal>
      {asking}
    </>
  );
}

/**
 * The platform's own people and what each may see and do. Only full admins get this. `people` is loaded by
 * the Team page, which also opens the form for adding one.
 */
export default function PlatformUsers({ scope = "platform", people, adding, onAdd, onCloseAdd, onChanged, onNotice }) {
  const t = useT();
  const kind = SCOPES[scope];
  const [openId, setOpenId] = useState(null);
  const page = usePage(people, 10, scope);
  const opened = people.find((p) => p._id === openId);

  return (
    <>
      {people.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
          <div className="font-semibold">{t(kind.none)}</div>
          <p className="max-w-sm text-sm text-ink-soft">{t(kind.noneText)}</p>
          <button type="button" className="btn-primary" onClick={onAdd}>{t(kind.addShort)}</button>
        </div>
      ) : (
        <>
          <RowList
            rows={page.rows}
            nameOf={(p) => p.email}
            openLabel={(p) => t("Manage {name}", { name: nameOf(p) })}
            onOpen={(p) => { onNotice(null); setOpenId(p._id); }}
            grid="lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.7fr)_minmax(0,0.9fr)_1.5rem]"
            stack="grid-cols-1 sm:grid-cols-2"
            lead={{
              head: t("Person"),
              media: (p) => <Avatar member={p} />,
              title: nameOf,
              under: (p) => (
                <>
                  <div className="truncate text-xs text-muted" title={p.email}>{p.email}</div>
                  {p.status === "deactivated" ? <span className="chip-bad mt-1">{t("Deactivated")}</span> : p.invitePending && <span className="chip-warn mt-1 !whitespace-normal">{t("Invitation not accepted yet")}</span>}
                </>
              ),
            }}
            columns={[
              { head: t("Access"), cell: (p) => <Chips person={p} scope={scope} /> },
              { head: t("Access changed"), cell: (p) => (p.changed ? <><div>{t.date(p.changed.at, "D MMM YYYY")}</div><div className="truncate text-xs text-muted">{p.changed.by}</div></> : "—") },
            ]}
          />
          <Pager {...page} onPage={page.setPage} />
        </>
      )}
      {adding && <AddPlatformUser scope={scope} onClose={onCloseAdd} onAdded={async (message) => { await onChanged(); onCloseAdd(); onNotice(message); }} />}
      {opened && (
        <PlatformPanel
          scope={scope}
          key={opened._id}
          person={opened}
          onClose={() => setOpenId(null)}
          onSaved={async (message, close) => { await onChanged(); onNotice(message); if (close) setOpenId(null); }}
        />
      )}
    </>
  );
}
