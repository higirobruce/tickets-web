"use client";
import { useRef, useState } from "react";
import { api } from "../../lib/api";
import Modal from "../Modal";
import { useConfirm } from "../Confirm";
import FileField from "../FileField";
import { IN_HOUSE, zonesShown } from "../../lib/badges";
import { useT } from "../../lib/i18n/client";

/**
 * Adds one person: name, role, organisation, and a picture if there is one at hand. The window stays open
 * for the next one, keeping the role and organisation.
 */
export default function AddForm({ event, roles, onAdded, onClose }) {
  const t = useT();
  const [round, setRound] = useState(0); // a new picker for each person, so the last picture's name goes
  const [form, setForm] = useState({ fullName: "", role: "", organisation: "" });
  const [state, setState] = useState({ busy: false, error: null, added: null });
  const file = useRef(null);
  const [ask, asking] = useConfirm();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const role = roles.find((r) => r.key === form.role);

  async function submit(e) {
    e.preventDefault();
    if (!form.fullName.trim()) return setState({ busy: false, error: t("Enter the person's full name."), added: null });
    if (!form.role) return setState({ busy: false, error: t("Choose a role."), added: null });
    setState({ busy: true, error: null, added: null });
    try {
      const badge = await api.post(`/events/${event}/badges`, form);
      const picture = file.current?.files?.[0];
      let note = null;
      if (picture) {
        const body = new FormData();
        body.append("photo", picture);
        await api.post(`/events/${event}/badges/${badge._id}/photo`, body).catch((err) => { note = t("Added, but the picture was not saved: {reason}", { reason: err.message }); });
      }
      setForm({ fullName: "", role: form.role, organisation: form.organisation });
      setRound((n) => n + 1);
      const added = note || t("Added {name}: {id}.", { name: badge.fullName, id: badge.staffId });
      setState({ busy: false, error: null, added });
      onAdded(added);
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}`, added: null });
    }
  }

  async function leave() {
    const typed = form.fullName.trim() || file.current?.files?.length;
    if (typed && (await ask({ title: t("Discard this person?"), text: t("They have not been added."), action: t("Discard"), back: t("Keep editing"), danger: true })) === null) return;
    onClose();
  }

  return (
    <>
    <Modal
      title={t("Add a person")}
      onClose={leave}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={leave}>{state.added ? t("Done") : t("Cancel")}</button>
          <button type="submit" form="add-person" className="btn-primary" disabled={state.busy}>{state.busy ? t("Adding...") : t("Add person")}</button>
        </>
      }
    >
      {state.added && <div role="status" className="notice-ok">{state.added}</div>}
      <form id="add-person" onSubmit={submit} noValidate aria-label={t("Add a person")} className="space-y-3">
        <div>
          <label htmlFor="b-name" className="label">{t("Full name")}</label>
          <input id="b-name" className="input" value={form.fullName} onChange={set("fullName")} maxLength={80} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="b-role" className="label">{t("Role")}</label>
          <select id="b-role" className="input" value={form.role} onChange={set("role")}>
            <option value="">{t("Choose a role")}</option>
            {roles.map((r) => <option key={r.key} value={r.key}>{t(r.label)}</option>)}
          </select>
          {role && <p className="mt-1 text-xs text-muted">{t("Access: {zones}", { zones: zonesShown(role.zones, t) || t("none") })}</p>}
        </div>
        <div>
          <label htmlFor="b-org" className="label">{t("Organisation")}</label>
          <input id="b-org" className="input" placeholder={t(IN_HOUSE)} value={form.organisation} onChange={set("organisation")} maxLength={60} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="b-photo" className="label">{t("Photo (optional)")}</label>
          <FileField key={round} id="b-photo" ref={file} accept="image/jpeg,image/png,image/webp" />
          <p className="mt-1 text-xs text-muted">{t("A clear picture of the face; it is cropped square.")}</p>
        </div>
        {state.error && <div role="alert" className="notice-bad">{state.error}</div>}
      </form>
    </Modal>
    {asking}
    </>
  );
}
