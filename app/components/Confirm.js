"use client";
import Modal from "./Modal";

/** Asks before something that cannot be taken back, or that locks a person out. */
export default function Confirm({ title, text, action, danger = false, busy = false, onConfirm, onClose }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button type="button" className={`${danger ? "btn-danger" : "btn-primary"}`} disabled={busy} onClick={onConfirm}>{busy ? "Working..." : action}</button>
        </>
      }
    >
      <p className="text-sm text-ink-soft break-words">{text}</p>
    </Modal>
  );
}
