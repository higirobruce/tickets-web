"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { getSession } from "@/app/lib/session";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import Modal from "@/app/components/Modal";
import Pager from "@/app/components/Pager";
import RowList from "@/app/components/RowList";
import { useConfirm } from "@/app/components/Confirm";
import { SearchField } from "@/app/components/ListTools";
import usePage from "@/app/hooks/usePage";

const TOOLS_FROM = 8; // below this many rows, a table needs no search

/** The two lists an admin keeps here. Each field is [name, label, column heading, longest, placeholder]. */
const KINDS = [
  {
    path: "/admin/merchants",
    title: "Merchants",
    one: "merchant",
    fields: [
      ["code", "Merchant code", "Code", 30, "e.g. 778899"],
      ["name", "Merchant name", "Name", 100, ""],
    ],
    empty: "No merchants yet. Buyers can pay by merchant code once you add one.",
    removal: (row) => `Buyers can no longer pay to code ${row.code} (${row.name}), and it is taken from its agents. Past payments keep it.`,
    removing: "Buyers can no longer pay to this code.",
  },
  {
    path: "/admin/points-of-sale",
    title: "Points of sale",
    one: "point of sale",
    fields: [
      ["name", "Point of sale name", "Name", 100, "e.g. Zanzi Bar"],
      ["address", "Address", "Address", 200, "e.g. Bujumbura, Avenue 18, Kabezi"],
    ],
    empty: "No points of sale yet. Add the places your agents work from.",
    removal: () => "This cannot be undone.",
    removing: "For a place your agents no longer work from.",
  },
];

const agentsText = (n) => (n ? `${n} agent${n === 1 ? "" : "s"}` : "No agents");

/** The two or three fields of a record, in a form whose buttons sit in the dialog's footer. */
function Fields({ kind, form, setForm, onSubmit, error }) {
  return (
    <form id="record-form" onSubmit={onSubmit} noValidate className="space-y-3">
      {kind.fields.map(([key, label, , longest, placeholder]) => (
        <div key={key}>
          <label htmlFor={`record-${key}`} className="label">{label}</label>
          <input id={`record-${key}`} className="input" autoComplete="off" maxLength={longest} placeholder={placeholder} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
        </div>
      ))}
      {error && <div role="alert" className="notice-bad">{error}</div>}
    </form>
  );
}

/** Adds a record in a dialog; opens an existing one in a panel beside the list, with deleting at the bottom. */
function RecordDialog({ kind, row, onClose, onDone }) {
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
    if (blank) return setError(`Enter the ${blank[1].toLowerCase()}.`);
    if (row?.code && form.code.trim() !== row.code && (await ask({ title: `Change code ${row.code} to ${form.code.trim()}?`, text: "Buyers are told to pay to the new code from now on. Check it is right: money sent to a wrong code does not reach you.", action: "Change code", back: "Keep editing" })) === null) return;
    run(() => (row ? api.put(`${kind.path}/${row._id}`, form) : api.post(kind.path, form)), `${row ? "Saved" : "Added"} ${form[kind.fields[0][0]].trim()}.`);
  }

  async function remove() {
    if ((await ask({ title: `Delete ${name}?`, text: kind.removal(row), action: `Delete ${kind.one}`, back: "Keep it", danger: true })) === null) return;
    run(() => api.delete(`${kind.path}/${row._id}`), `Deleted ${name}.`);
  }

  async function leave() {
    if (changed && (await ask({ title: "Discard your changes?", text: "What you have typed will be lost.", action: "Discard", back: "Keep editing", danger: true })) === null) return;
    onClose();
  }

  return (
    <>
      <Modal
        side={Boolean(row)}
        title={`${row ? "Edit" : "Add"} ${kind.one}`}
        subtitle={row ? `${name} · ${agentsText(row.agents)}` : undefined}
        onClose={leave}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={leave}>Cancel</button>
            <button type="submit" form="record-form" className="btn-primary" disabled={busy || (Boolean(row) && !changed)}>{busy ? "Working..." : row ? "Save changes" : `Add ${kind.one}`}</button>
          </>
        }
      >
        <Fields kind={kind} form={form} setForm={setForm} onSubmit={save} error={error} />
        {row && (
          <section aria-label="Delete" className="flex flex-wrap items-center justify-between gap-3 border-t border-hair pt-5">
            <p className="min-w-0 flex-1 basis-52 text-xs text-muted">{kind.removing}</p>
            <button type="button" className="btn-ghost btn-sm !text-bad !ring-bad/40 hover:!bg-bad-soft" disabled={busy} onClick={remove}>Delete {kind.one}</button>
          </section>
        )}
      </Modal>
      {asking}
    </>
  );
}

function Records({ kind }) {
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
    <section aria-label={kind.title} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{kind.title}</h2>
        <button type="button" className="btn-primary btn-sm" onClick={() => open("new")}>Add {kind.one}</button>
      </div>
      {notice && <div role="status" className="notice-ok">{notice}</div>}
      {error && <div role="alert" className="notice-bad">{error}</div>}
      {!rows && !error && <Loader />}
      {rows && rows.length >= TOOLS_FROM && (
        <div className="flex">
          <SearchField id={`${first}-${kind.title}-search`} value={text} onChange={setText} placeholder={kind.fields.map(([, , heading]) => heading).join(" or ")} />
        </div>
      )}
      {rows && rows.length === 0 && <div className="card p-6 text-sm text-ink-soft">{kind.empty}</div>}
      {rows && rows.length > 0 && (
        found.length === 0 ? (
          <div className="card p-6 text-sm text-ink-soft">Nothing here matches.</div>
        ) : (
          <>
            <RowList
              rows={page.rows}
              nameOf={(row) => row[first]}
              openLabel={(row) => `Manage ${row[first]}`}
              onOpen={open}
              grid="lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_8rem_1.5rem]"
              stack="grid-cols-1 sm:grid-cols-2"
              lead={{ head: kind.fields[0][2], title: (row) => row[first] }}
              columns={[
                { head: kind.fields[1][2], cell: (row) => <div className="break-words">{row[second]}</div> },
                { head: "Agents", cell: (row) => (row.agents ? <span className="tabular-nums">{agentsText(row.agents)}</span> : <span className="text-muted">No agents</span>) },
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
  const [user, setUser] = useState(undefined);
  useEffect(() => setUser(getSession()?.user || null), []);

  if (user === undefined) return null;
  if (user?.role !== "admin") {
    return (
      <Message title="Admins only" text="Merchants and points of sale are managed by platform admins.">
        <Link href={user ? "/organiser" : "/admin"} className="btn-primary">{user ? "My events" : "Log in"}</Link>
      </Message>
    );
  }
  return (
    <main className="page py-9 space-y-8">
      <div className="space-y-1">
        <h1 className="page-title">Merchants</h1>
        <p className="text-sm text-ink-soft">
          The merchant codes buyers pay to, and the points of sale your agents work at. Give them to agents on the <Link href="/organiser/staff" className="link">Team</Link> page.
        </p>
      </div>
      {KINDS.map((kind) => <Records key={kind.path} kind={kind} />)}
    </main>
  );
}
