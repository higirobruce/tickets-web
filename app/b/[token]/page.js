"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircleIcon, XCircleIcon } from "@heroicons/react/24/solid";
import { api } from "@/app/lib/api";
import Loader from "@/app/components/Loader";
import { useT } from "@/app/lib/i18n/client";

/**
 * What anyone sees on scanning a staff badge with a phone: whether it is valid, and the name and role on it.
 * The gate scanner, signed in, sees much more.
 */
export default function BadgeCheck() {
  const t = useT();
  const { token } = useParams();
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    api.get(`/badges/check/${encodeURIComponent(token)}`, { auth: false })
      .then((badge) => setState({ badge }))
      .catch((err) => setState({ error: err.status === 404 ? "notfound" : `${err.message || err}` }));
  }, [token]);

  if (state.loading) return <main className="page py-10"><Loader /></main>;
  if (state.error) {
    return (
      <main className="page py-12 flex justify-center">
        <div className="card w-full max-w-md p-8 text-center space-y-3">
          <XCircleIcon aria-hidden="true" className="mx-auto size-16 text-bad" />
          <h1 className="font-display font-medium text-2xl">{state.error === "notfound" ? t("Badge not found") : t("Could not check this badge")}</h1>
          <p className="text-sm text-ink-soft">{state.error === "notfound" ? t("This code does not belong to any staff badge. It may be a copy, or an old badge that was replaced.") : state.error}</p>
        </div>
      </main>
    );
  }
  const { badge } = state;
  const ok = badge.valid;
  return (
    <main className="page py-12 flex justify-center">
      <div className="card w-full max-w-md overflow-hidden text-center">
        <div className={`px-8 py-8 space-y-2 ${ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`} role="status">
          {ok ? <CheckCircleIcon aria-hidden="true" className="mx-auto size-16" /> : <XCircleIcon aria-hidden="true" className="mx-auto size-16" />}
          <h1 className="font-display font-semibold text-2xl">{ok ? t("Valid staff badge") : t("Badge no longer valid")}</h1>
          {!ok && <p className="text-sm">{t("This badge has been withdrawn. Do not let the holder in on the strength of it.")}</p>}
        </div>
        <div className="p-8 space-y-3">
          <div className="font-display font-semibold text-3xl break-words">{badge.fullName}</div>
          <span className="inline-block rounded-full px-4 py-1 text-sm font-semibold" style={{ background: badge.color, color: badge.ink }}>{t(badge.roleLabel)}</span>
          {badge.event && (
            <div className="text-sm text-ink-soft pt-2">
              {badge.event.title}
              <br />
              {t.date(badge.event.date)} · {badge.event.location}
            </div>
          )}
          <p className="text-xs text-ink-soft pt-3">{t("Checked with TikEventz. Badge checks at the gate show more.")}</p>
        </div>
      </div>
    </main>
  );
}
