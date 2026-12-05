"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import NoAccess from "@/app/components/NoAccess";
import useUser from "@/app/hooks/useUser";
import { can, isPlatform } from "@/app/lib/rights";
import Modal from "@/app/components/Modal";
import Pager from "@/app/components/Pager";
import RowList from "@/app/components/RowList";
import { useConfirm } from "@/app/components/Confirm";
import { SearchField } from "@/app/components/ListTools";
import usePage from "@/app/hooks/usePage";
import { msg } from "@/app/lib/i18n/core";
import { useT } from "@/app/lib/i18n/client";

const TOOLS_FROM = 8; // below this many rows, a table needs no search

/** The two lists an admin keeps here. Each field is [name, label, column heading, longest, placeholder]. */
const KINDS = [
  {
    path: "/admin/merchants",
    title: msg("Merchants"),
    add: msg("Add merchant"),
    edit: msg("Edit merchant"),
    del: msg("Delete merchant"),
    search: msg("Code or Name"),
    fields: [
      // [name, label, column heading, longest, placeholder, what to say when it is blank]
      ["code", msg("Merchant code"), msg("Code"), 30, msg("e.g. 778899"), msg("Enter the merchant code.")],
      ["name", msg("Merchant name"), msg("Name"), 100, "", msg("Enter the merchant name.")],
    ],
    empty: msg("No merchants yet. Buyers can pay by merchant code once you add one."),
    removal: (t, row) => t("Buyers can no longer pay to code {code} ({name}), and it is taken from its agents. Past payments keep it.", { code: row.code, name: row.name }),
    removing: msg("Buyers can no longer pay to this code."),
  },
  {
    path: "/admin/points-of-sale",
    title: msg("Points of sale"),
    add: msg("Add point of sale"),
    edit: msg("Edit point of sale"),
    del: msg("Delete point of sale"),
    search: msg("Name or Address"),
    fields: [
      ["name", msg("Point of sale name"), msg("Name"), 100, msg("e.g. Zanzi Bar"), msg("Enter the point of sale name.")],
      ["address", msg("Address"), msg("Address"), 200, msg("e.g. Bujumbura, Avenue 18, Kabezi"), msg("Enter the address.")],
    ],
    empty: msg("No points of sale yet. Add the places your agents work from."),
    removal: (t) => t("This cannot be undone."),
    removing: msg("For a place your agents no longer work from."),
  },
];

const agentsText = (n, t) => (n ? t.n(n, "{count} agent", "{count} agents") : t("No agents"));

/** The two or three fields of a record, in a form whose buttons sit in the dialog's footer. */
function Fields({ kind, form, setForm, onSubmit, error }) {
  const t = useT();
  return (
    <form id="record-form" onSubmit={onSubmit} noValidate className="space-y-3">
      {kind.fields.map(([key, label, , longest, placeholder]) => (
        <div key={key}>
          <label htmlFor={`record-${key}`} className="label">{t(label)}</label>
          <input id={`record-${key}`} className="input" autoComplete="off" maxLength={longest} placeholder={placeholder ? t(placeholder) : ""} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
        </div>
      ))}
      {error && <div role="alert" className="notice-bad">{error}</div>}
    </form>
  );
}

/** Adds a record in a dialog; opens an existing one in a panel beside the list, with deleting at the bottom. */
function RecordDialog({ kind, row, onClose, onDone }) {
  const t = useT();
  const start = Object.fromEntries(kind.fields.map(([key]) => [key, row?.[key] || ""]));
  const [form, setForm] = useState(start);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ask, asking] = useConfirm();
  const changed = kind.fields.some(([key]) => form[key] !== start[key]);
  const name = row ? row[kind.fields[0][0]] : "";

  async function run(request, message) {
    setBusy(true);
    setError(null);
    try {
      await request();
      await onDone(message);
    } catch (err) {
      setError(`${err.message || err}`);
      setBusy(false);
    }
  }

  async function save(e) {
    e.preventDefault();
    const blank = kind.fields.find(([key]) => !form[key].trim());
    if (blank) return setError(t(blank[5]));
    if (row?.code && form.code.trim() !== row.code && (await ask({ title: t("Change code {from} to {to}?", { from: row.code, to: form.code.trim() }), text: t("Buyers are told to pay to the new code from now on. Check it is right: money sent to a wrong code does not reach you."), action: t("Change code"), back: t("Keep editing") })) === null) return;
    const saved = form[kind.fields[0][0]].trim();
    run(() => (row ? api.put(`${kind.path}/${row._id}`, form) : api.post(kind.path, form)), row ? t("Saved {name}.", { name: saved }) : t("Added {name}.", { name: saved }));
  }

  async function remove() {
    if ((await ask({ title: t("Delete {name}?", { name }), text: kind.removal(t, row), action: t(kind.del), back: t("Keep it"), danger: true })) === null) return;
    run(() => api.delete(`${kind.path}/${row._id}`), t("Deleted {name}.", { name }));
  }

  async function leave() {
    if (changed && (await ask({ title: t("Discard your changes?"), text: t("What you have typed will be lost."), action: t("Discard"), back: t("Keep editing"), danger: true })) === null) return;
    onClose();
  }

  return (
    <>
      <Modal
        side={Boolean(row)}
        title={t(row ? kind.edit : kind.add)}
        subtitle={row ? `${name} · ${agentsText(row.agents, t)}` : undefined}
        onClose={leave}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={leave}>{t("Cancel")}</button>
            <button type="submit" form="record-form" className="btn-primary" disabled={busy || (Boolean(row) && !changed)}>{busy ? t("Working...") : row ? t("Save changes") : t(kind.add)}</button>
          </>
        }
      >
        <Fields kind={kind} form={form} setForm={setForm} onSubmit={save} error={error} />
        {row && (
          <section aria-label={t("Delete")} className="flex flex-wrap items-center justify-between gap-3 border-t border-hair pt-5">
            <p className="min-w-0 flex-1 basis-52 text-xs text-muted">{t(kind.removing)}</p>
            <button type="button" className="btn-ghost btn-sm !text-bad !ring-bad/40 hover:!bg-bad-soft" disabled={busy} onClick={remove}>{t(kind.del)}</button>
          </section>
        )}
      </Modal>
      {asking}
    </>
  );
}

