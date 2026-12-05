"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useT } from "../lib/i18n/client";
import { LANGUAGES, rememberLanguage } from "../lib/i18n/language";

/** English or French. Each is named in its own language, so it can be found by someone who reads only that one. */
export default function LanguageSwitch() {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();

  function choose(code) {
    rememberLanguage(code);
    // Server pages render again in the new language; what has been typed on the page stays.
    start(() => router.refresh());
  }

  return (
    <div role="group" aria-label={t("Language")} aria-busy={pending} className="flex shrink-0 rounded-full p-0.5 text-xs font-semibold ring-1 ring-inset ring-line">
      {LANGUAGES.map(({ code, short, name }) => (
        <button
          key={code}
          type="button"
          lang={code}
          title={name}
          aria-label={name}
          aria-pressed={t.lang === code}
          onClick={() => choose(code)}
          className="cursor-pointer rounded-full px-2.5 py-1 text-ink-soft hover:text-brand aria-pressed:bg-brand aria-pressed:text-white"
        >
          {short}
        </button>
      ))}
    </div>
  );
}
