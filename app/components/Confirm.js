"use client";
import { useState } from "react";
import Modal from "./Modal";
import { useT } from "../lib/i18n/client";

/**
 * Asks before something that cannot be taken back, or that locks a person out. The buttons name what they
 * do. `field` ({ label, placeholder }) asks for a few words too, which `onConfirm` is given.
 */
export default function Confirm({ title, text, action, back, field, danger = false, busy = false, onConfirm, onClose }) {
  const t = useT();
  const [value, setValue] = useState("");
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>{back ?? t("Cancel")}</button>
          <button type="button" className={danger ? "btn-danger" : "btn-primary"} disabled={busy} onClick={() => onConfirm(value)}>{busy ? t("Working...") : action}</button>
        </>
      }
    >
      {text && <p className="text-sm text-ink-soft break-words">{text}</p>}
      {field && (
        <div>
          <label htmlFor="confirm-field" className="label">{field.label}</label>
          <input id="confirm-field" className="input" autoComplete="off" maxLength={200} placeholder={field.placeholder} value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
      )}
    </Modal>
  );
}

/**
 * The same question asked from inside a function: `const [ask, asking] = useConfirm()`, render `asking`, then
 * `await ask({ title, text, action })`. It gives null when the person backs out, otherwise the words typed
 * in the field (empty when there is none).
 */
export function useConfirm() {
  const [question, setQuestion] = useState(null);
  const ask = (props) => new Promise((resolve) => setQuestion({ ...props, resolve }));
  const answer = (value) => {
    setQuestion(null);
    question.resolve(value);
  };
  const { resolve, ...props } = question || {};
  return [ask, question ? <Confirm {...props} onConfirm={answer} onClose={() => answer(null)} /> : null];
}
