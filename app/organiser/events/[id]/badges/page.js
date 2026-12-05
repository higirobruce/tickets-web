"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/app/lib/api";
import { download } from "@/app/lib/badges";
import { managePath } from "@/app/lib/events";
import Breadcrumb from "@/app/components/Breadcrumb";
import EventTabs from "@/app/components/EventTabs";
import Loader from "@/app/components/Loader";
import Message from "@/app/components/Message";
import Pager, { placeOf } from "@/app/components/Pager";
import { FilterField, PerPage, SearchField } from "@/app/components/ListTools";
import useListControls from "@/app/hooks/useListControls";
import useServerList from "@/app/hooks/useServerList";
import AddForm from "@/app/components/badges/AddForm";
import ImportPanel from "@/app/components/badges/ImportPanel";
import ZonesPanel from "@/app/components/badges/ZonesPanel";
import ScanLog from "@/app/components/badges/ScanLog";
import BadgeTable from "@/app/components/badges/BadgeTable";
import { msg } from "@/app/lib/i18n/core";
import { useT } from "@/app/lib/i18n/client";

const LAYOUTS = [["single", msg("One badge to a page (with bleed)")], ["sheet", msg("A4 sheet, nine to a page (cut marks)")]];
const STATUSES = [["", msg("All")], ["active", msg("Active")], ["revoked", msg("Revoked")]];

