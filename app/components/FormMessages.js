"use client";
import { useEffect } from "react";
import { useT } from "../lib/i18n/client";

/**
 * The bubbles a browser shows over a field it will not submit are worded in the browser's own language.
 * In French they are given French wording here; in English the browser's are left as they are.
 */
export default function FormMessages() {
  const t = useT();

  useEffect(() => {
    if (t.lang === "en") return;
    const words = (field) => {
      const v = field.validity;
      if (v.valueMissing) {
        if (field.type === "checkbox") return t("Tick this box to continue.");
        if (field.type === "radio" || field.tagName === "SELECT") return t("Choose an option.");
        return field.type === "file" ? t("Choose a file.") : t("Fill in this field.");
      }
      if (v.typeMismatch) return field.type === "email" ? t("Enter a valid email address.") : t("Enter a valid web address.");
      if (v.patternMismatch) return field.title || t("Use the format asked for.");
      if (v.tooShort) return t("Use at least {count} characters.", { count: field.minLength });
      if (v.tooLong) return t("Use at most {count} characters.", { count: field.maxLength });
      if (v.rangeUnderflow) return t("The value must be {min} or more.", { min: field.min });
      if (v.rangeOverflow) return t("The value must be {max} or less.", { max: field.max });
      if (v.stepMismatch || v.badInput) return t("Enter a valid value.");
      return "";
    };
    const ours = new Set();
    const invalid = (event) => {
      const field = event.target;
      if (field.validity.customError && !ours.has(field)) return; // the page said something of its own
      field.setCustomValidity("");
      const text = words(field);
      if (!text) return;
      field.setCustomValidity(text);
      ours.add(field);
    };
    // Cleared as soon as the field is edited, or it would stay invalid.
    const edited = (event) => {
      if (ours.delete(event.target)) event.target.setCustomValidity("");
    };
    document.addEventListener("invalid", invalid, true);
    document.addEventListener("input", edited, true);
    document.addEventListener("change", edited, true);
    return () => {
      document.removeEventListener("invalid", invalid, true);
      document.removeEventListener("input", edited, true);
      document.removeEventListener("change", edited, true);
      for (const field of ours) field.setCustomValidity("");
    };
  }, [t]);

  return null;
}
