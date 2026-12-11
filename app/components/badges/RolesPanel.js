"use client";
import { useEffect, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, ChevronDownIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { api } from "../../lib/api";
import Modal from "../Modal";
import { useConfirm } from "../Confirm";
import { ROLE_COLOR_NAMES, inkFor, zonesFromTyped, zonesShown } from "../../lib/badges";
import { useT } from "../../lib/i18n/client";

let drafts = 0;

/** A role of the event as a row to edit: what is typed, not yet what the server keeps. */
const rowOf = (role, t) => ({ id: role.key, key: role.key, label: t(role.label), code: role.code, color: role.color, zones: zonesShown(role.zones, t), name: role.label });
const newRow = (color) => ({ id: `new-${++drafts}`, label: "", code: "", color, zones: "" });

/** How a badge of the role will look: its band and the zones it opens. */
function Preview({ row, t }) {
  const zones = zonesFromTyped(row.zones, t);
  return (
    <div className="overflow-hidden rounded-[var(--radius-control)] ring-1 ring-line" aria-hidden="true">
      <div className="px-3 py-1.5 text-xs font-bold uppercase tracking-wide" style={{ background: row.color, color: inkFor(row.color) }}>
        {row.label || t("New role")}
      </div>
      <div className="bg-surface px-3 py-1.5 text-xs text-ink-soft">{zones.length ? zones.join(" · ") : t("No zones")}</div>
    </div>
  );
}

/**
 * The event's roles, one compact row each that opens to edit: a name, a colour, the letters in staff IDs and
 * the zones its badge opens. A role with badges keeps its code and cannot be removed. Roles can also be
 * brought in from another of the organiser's events.
 */
export default function RolesPanel({ event, setup, onSaved, onClose }) {
  const t = useT();
  const colors = setup.limits.colors;
  const [rows, setRows] = useState(() => setup.roles.map((r) => rowOf(r, t)));
  const [open, setOpen] = useState(() => new Set());
  const [state, setState] = useState({ busy: false, error: null });
  const [others, setOthers] = useState([]);
  const [copying, setCopying] = useState(false);
  const [from, setFrom] = useState("");
  const [ask, asking] = useConfirm();
  const [start] = useState(rows);
  const changed = JSON.stringify(rows) !== JSON.stringify(start);
  const held = (key) => (setup.counts[key]?.active || 0) + (setup.counts[key]?.revoked || 0);

  useEffect(() => {
    api.get("/events/mine").then((list) => setOthers(list.filter((e) => e.slug !== event && e._id !== event))).catch(() => setOthers([]));
  }, [event]);

  const edit = (id, change) => setRows((was) => was.map((r) => (r.id === id ? { ...r, ...change } : r)));
  const toggle = (id) => setOpen((was) => { const next = new Set(was); next.has(id) ? next.delete(id) : next.add(id); return next; });
  const add = () => {
    const row = newRow(colors[rows.length % colors.length]);
    setRows((was) => [...was, row]);
    setOpen((was) => new Set(was).add(row.id));
  };
  const move = (index, by) => setRows((was) => {
    const next = [...was];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    return next;
  });

  async function leave() {
    if (changed && (await ask({ title: t("Discard your changes?"), text: t("The roles have not been saved."), action: t("Discard"), back: t("Keep editing"), danger: true })) === null) return;
    onClose();
  }

  async function save(e) {
    e.preventDefault();
    setState({ busy: true, error: null });
    try {
      const roles = rows.map((r) => ({
        ...(r.key ? { key: r.key } : {}),
        // A default role left as it was shown keeps the name the server knows it by, so it stays translated.
        label: r.name && r.label.trim() === t(r.name) ? r.name : r.label,
        code: r.code,
        color: r.color,
        zones: zonesFromTyped(r.zones, t),
      }));
      onSaved(await api.put(`/events/${event}/badge-roles`, { roles }), t("Roles saved."));
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}` });
    }
  }

  async function copy() {
    const source = others.find((o) => o._id === from);
    if (!source) return;
    if (changed && (await ask({ title: t("Copy and discard your changes?"), text: t("What you have changed here has not been saved."), action: t("Copy roles"), back: t("Keep editing") })) === null) return;
    setState({ busy: true, error: null });
    try {
      onSaved(await api.post(`/events/${event}/badge-roles/copy`, { from: source._id }), t("Roles copied from {title}.", { title: source.title }));
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}` });
    }
  }

  return (
    <>
      <Modal
        side
        title={t("Roles and zones")}
        onClose={leave}
        footer={
          <>
            {state.error && <div role="alert" className="notice-bad w-full">{state.error}</div>}
            <button type="button" className="btn-ghost" onClick={leave}>{t("Cancel")}</button>
            <button type="submit" form="badge-roles" className="btn-primary" disabled={state.busy}>{state.busy ? t("Saving...") : t("Save roles")}</button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">{t("Each role has a colour, three letters for staff IDs and the zones its badge opens.")}</p>

        {others.length > 0 && (
          <div>
            <button type="button" className="link text-sm" aria-expanded={copying} onClick={() => setCopying((v) => !v)}>
              {t("Copy roles from another event")}
            </button>
            {copying && (
              <div className="mt-2 space-y-2 rounded-[var(--radius-control)] bg-head p-3 ring-1 ring-line">
                <p className="text-xs text-muted">{t("Roles with the same name take that event's colour and zones, and its other roles are added. Nothing here is removed.")}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label={t("Choose an event")} className="input !w-auto min-w-0 flex-1 basis-48" value={from} onChange={(e) => setFrom(e.target.value)}>
                    <option value="">{t("Choose an event")}</option>
                    {others.map((o) => <option key={o._id} value={o._id}>{o.title}</option>)}
                  </select>
                  <button type="button" className="btn-ghost btn-sm" disabled={!from || state.busy} onClick={copy}>{t("Copy roles")}</button>
                </div>
              </div>
            )}
          </div>
        )}

        <form id="badge-roles" onSubmit={save} aria-label={t("Roles and zones")} className="space-y-2">
          {rows.map((r, i) => {
            const count = r.key ? held(r.key) : 0;
            const isOpen = open.has(r.id);
            const body = `role-body-${r.id}`;
            return (
              <div key={r.id} className="rounded-[var(--radius-control)] ring-1 ring-line">
                <div className="flex items-center gap-1 p-1.5">
                  <button type="button" className="flex min-w-0 flex-1 items-center gap-3 rounded-[var(--radius-control)] p-1.5 text-left hover:bg-head" aria-expanded={isOpen} aria-controls={body} onClick={() => toggle(r.id)}>
                    <span className="size-4 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: r.color }} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{r.label || t("New role")}</span>
                      <span className="block truncate text-xs text-muted">
                        {[r.code || t("Auto"), r.zones || t("No zones"), count ? t.n(count, "{count} badge", "{count} badges") : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <ChevronDownIcon aria-hidden="true" className={`size-4 shrink-0 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </button>
                  <div className="flex shrink-0">
                    <button type="button" className="btn-ghost btn-sm !px-1.5" disabled={i === 0} aria-label={t("Move {name} up", { name: r.label || t("New role") })} onClick={() => move(i, -1)}>
                      <ArrowUpIcon aria-hidden="true" className="size-4" />
                    </button>
                    <button type="button" className="btn-ghost btn-sm !px-1.5" disabled={i === rows.length - 1} aria-label={t("Move {name} down", { name: r.label || t("New role") })} onClick={() => move(i, 1)}>
                      <ArrowDownIcon aria-hidden="true" className="size-4" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div id={body} className="space-y-3 border-t border-line p-3.5">
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
                      <div>
                        <label htmlFor={`role-name-${r.id}`} className="label">{t("Role name")}</label>
                        <input id={`role-name-${r.id}`} className="input" maxLength={setup.limits.label} value={r.label} onChange={(e) => edit(r.id, { label: e.target.value })} />
                      </div>
                      <div>
                        <label htmlFor={`role-code-${r.id}`} className="label">{t("ID letters")}</label>
                        <input id={`role-code-${r.id}`} className="input uppercase" maxLength={3} value={r.code} disabled={count > 0} placeholder={t("Auto")} onChange={(e) => edit(r.id, { code: e.target.value.replace(/[^A-Za-z]/g, "").toUpperCase() })} />
                      </div>
                    </div>
                    {count > 0 && <p className="-mt-1 text-xs text-muted">{t("The ID letters are already printed on badges, so they stay.")}</p>}
                    <div>
                      <label htmlFor={`role-zones-${r.id}`} className="label">{t("Zones")}</label>
                      <input id={`role-zones-${r.id}`} className="input" value={r.zones} placeholder={t("Backstage, Press area")} onChange={(e) => edit(r.id, { zones: e.target.value })} />
                      <p className="mt-1 text-xs text-muted">{t("Separate zones with commas. A badge printed earlier keeps its zones until it is printed again.")}</p>
                    </div>
                    <div role="radiogroup" aria-label={t("Colour")} className="flex flex-wrap gap-1.5">
                      {colors.map((c) => {
                        const name = ROLE_COLOR_NAMES[c] ? t(ROLE_COLOR_NAMES[c]) : c;
                        const on = r.color.toUpperCase() === c;
                        return (
                          <label key={c} title={name} className="cursor-pointer rounded-full p-0.5 has-[:checked]:ring-2 has-[:checked]:ring-brand has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand">
                            <input type="radio" className="sr-only" name={`role-color-${r.id}`} value={c} checked={on} onChange={() => edit(r.id, { color: c })} aria-label={name} />
                            <span className="grid size-7 place-items-center rounded-full ring-1 ring-black/10" style={{ background: c, color: inkFor(c) }} aria-hidden="true">
                              {on && <CheckIcon className="size-4 stroke-[3]" />}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    <Preview row={r} t={t} />
                    <div className="flex justify-end">
                      <button type="button" className="btn-ghost btn-sm !text-bad" disabled={count > 0 || rows.length === 1} title={count > 0 ? t("It has badges, so it stays") : undefined} aria-label={t("Remove {name}", { name: r.label || t("New role") })} onClick={() => setRows((was) => was.filter((x) => x.id !== r.id))}>
                        <TrashIcon aria-hidden="true" className="size-4" />
                        {t("Remove")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <button type="button" className="btn-ghost btn-sm" disabled={rows.length >= setup.limits.roles} onClick={add}>
            <PlusIcon aria-hidden="true" className="size-4" />
            {t("Add a role")}
          </button>
          {rows.length >= setup.limits.roles && <p className="text-xs text-muted">{t("An event can have up to {max} roles", { max: setup.limits.roles })}</p>}
        </form>
      </Modal>
      {asking}
    </>
  );
}
