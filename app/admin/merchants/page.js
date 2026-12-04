"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { getSession } from "@/app/lib/session";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import Modal from "@/app/components/Modal";
import Pager from "@/app/components/Pager";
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
    removal: (row) => `Delete merchant ${row.code} (${row.name})? Buyers can no longer pay to this code, and it is taken from its agents. Past payments keep it.`,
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
    removal: (row) => `Delete ${row.name}?`,
  },
];

function RecordForm({ kind, row, onClose, onSaved }) {
  const [form, setForm] = useState(() => Object.fromEntries(kind.fields.map(([key]) => [key, row?.[key] || ""])));
  const [state, setState] = useState({ busy: false, error: null });

  async function save(e) {
    e.preventDefault();
    const blank = kind.fields.find(([key]) => !form[key].trim());
    if (blank) return setState({ busy: false, error: `Enter the ${blank[1].toLowerCase()}.` });
    setState({ busy: true, error: null });
    try {
      await (row ? api.put(`${kind.path}/${row._id}`, form) : api.post(kind.path, form));
      onSaved();
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}` });
    }
  }

  return (
    <Modal title={`${row ? "Edit" : "Add"} ${kind.one}`} onClose={onClose}>
      <form onSubmit={save} noValidate className="space-y-3">
        {kind.fields.map(([key, label, , longest, placeholder]) => (
          <div key={key}>
            <label htmlFor={`record-${key}`} className="label">{label}</label>
            <input id={`record-${key}`} className="input" autoComplete="off" maxLength={longest} placeholder={placeholder} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
          </div>
        ))}
        {state.error && <div role="alert" className="notice-bad">{state.error}</div>}
        <div className="flex gap-2">
          <button type="submit" className="btn-primary btn-sm" disabled={state.busy}>{state.busy ? "Saving..." : "Save"}</button>
          <button type="button" className="btn-ghost btn-sm" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}

function Records({ kind }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // a row, or "new"
  const [text, setText] = useState("");
  const needle = text.trim().toLowerCase();
  const found = (rows || []).filter((r) => !needle || kind.fields.map(([key]) => r[key]).join(" ").toLowerCase().includes(needle));
  const page = usePage(found, 10, needle);
  const first = kind.fields[0][0];

  const load = () => api.get(kind.path).then(setRows).catch((err) => setError(`${err.message || err}`));
  useEffect(() => {
    load();
  }, []);

  async function remove(row) {
    if (!window.confirm(kind.removal(row))) return;
    setError(null);
    try {
      await api.delete(`${kind.path}/${row._id}`);
    } catch (err) {
      setError(`${err.message || err}`);
    }
    await load();
  }

  return (
    <section aria-label={kind.title} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{kind.title}</h2>
        <button type="button" className="btn-primary btn-sm" onClick={() => { setError(null); setEditing("new"); }}>Add {kind.one}</button>
      </div>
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
            <div className="card overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    {kind.fields.map(([key, , heading]) => <th key={key}>{heading}</th>)}
                    <th className="num">Agents</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {page.rows.map((row) => (
                    <tr key={row._id}>
                      {kind.fields.map(([key], i) => <td key={key} className={i === 0 ? "font-medium break-words" : "break-words"}>{row[key]}</td>)}
                      <td className="num">{row.agents}</td>
                      <td className="nowrap">
                        <div className="flex justify-end gap-2">
                          <button type="button" className="btn-ghost btn-sm" aria-label={`Edit ${row[first]}`} onClick={() => { setError(null); setEditing(row); }}>Edit</button>
                          <button type="button" className="btn-ghost btn-sm" aria-label={`Delete ${row[first]}`} onClick={() => remove(row)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager {...page} onPage={page.setPage} />
          </>
        )
      )}
      {editing && (
        <RecordForm kind={kind} row={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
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
