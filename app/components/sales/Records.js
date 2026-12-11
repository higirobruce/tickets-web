"use client";
import { useEffect, useState } from "react";
import { api } from "@/app/lib/api";
import Loader from "@/app/components/Loader";
import Modal from "@/app/components/Modal";
import Pager from "@/app/components/Pager";
import RowList from "@/app/components/RowList";
import { useConfirm } from "@/app/components/Confirm";
import { SearchField } from "@/app/components/ListTools";
import usePage from "@/app/hooks/usePage";
import { msg } from "@/app/lib/i18n/core";
import { useT } from "@/app/lib/i18n/client";

const TOOLS_FROM = 8; // below this many rows, a table needs no search

/** The two lists kept here. Each field is [name, label, column heading, longest, placeholder, what to say when it is blank]. */
export const KINDS = [
  {
    path: "merchants",
    title: msg("Merchants"),
    add: msg("Add merchant"),
    edit: msg("Edit merchant"),
    del: msg("Delete merchant"),
    search: msg("Code or Name"),
    fields: [
      ["code", msg("Merchant code"), msg("Code"), 30, msg("e.g. 778899"), msg("Enter the merchant code.")],
      ["name", msg("Merchant name"), msg("Name"), 100, "", msg("Enter the merchant name.")],
    ],
    empty: msg("No merchants yet. Buyers can pay by merchant code once you add one."),
    emptyOwn: msg("No merchants yet. Add the merchant codes your buyers pay to for your events."),
    removal: (t, row) => t("Buyers can no longer pay to code {code} ({name}), and it is taken from its agents. Past payments keep it.", { code: row.code, name: row.name }),
    removing: msg("Buyers can no longer pay to this code."),
  },
  {
    path: "points-of-sale",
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
    emptyOwn: msg("No points of sale yet. Add the places where your tickets are sold."),
    removal: (t) => t("This cannot be undone."),
    removing: msg("For a place your agents no longer work from."),
  },
];

const agentsText = (n, t) => (n ? t.n(n, "{count} agent", "{count} agents") : t("No agents"));

/** Says an old record has no organiser yet, and what that means for buyers. */
export const NeedsOrganiser = ({ t }) => <span className="chip-warn !whitespace-normal" title={t("Buyers see it on every event until an organiser is chosen.")}>{t("Needs an organiser")}</span>;