function Records({ kind, manages }) {
  const t = useT();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(null); // a row, or "new"
  const [text, setText] = useState("");
  const needle = text.trim().toLowerCase();
  const found = (rows || []).filter((r) => !needle || kind.fields.map(([key]) => r[key]).join(" ").toLowerCase().includes(needle));
  const page = usePage(found, 10, needle);
  const [first, second] = kind.fields.map(([key]) => key);

  const load = () => api.get(kind.path).then((list) => { setRows(list); setError(null); }).catch((err) => setError(`${err.message || err}`));
  useEffect(() => {
    load();
  }, []);

  const open = (row) => { setNotice(null); setEditing(row); };

  return (
    <section aria-label={t(kind.title)} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{t(kind.title)}</h2>
        {manages && <button type="button" className="btn-primary btn-sm" onClick={() => open("new")}>{t(kind.add)}</button>}
      </div>
      {notice && <div role="status" className="notice-ok">{notice}</div>}
      {error && <div role="alert" className="notice-bad">{error}</div>}
      {!rows && !error && <Loader />}
      {rows && rows.length >= TOOLS_FROM && (
        <div className="flex">
          <SearchField id={`${first}-${kind.title}-search`} value={text} onChange={setText} placeholder={t(kind.search)} />
        </div>
      )}
      {rows && rows.length === 0 && <div className="card p-6 text-sm text-ink-soft">{t(kind.empty)}</div>}
      {rows && rows.length > 0 && (
        found.length === 0 ? (
          <div className="card p-6 text-sm text-ink-soft">{t("Nothing here matches.")}</div>
        ) : (
          <>
            <RowList
              rows={page.rows}
              nameOf={(row) => row[first]}
              openLabel={(row) => t("Manage {name}", { name: row[first] })}
              onOpen={manages ? open : undefined}
              grid="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_8rem_1.5rem]"
              stack="grid-cols-1 sm:grid-cols-2"
              lead={{ head: t(kind.fields[0][2]), title: (row) => row[first] }}
              columns={[
                { head: t(kind.fields[1][2]), cell: (row) => <div className="break-words">{row[second]}</div> },
                { head: t("Agents"), cell: (row) => (row.agents ? <span className="tabular-nums">{agentsText(row.agents, t)}</span> : <span className="text-muted">{t("No agents")}</span>) },
              ]}
            />
            <Pager {...page} onPage={page.setPage} />
          </>
        )
      )}
      {editing && (
        <RecordDialog kind={kind} row={editing === "new" ? null : editing} onClose={() => setEditing(null)} onDone={async (message) => { await load(); setEditing(null); setNotice(message); }} />
      )}
    </section>
  );
}

/** Where the platform admin keeps the merchant codes buyers pay to and the points of sale agents work at. */
export default function MerchantsPage() {
  const t = useT();
  const user = useUser();

  if (user === undefined) return null;
  if (user?.role === "platform" && !can(user, "merchants.view")) return <NoAccess user={user} />;
  if (!isPlatform(user)) {
    return (
      <Message title={t("Admins only")} text={t("Merchants and points of sale are managed by platform admins.")}>
        <Link href={user ? "/organiser" : "/admin"} className="btn-primary">{user ? t("My events") : t("Log in")}</Link>
      </Message>
    );
  }
  return (
    <main className="page py-9 space-y-8">
      <div className="space-y-1">
        <h1 className="page-title">{t("Merchants")}</h1>
        <p className="text-sm text-ink-soft">
          {can(user, "team.view")
            ? t("The merchant codes buyers pay to, and the points of sale your agents work at. Give them to agents on the {page} page.", { page: <Link href="/organiser/staff" className="link">{t("Team")}</Link> })
            : t("The merchant codes buyers pay to, and the points of sale your agents work at.")}
        </p>
      </div>
      {KINDS.map((kind) => <Records key={kind.path} kind={kind} manages={can(user, "merchants.manage")} />)}
    </main>
  );
}
