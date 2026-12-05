"use client";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import Modal from "../Modal";
import { useConfirm } from "../Confirm";
import { zonesFromTyped, zonesShown } from "../../lib/badges";
import { useT } from "../../lib/i18n/client";

/** The access zones each role opens at this event, one line each, separated by commas. */
export default function ZonesPanel({ event, setup, onSaved, onClose }) {
  const t = useT();
  const [text, setText] = useState({});
  const [state, setState] = useState({ busy: false, error: null });

  useEffect(() => {
    setText(Object.fromEntries(setup.roles.map((r) => [r.key, zonesShown(r.zones, t)])));
  }, [setup, t]);

  const [ask, asking] = useConfirm();
  async function leave() {
    const changed = setup.roles.some((r) => (text[r.key] ?? zonesShown(r.zones, t)) !== zonesShown(r.zones, t));
    if (changed && (await ask({ title: t("Discard your changes?"), text: t("The zones have not been saved."), action: t("Discard"), back: t("Keep editing"), danger: true })) === null) return;
    onClose();
  }

  async function save(e) {
    e.preventDefault();
    setState({ busy: true, error: null });
    try {
      const zones = Object.fromEntries(Object.entries(text).map(([k, v]) => [k, zonesFromTyped(v, t)]));
      const res = await api.put(`/events/${event}/badge-zones`, { zones });
      onSaved(res);
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}` });
    }
  }

  return (
    <>
    <Modal
      wide
      title={t("Roles and zones")}
      onClose={leave}
      footer={
        <>
          {state.error && <div role="alert" className="notice-bad w-full">{state.error}</div>}
          <button type="button" className="btn-ghost" onClick={leave}>{t("Cancel")}</button>
          <button type="submit" form="role-zones" className="btn-primary" disabled={state.busy}>{state.busy ? t("Saving...") : t("Save zones")}</button>
        </>
      }
    >
      <p className="text-sm text-ink-soft">{t("Each role has its own colour. Say which zones its badge opens, separated by commas; this is printed on the badge and shown at the gate. A badge printed earlier keeps the zones it had until it is printed again.")}</p>
      <form id="role-zones" onSubmit={save} aria-label={t("Roles and zones")} className="grid gap-3 sm:grid-cols-2">
        {setup.roles.map((r) => (
          <div key={r.key}>
            <label htmlFor={`zones-${r.key}`} className="label flex items-center gap-2">
              <span className="inline-block size-3 rounded-full ring-1 ring-black/10" style={{ background: r.color }} aria-hidden="true" />
              {t(r.label)}
            </label>
            <input id={`zones-${r.key}`} className="input" value={text[r.key] ?? ""} onChange={(e) => setText({ ...text, [r.key]: e.target.value })} placeholder={zonesShown(setup.defaults[r.key], t)} />
          </div>
        ))}
      </form>
    </Modal>
    {asking}
    </>
  );
}