/** The fields of a record, in a form whose buttons sit in the dialog's footer. */
function Fields({ kind, form, setForm, onSubmit, error, organisers, row }) {
  const t = useT();
  return (
    <form id="record-form" onSubmit={onSubmit} noValidate className="space-y-3">
      {organisers && (
        <div>
          <label htmlFor="record-organiser" className="label">{t("Organiser")}</label>
          <select id="record-organiser" className="input" value={form.organiser} onChange={(e) => setForm({ ...form, organiser: e.target.value })}>
            <option value="">{t("Choose an organiser")}</option>
            {organisers.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
          </select>
          <p className="mt-1.5 text-xs text-muted">{row && !row.organiser ? t("Buyers see it on every event until an organiser is chosen.") : t("Buyers see it on this organiser's events only.")}</p>
        </div>
      )}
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
function RecordDialog({ kind, base, row, organisers, onClose, onDone }) {
  const t = useT();
  const start = { ...Object.fromEntries(kind.fields.map(([key]) => [key, row?.[key] || ""])), organiser: row?.organiser || "" };
  const [form, setForm] = useState(start);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ask, asking] = useConfirm();
  const changed = Object.keys(start).some((key) => form[key] !== start[key]);
  const name = row ? row[kind.fields[0][0]] : "";
  const path = `${base}/${kind.path}`;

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
    if (organisers && !row && !form.organiser) return setError(t("Choose the organiser it is for."));
    if (row?.code && form.code.trim() !== row.code && (await ask({ title: t("Change code {from} to {to}?", { from: row.code, to: form.code.trim() }), text: t("Buyers are told to pay to the new code from now on. Check it is right: money sent to a wrong code does not reach you."), action: t("Change code"), back: t("Keep editing") })) === null) return;
    if (organisers && row?.organiser && form.organiser && form.organiser !== row.organiser && (await ask({ title: t("Give {name} to another organiser?", { name }), text: t("It stops showing on the first organiser's events and shows on the new one's."), action: t("Change organiser"), back: t("Keep editing") })) === null) return;
    // Agents who work there become the organiser's, with only the organiser's events: say who, before it happens.
    if (organisers && row && form.organiser && form.organiser !== row.organiser) {
      let moving;
      try {
        moving = (await api.put(`${path}/${row._id}?preview=1`, form)).agents || [];
      } catch (err) {
        return setError(`${err.message || err}`);
      }
      if (moving.length) {
        const organiser = organisers.find((o) => o._id === form.organiser)?.name || "";
        const list = moving.map((a) => (a.dropped ? t.n(a.dropped, "{name} (loses {count} event)", "{name} (loses {count} events)", { name: a.name }) : a.name)).join(", ");
        const title = t.n(moving.length, "{count} agent will move to {organiser}", "{count} agents will move to {organiser}", { organiser });
        const text = t("{list}. Agents keep only the events of the organiser they work for.", { list });
        if ((await ask({ title, text, action: t("Assign to {organiser}", { organiser }), back: t("Keep editing") })) === null) return;
      }
    }
    const saved = form[kind.fields[0][0]].trim();
    run(() => (row ? api.put(`${path}/${row._id}`, form) : api.post(path, form)), row ? t("Saved {name}.", { name: saved }) : t("Added {name}.", { name: saved }));
  }

  async function remove() {
    if ((await ask({ title: t("Delete {name}?", { name }), text: kind.removal(t, row), action: t(kind.del), back: t("Keep it"), danger: true })) === null) return;
    run(() => api.delete(`${path}/${row._id}`), t("Deleted {name}.", { name }));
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
        <Fields kind={kind} form={form} setForm={setForm} onSubmit={save} error={error} organisers={organisers} row={row} />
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

/** One list. `base` is "/admin" for the platform's, with an organiser on each; "/organiser" for an organiser's own. */
function Records({ kind, base, manages, organisers, only, onLoaded }) {
  const t = useT();
  const platform = base === "/admin";
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(null); // a row, or "new"
  const [text, setText] = useState("");
  const needle = text.trim().toLowerCase();
  const matching = (rows || []).filter((r) => (only === "none" ? !r.organiser : only ? r.organiser === only : true));
  const found = matching.filter((r) => !needle || [...kind.fields.map(([key]) => r[key]), r.organiserName].join(" ").toLowerCase().includes(needle));
  const page = usePage(found, 10, `${needle}|${only}`);
  const [first, second] = kind.fields.map(([key]) => key);

  const load = () => api.get(`${base}/${kind.path}`).then((list) => { setRows(list); onLoaded?.(kind.path, list); setError(null); }).catch((err) => setError(`${err.message || err}`));
  useEffect(() => {
    load();
  }, []);

  const open = (row) => { setNotice(null); setEditing(row); };
  const columns = [
    { head: t(kind.fields[1][2]), cell: (row) => <div className="break-words">{row[second]}</div> },
    ...(platform ? [{ head: t("Organiser"), cell: (row) => (row.organiser ? <span className="break-words">{row.organiserName || "—"}</span> : <NeedsOrganiser t={t} />) }] : []),
    { head: t("Agents"), cell: (row) => (row.agents ? <span className="tabular-nums">{agentsText(row.agents, t)}</span> : <span className="text-muted">{t("No agents")}</span>) },
  ];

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
          <SearchField id={`${first}-${kind.path}-search`} value={text} onChange={setText} placeholder={t(kind.search)} />
        </div>
      )}
      {rows && rows.length === 0 && <div className="card p-6 text-sm text-ink-soft">{t(platform ? kind.empty : kind.emptyOwn)}</div>}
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
              grid={platform ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.1fr)_7rem_1.5rem]" : "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_8rem_1.5rem]"}
              stack={platform ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2"}
              lead={{ head: t(kind.fields[0][2]), title: (row) => row[first] }}
              columns={columns}
            />
            <Pager {...page} onPage={page.setPage} />
          </>
        )
      )}
      {editing && (
        <RecordDialog kind={kind} base={base} organisers={platform ? organisers : null} row={editing === "new" ? null : editing} onClose={() => setEditing(null)} onDone={async (message) => { await load(); setEditing(null); setNotice(message); }} />
      )}
    </section>
  );
}

/**
 * The merchant codes and points of sale: all of them with their organisers for the platform (with a way to find the
 * ones that still need an organiser), or an organiser's own.
 */
export default function Sales({ base, manages }) {
  const t = useT();
  const platform = base === "/admin";
  const [organisers, setOrganisers] = useState(null);
  const [only, setOnly] = useState("");
  const [lists, setLists] = useState({});

  useEffect(() => {
    if (platform) api.get("/admin/sales-organisers").then(setOrganisers).catch(() => setOrganisers([]));
  }, [platform]);

  const unassigned = Object.values(lists).flat().filter((r) => !r.organiser).length;

  return (
    <div className="space-y-8">
      {platform && unassigned > 0 && (
        <div role="status" className="notice-warn flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-72">
            {t.n(unassigned, "{count} item has no organiser yet. Until one is chosen, buyers see it on every event.", "{count} items have no organiser yet. Until one is chosen, buyers see them on every event.")}
          </p>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setOnly(only === "none" ? "" : "none")}>{only === "none" ? t("Show all") : t("Show only these")}</button>
        </div>
      )}
      {platform && organisers && organisers.length > 0 && (
        <div className="flex max-w-xs flex-col">
          <label htmlFor="sales-organiser" className="label">{t("Organiser")}</label>
          <select id="sales-organiser" className="input" value={only} onChange={(e) => setOnly(e.target.value)}>
            <option value="">{t("All organisers")}</option>
            <option value="none">{t("Needs an organiser")}</option>
            {organisers.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
          </select>
        </div>
      )}
      {KINDS.map((kind) => (
        <Records key={kind.path} kind={kind} base={base} manages={manages} organisers={organisers} only={only} onLoaded={(path, list) => setLists((was) => ({ ...was, [path]: list }))} />
      ))}
    </div>
  );
}