/** Staff badges for one event: who is on the team, their badge, and the PDF to print. */
export default function BadgesPage() {
  const t = useT();
  const { id } = useParams();
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [panel, setPanel] = useState(null); // "add" | "import" | "zones"
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [layout, setLayout] = useState("single");
  const [making, setMaking] = useState(false);
  const [scansOpen, setScansOpen] = useState(false);
  const controls = useListControls();
  const { data, error: listError, loading, reload } = useServerList(`/events/${id}/badges`, { q: controls.search, role, status, page: controls.page, size: controls.size }, { onPage: controls.setPage });

  const loadSetup = () => api.get(`/events/${id}/badge-setup`).then(setSetup).catch((err) => setError(`${err.message || err}`));
  useEffect(() => { loadSetup(); }, [id]);

  const changed = (message) => {
    if (message) setNotice(message);
    setError(null);
    reload();
    loadSetup();
  };
  const open = (name) => { setNotice(null); setPanel(name); };
  const close = () => setPanel(null);

  async function pdf() {
    setMaking(true);
    setError(null);
    try {
      const file = await api.blob(`/events/${id}/badges/pdf`, { method: "POST", body: { layout, role, q: controls.search } });
      download(`${setup.event.slug || "event"}-badges-${layout}.pdf`, file);
    } catch (err) {
      setError(`${err.message || err}`);
    } finally {
      setMaking(false);
    }
  }

  if (error && !setup) {
    return (
      <Message title={t("Staff badges unavailable")} text={error}>
        <Link href="/organiser" className="btn-primary">{t("Events")}</Link>
      </Message>
    );
  }
  if (!setup) return <main className="page py-8"><Loader /></main>;

  const total = Object.values(setup.counts).reduce((n, c) => n + c.active + c.revoked, 0);
  const printing = role ? t(setup.roles.find((r) => r.key === role)?.label) : controls.search ? t("matching your search") : t("all active");
  return (
    <main className="page py-7 space-y-5">
      <Breadcrumb items={[[t("Events"), "/organiser"], [setup.event.title, managePath({ slug: id, _id: id })], [t("Staff badges")]]} />
      <h1 className="page-title break-words">{setup.event.title}</h1>
      <EventTabs base={managePath({ slug: id, _id: id })} current="badges" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="section-title">{t("Staff badges")}</h2>
          <p className="text-sm text-ink-soft">{t("Badges for the people who work this event. Each has a staff ID and a QR code that the gate scans.")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary btn-sm" onClick={() => open("add")}>{t("Add person")}</button>
          <button type="button" className="btn-secondary btn-sm" onClick={() => open("import")}>{t("Import CSV")}</button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => open("zones")}>{t("Roles and zones")}</button>
        </div>
      </div>

      {notice && <div role="status" className="notice-ok">{notice}</div>}
      {error && <div role="alert" className="notice-bad">{error}</div>}

      {panel === "add" && <AddForm event={id} roles={setup.roles} onAdded={changed} onClose={close} />}
      {panel === "import" && <ImportPanel event={id} onImported={(m) => { changed(m); close(); }} onClose={close} />}
      {panel === "zones" && <ZonesPanel event={id} setup={setup} onSaved={(s) => { setSetup(s); setNotice(t("Zones saved.")); close(); }} onClose={close} />}

      <div className="flex flex-wrap gap-2" role="group" aria-label={t("Badges by role")}>
        <button type="button" className={role === "" ? "btn-primary btn-sm" : "btn-ghost btn-sm"} onClick={() => { setRole(""); controls.first(); }}>{t("All {count}", { count: total })}</button>
        {setup.roles.map((r) => (
          <button key={r.key} type="button" aria-pressed={role === r.key} className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium ring-1 ring-inset ${role === r.key ? "bg-brand-soft ring-brand" : "bg-surface ring-mist hover:bg-brand-soft"}`} onClick={() => { setRole(role === r.key ? "" : r.key); controls.first(); }}>
            <span className="inline-block size-2.5 rounded-full ring-1 ring-black/10" style={{ background: r.color }} aria-hidden="true" />
            {t(r.label)} <span className="tabular-nums text-ink-soft">{setup.counts[r.key].active}</span>
          </button>
        ))}
      </div>

      <section aria-label={t("Badges")} className="card p-5 space-y-4">
        <div className="flex flex-wrap gap-3 items-end">
          <SearchField id="badge-search" value={controls.text} onChange={controls.setText} placeholder={t("Name, staff ID or organisation")} />
          <FilterField id="badge-status" label={t("Show")} value={status} onChange={(v) => { setStatus(v); controls.first(); }} options={STATUSES.map(([value, label]) => [value, t(label)])} width="!w-32" />
          <PerPage id="badge-size" value={controls.size} onChange={controls.setSize} />
        </div>

        {listError && <div role="alert" className="notice-bad">{listError}</div>}
        {!data && !listError && <p className="text-sm text-ink-soft">{t("Loading...")}</p>}
        {data && data.total === 0 && (
          <div className="text-sm text-ink-soft">
            {controls.search || role || status ? (
              <>{t("No badge matches.")} <button type="button" className="link" onClick={() => { controls.clear(); setRole(""); setStatus(""); }}>{t("Show all")}</button></>
            ) : (
              t("No badges yet. {add} or {import}.", {
                add: <button type="button" className="link" onClick={() => open("add")}>{t("Add a person")}</button>,
                import: <button type="button" className="link" onClick={() => open("import")}>{t("import a CSV")}</button>,
              })
            )}
          </div>
        )}
        {data && data.total > 0 && (
          <>
            <BadgeTable event={id} info={setup} badges={data.badges} loading={loading} onChanged={changed} />
            <Pager {...placeOf(data, data.badges.length)} onPage={controls.setPage} />
          </>
        )}
      </section>

      <section aria-label={t("Print the badges")} className="card p-5 space-y-3">
        <h2 className="text-base">{t("Print")}</h2>
        <p className="text-sm text-ink-soft">{t("A PDF at ID-card size (85.6 × 54 mm) with the event, the person, their role colour and QR. Revoked badges are left out. It follows the role and search above.")}</p>
        <div className="flex flex-wrap items-end gap-3">
          <FilterField id="badge-layout" label={t("Layout")} value={layout} onChange={setLayout} options={LAYOUTS.map(([value, label]) => [value, t(label)])} width="!w-80 max-w-full" />
          <button type="button" className="btn-primary" disabled={making || !total} onClick={pdf}>{making ? t("Making the PDF...") : t("Download PDF ({what})", { what: printing })}</button>
        </div>
      </section>

      <section aria-label={t("Staff scans")} className="card p-5 space-y-3">
        <button type="button" className="flex w-full items-center justify-between text-left" aria-expanded={scansOpen} onClick={() => setScansOpen(!scansOpen)}>
          <h2 className="text-base">{t("Staff scans")}</h2>
          <span className="text-sm text-brand">{scansOpen ? t("Hide") : t("Show")}</span>
        </button>
        <p className="text-sm text-ink-soft">{t("Every time a badge was scanned at a gate. Ticket scans are kept apart.")}</p>
        {scansOpen && <ScanLog event={id} />}
      </section>
    </main>
  );
}
