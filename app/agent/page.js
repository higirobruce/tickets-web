"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Admin from "../admin/page";
import AuthShell from "../components/AuthShell";
import Message from "../components/Message";
import Loader from "../components/Loader";
import Breadcrumb from "../components/Breadcrumb";
import Pager, { placeOf } from "../components/Pager";
import { PerPage, SearchField } from "../components/ListTools";
import { useConfirm } from "../components/Confirm";
import EmailField from "../components/EmailField";
import ReverseDialog from "../components/ReverseDialog";
import useListControls from "../hooks/useListControls";
import useServerList from "../hooks/useServerList";
import { api } from "../lib/api";
import { validEmail } from "../lib/email";
import { getSession, onSessionChange } from "../lib/session";
import NoAccess from "../components/NoAccess";
import { can, isPlatform } from "../lib/rights";
import { MAX_TICKETS, saleState } from "../lib/events";
import { localNumber, isMobile, MOBILE_HINT, COUNTRY_CODE } from "../lib/phone";
import { msg } from "../lib/i18n/core";
import { useT } from "../lib/i18n/client";

const REFRESH_MS = 30000;
const money = (t, amount, currency) => `${t.num(amount)} ${currency || "BIF"}`;
const when = (t, value) => t.date(value, "D MMM, HH:mm");
const merchantLabel = (m) => (m ? `${m.code} · ${m.name}` : "—");
const STATUS = {
  SUCCESSFUL: { label: msg("Confirmed"), chip: "chip-ok" },
  FAILED: { label: msg("Rejected"), chip: "chip-bad" },
  EXPIRED: { label: msg("Released"), chip: "chip-muted" },
  REVERSED: { label: msg("Reversed"), chip: "chip-bad" },
};

/** One payment waiting: what to look for in the merchant records, then approve or reject. */
function Waiting({ payment, onDone }) {
  const t = useT();
  const [amount, setAmount] = useState("");
  const [state, setState] = useState({ busy: false, error: null });
  const [ask, asking] = useConfirm();

  async function decide(action, body) {
    setState({ busy: true, error: null });
    try {
      const res = await api.post(`/agent/payments/${payment.refId}/${action}`, body);
      onDone(action === "approve"
        ? t.n(res.tickets?.length || 0, "Confirmed {txn}. {count} ticket sent by SMS to +{phone}.", "Confirmed {txn}. {count} tickets sent by SMS to +{phone}.", { txn: payment.transactionId, phone: payment.phone })
        : t("Rejected {txn}. The buyer has been told by SMS.", { txn: payment.transactionId }));
    } catch (err) {
      setState({ busy: false, error: `${err.message || err}` });
      if (err.status === 409) onDone(null);
    }
  }

  async function approve(e) {
    e.preventDefault();
    if (!amount) return setState({ busy: false, error: t("Type the amount shown in the merchant records.") });
    if (Number(amount) !== payment.amount) return setState({ busy: false, error: t("The amount received must be exactly {amount}. Reject the payment if the buyer sent anything else.", { amount: money(t, payment.amount, payment.currency) }) });
    setState({ busy: false, error: null });
    const text = t.n(
      payment.quantity,
      "{amount} for transaction {txn} must be in the merchant records. The ticket is sent at once by SMS to +{phone}, and this cannot be undone.",
      "{amount} for transaction {txn} must be in the merchant records. {count} tickets are sent at once by SMS to +{phone}, and this cannot be undone.",
      { amount: money(t, payment.amount, payment.currency), txn: payment.transactionId, phone: payment.ticketPhone || payment.phone }
    );
    const seen = await ask({ title: t("Have you seen this payment?"), text, action: t("Yes, send the ticket"), back: t("Not yet") });
    if (seen !== null) decide("approve", { amount: Number(amount) });
  }

  const reject = async () => {
    const answer = await ask({ title: t("Reject transaction {txn}?", { txn: payment.transactionId }), text: t("No ticket is issued and the seats go back on sale. The buyer is told by SMS."), action: t("Reject payment"), back: t("Keep it waiting"), danger: true });
    if (answer !== null) decide("reject", {});
  };
  // Approved already, but the tickets did not come out: only finishing it is left.
  const stuck = Boolean(payment.issueError);

  return (
    <article aria-label={t("Payment {txn}", { txn: payment.transactionId })} className="card p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs text-ink-soft">{t("Transaction ID")}</div>
          <div className="font-display font-semibold text-2xl break-all select-all">{payment.transactionId}</div>
        </div>
        <div className="text-right">
          <div className="text-xs text-ink-soft">{t("Amount due")}</div>
          <div className="font-display font-semibold text-2xl tabular-nums">{money(t, payment.amount, payment.currency)}</div>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-5">
        <div><dt className="text-ink-soft">{t("Merchant")}</dt><dd className="font-medium break-words">{merchantLabel(payment.merchant)}</dd></div>
        <div>
          <dt className="text-ink-soft">{t("Paid from")}</dt>
          <dd className="font-medium tabular-nums">+{payment.phone}</dd>
          {payment.ticketPhone && <dd className="text-xs text-ink-soft tabular-nums">{t("Tickets go to +{phone}", { phone: payment.ticketPhone })}</dd>}
        </div>
        <div><dt className="text-ink-soft">{t("Event")}</dt><dd className="font-medium break-words">{payment.event?.title}</dd></div>
        <div><dt className="text-ink-soft">{t("Tickets")}</dt><dd className="font-medium">{payment.quantity} × {payment.package}</dd></div>
        <div><dt className="text-ink-soft">{t("Sent")}</dt><dd className="font-medium">{payment.buyer ? t("{date} by {name}", { date: when(t, payment.createdAt), name: payment.buyer }) : when(t, payment.createdAt)}</dd></div>
      </dl>
      {stuck && <div className="notice-warn">{t("This payment was confirmed but its tickets were not issued. Type the amount and confirm again.")}</div>}
      <form onSubmit={approve} className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-40">
          <label htmlFor={`amount-${payment.refId}`} className="label">{t("Amount received ({currency})", { currency: payment.currency })}</label>
          <input id={`amount-${payment.refId}`} type="number" min="0" inputMode="numeric" className="input" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <button type="submit" className="btn-primary" disabled={state.busy}>{state.busy ? t("Working...") : t("Confirm and send ticket")}</button>
        {!stuck && <button type="button" className="btn-ghost" disabled={state.busy} onClick={reject}>{t("Reject")}</button>}
      </form>
      {state.error && <div role="alert" className="notice-bad">{state.error}</div>}
      {asking}
    </article>
  );
}

/** The recorded payments that look like the one being entered. */
function Similar({ payments }) {
  const t = useT();
  return (
    <span className="block space-y-2">
      <span className="block">{t("These look like it. Check the merchant records before recording it again, or the buyer gets tickets twice for one payment.")}</span>
      {payments.map((p) => (
        <span key={p.refId} className="block rounded-[var(--radius-control)] bg-warn-soft p-3 text-ink">
          <span className="block font-semibold break-all">{p.transactionId}</span>
          <span className="block">{money(t, p.amount, p.currency)} · +{p.phone} · {when(t, p.createdAt)}</span>
        </span>
      ))}
    </span>
  );
}

const BLANK = { merchant: "", event: "", pkg: "", quantity: 1, phone: "", email: "", name: "", transactionId: "", amount: "" };

/** For a buyer who called or came in: record the payment the agent has seen, and send the ticket. */
function Register({ merchants, isAdmin, kept, onDone }) {
  const t = useT();
  const [events, setEvents] = useState(null);
  const [form, setForm] = useState(() => ({ ...BLANK, ...kept.current })); // the merchant and event of the last sale
  const [state, setState] = useState({ busy: false, error: null });
  const [ask, asking] = useConfirm();
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  useEffect(() => {
    api.get("/events/assigned")
      .then((list) => setEvents(list.filter((e) => e.published !== false && !e.offSale && saleState(e) === "on-sale")))
      .catch((err) => setState({ busy: false, error: `${err.message || err}` }));
  }, []);

  if (!merchants.length) {
    return (
      <div className="card p-6 text-sm text-ink-soft">
        {isAdmin
          ? t("Add a merchant on the {page} page before registering a payment.", { page: <Link href="/admin/merchants" className="link">{t("Merchants")}</Link> })
          : t("You have no merchant code yet. Ask the admin to give you one.")}
      </div>
    );
  }
  if (!events) return state.error ? <div className="notice-bad">{state.error}</div> : <Loader />;
  if (!events.length) return <div className="card p-6 text-sm text-ink-soft">{t("None of your events is selling tickets at the moment.")}</div>;

  const event = events.find((e) => e._id === form.event);
  const packages = (event?.packages || []).filter((p) => !p.soldOut && (p.currency || "BIF") === "BIF");
  const pkg = packages.find((p) => p._id === form.pkg);
  const due = pkg ? pkg.price * Number(form.quantity) : null;
  // With one code there is nothing to choose.
  const merchant = merchants.length === 1 ? merchants[0]._id : form.merchant;

  async function submit(e) {
    e.preventDefault();
    const fail = (error) => setState({ busy: false, error });
    const phone = localNumber(form.phone);
    if (!merchant) return fail(t("Choose the merchant code that was paid."));
    if (!pkg) return fail(t("Choose the event and the ticket."));
    if (!isMobile(phone)) return fail(t(MOBILE_HINT));
    const email = validEmail(form.email);
    if (!email) return fail(t("Enter the buyer's email: the tickets are sent to it."));
    if (!form.transactionId.trim()) return fail(t("Enter the transaction ID from the merchant records."));
    if (Number(form.amount) !== due) return fail(t("The amount received must be exactly {amount}.", { amount: money(t, due) }));
    const seen = await ask({ title: t("Have you seen this payment?"), text: t("{amount} for transaction {txn} must be in the merchant records. The ticket is sent at once to +{phone} and {email}.", { amount: money(t, due), txn: form.transactionId.trim(), phone: `${COUNTRY_CODE} ${phone}`, email }), action: t("Yes, send the ticket"), back: t("Not yet") });
    if (seen === null) return;
    setState({ busy: true, error: null });
    const body = {
      merchantId: merchant, eventId: event._id, packageId: pkg._id, quantity: Number(form.quantity), phone,
      transactionId: form.transactionId, amount: Number(form.amount), buyer: { name: form.name.trim() || undefined, email },
    };
    try {
      let res;
      try {
        res = await api.post("/agent/register", { ...body, warnDuplicates: true });
      } catch (err) {
        if (!err.data?.similar) throw err;
        const different = await ask({ title: t("Is this payment already recorded?"), text: <Similar payments={err.data.similar} />, action: t("It is another payment, record it"), back: t("Do not record it"), danger: true });
        if (different === null) return setState({ busy: false, error: null });
        res = await api.post("/agent/register", { ...body, confirmDuplicate: true });
      }
      kept.current = { merchant: form.merchant, event: form.event };
      // The server names the address only when it can send email.
      const sent = res.tickets?.length || 0;
      const values = { phone: `${COUNTRY_CODE} ${phone}`, email };
      onDone(res.emailedTo
        ? t.n(sent, "Recorded. {count} ticket sent by SMS to +{phone} and by email to {email}.", "Recorded. {count} tickets sent by SMS to +{phone} and by email to {email}.", values)
        : t.n(sent, "Recorded. {count} ticket sent by SMS to +{phone}. Email is not set up on this server yet, so none was emailed.", "Recorded. {count} tickets sent by SMS to +{phone}. Email is not set up on this server yet, so none was emailed.", values));
    } catch (err) {
      fail(`${err.message || err}`);
    }
  }

  return (
    <form onSubmit={submit} aria-label={t("Register a payment")} className="card p-5 grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="r-merchant" className="label">{t("Merchant")}</label>
        <select id="r-merchant" className="input" value={merchant} onChange={set("merchant")}>
          {merchants.length > 1 && <option value="">{t("Choose a merchant")}</option>}
          {merchants.map((m) => <option key={m._id} value={m._id}>{merchantLabel(m)}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label htmlFor="r-event" className="label">{t("Event")}</label>
        <select id="r-event" className="input" value={form.event} onChange={(e) => setForm({ ...form, event: e.target.value, pkg: "" })}>
          <option value="">{t("Choose an event")}</option>
          {events.map((e) => <option key={e._id} value={e._id}>{e.title} · {t.date(e.date, "D MMM")}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="r-pkg" className="label">{t("Ticket")}</label>
        <select id="r-pkg" className="input" value={form.pkg} onChange={set("pkg")} disabled={!event}>
          <option value="">{event ? t("Choose a ticket") : t("Choose the event first")}</option>
          {packages.map((p) => <option key={p._id} value={p._id}>{p.title} · {money(t, p.price, p.currency)}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="r-qty" className="label">{t("How many")}</label>
        <select id="r-qty" className="input" value={form.quantity} onChange={set("quantity")}>
          {Array.from({ length: MAX_TICKETS }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="r-phone" className="label">{t("Buyer's phone")}</label>
        <div className="relative">
          <span className="absolute inset-y-0 left-3 flex items-center text-sm text-ink-soft">+{COUNTRY_CODE}</span>
          <input id="r-phone" type="tel" inputMode="numeric" className="input pl-14" value={form.phone} onChange={set("phone")} />
        </div>
      </div>
      <EmailField id="r-email" label={t("Buyer's email")} autoComplete="off" required value={form.email} onChange={(email) => setForm((was) => ({ ...was, email }))} />
      <div><label htmlFor="r-name" className="label">{t("Buyer's name (optional)")}</label><input id="r-name" className="input" value={form.name} onChange={set("name")} /></div>
      <div>
        <label htmlFor="r-txn" className="label">{t("Transaction ID")}</label>
        <input id="r-txn" className="input" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={60} value={form.transactionId} onChange={set("transactionId")} />
      </div>
      <div>
        <label htmlFor="r-amount" className="label">{t("Amount received ({currency})", { currency: "BIF" })}</label>
        <input id="r-amount" type="number" min="0" inputMode="numeric" className="input" value={form.amount} onChange={set("amount")} />
        {due !== null && <p className="mt-1 text-xs text-ink-soft">{t("Amount due: {amount}", { amount: money(t, due) })}</p>}
      </div>
      {state.error && <div role="alert" className="notice-bad sm:col-span-2">{state.error}</div>}
      <div className="sm:col-span-2"><button type="submit" className="btn-primary" disabled={state.busy}>{state.busy ? t("Working...") : t("Record and send ticket")}</button></div>
      {asking}
    </form>
  );
}

/** What was decided: totals for each person, to set against the merchant records, then every payment. */
function Done({ isAdmin, canReverse, active, onReversed }) {
  const t = useT();
  const list = useListControls();
  const { data, error, loading, reload } = useServerList("/agent/payments", { view: "done", q: list.search, page: list.page, size: list.size }, { enabled: active, onPage: list.setPage });
  const [reversing, setReversing] = useState(null); // the payment whose reversal is open
  if (error) return <div role="alert" className="notice-bad">{error}</div>;
  if (!data) return <Loader />;
  const { payments, totals = [] } = data;
  const everything = !list.search && data.total === 0;
  return (
    <div className="space-y-5">
      {totals.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>{isAdmin ? t("Confirmed by") : t("Your confirmations")}</th><th className="num">{t("Payments")}</th><th className="num">{t("Entered directly")}</th><th className="num">{t("Amount")}</th></tr></thead>
            <tbody>
              {totals.map((row) => (
                <tr key={`${row.name}-${row.currency}`}>
                  <td className="font-medium">{row.name}</td>
                  <td className="num">{row.payments}</td>
                  <td className="num">{row.direct}</td>
                  <td className="num nowrap">{money(t, row.amount, row.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {everything ? (
        <div className="card p-6 text-sm text-ink-soft">{t("Nothing has been confirmed or rejected yet.")}</div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 items-end">
            <SearchField id="done-search" value={list.text} onChange={list.setText} placeholder={t("Transaction ID, merchant, phone, buyer or event")} />
            <PerPage id="done-size" value={list.size} onChange={list.setSize} />
          </div>
          {payments.length === 0 ? (
            <div className="card p-6 text-sm text-ink-soft">{t("No payments match.")} <button type="button" className="link" onClick={list.clear}>{t("Show all")}</button></div>
          ) : (
            <>
              <div className={`card overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
                <table className="data-table">
                  <thead><tr><th>{t("Transaction ID")}</th><th>{t("Merchant")}</th><th>{t("Result")}</th><th className="num">{t("Amount")}</th><th>{t("By")}</th><th>{t("When")}</th><th>{t("Phone")}</th><th>{t("Event")}</th><th>{t("Tickets")}</th></tr></thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.refId} className={p.status === "REVERSED" ? "bg-bad-soft" : undefined}>
                        <td className={`font-medium nowrap ${p.status === "REVERSED" ? "line-through" : ""}`}>{p.transactionId}</td>
                        <td className="nowrap">{merchantLabel(p.merchant)}</td>
                        <td className="nowrap">
                          <span className={STATUS[p.status]?.chip || "chip-muted"}>{STATUS[p.status] ? t(STATUS[p.status].label) : p.status}</span>
                          {p.direct && <span className="chip-muted ml-1">{t("Direct")}</span>}
                          {p.reversal && (
                            <div className="mt-1 w-52 whitespace-normal text-xs text-bad">
                              {t("By {name}, {date}: {reason}", { name: p.reversal.by ? t(p.reversal.by) : "—", date: when(t, p.reversal.at), reason: p.reversal.reason })}
                            </div>
                          )}
                          {canReverse && p.status === "SUCCESSFUL" && (
                            <div className="mt-1"><button type="button" className="link text-xs !text-bad" aria-label={t("Reverse payment {txn}", { txn: p.transactionId })} onClick={() => setReversing(p)}>{t("Reverse…")}</button></div>
                          )}
                        </td>
                        <td className={`num nowrap ${p.status === "REVERSED" ? "line-through" : ""}`}>{money(t, p.amount, p.currency)}</td>
                        <td className="nowrap">{p.decidedBy ? t(p.decidedBy) : "—"}</td>
                        <td className="nowrap text-ink-soft">{p.decidedAt ? when(t, p.decidedAt) : "—"}</td>
                        <td className="nowrap tabular-nums">+{p.phone}</td>
                        <td className="min-w-40">{p.event?.title}</td>
                        <td className={`nowrap ${p.status === "REVERSED" ? "line-through" : ""}`}>{p.tickets.join(", ") || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pager {...placeOf(data, payments.length)} onPage={list.setPage} />
            </>
          )}
        </div>
      )}
      {reversing && (
        <ReverseDialog
          payment={reversing}
          onClose={() => setReversing(null)}
          onReversed={(message) => { setReversing(null); reload(); onReversed(message); }}
        />
      )}
    </div>
  );
}

function Desk({ user }) {
  const t = useT();
  const [tab, setTab] = useState("register"); // recording a sale is what agents come here to do
  const [notice, setNotice] = useState(null);
  const [mine, setMine] = useState(null); // { merchants, pointOfSale }: the codes this person handles
  const [mineError, setMineError] = useState(null);
  const list = useListControls();
  const lastSale = useRef({});
  const noticeBox = useRef(null);
  const queue = useServerList("/agent/payments", { q: list.search, page: list.page, size: list.size }, { refreshMs: REFRESH_MS, onPage: list.setPage });
  const waiting = queue.data;
  const error = queue.error;
  const agent = user.role === "agent";

  // Read again on each tab, so a code the admin has just given shows without a reload.
  useEffect(() => {
    api.get("/agent/desk")
      .then((data) => { setMine(data); setMineError(null); })
      .catch((err) => setMineError(`${err.message || err}`));
  }, [tab]);

  const finished = (message) => {
    if (message) setNotice(message);
    queue.reload();
  };
  // A recorded sale is shown where it now is: at the top of what was decided.
  const recorded = (message) => {
    setTab("done");
    finished(message);
  };
  // The button that was pressed may be far down the page.
  useEffect(() => {
    noticeBox.current?.scrollIntoView({ block: "nearest" });
  }, [notice]);
  const everyone = !list.search;
  const tabs = [["waiting", waiting && everyone ? t("Waiting ({count})", { count: waiting.total }) : t("Waiting")], ["register", t("Register a payment")], ["done", t("Done")]];

  return (
    <main className="page py-7 space-y-5">
      {can(user, "payments.view") && <Breadcrumb items={[[t("Payments"), "/admin/payments"], [t("Merchant payments")]]} />}
      <div className="space-y-1 max-w-3xl">
        <h1 className="page-title">{t("Merchant payments")}</h1>
        <p className="text-sm text-ink-soft">
          {t("Confirm a payment only after you have found its transaction ID, amount and phone number in the TikMoney records of its merchant code. A screenshot or message shown by a buyer is not proof.")}
        </p>
        {agent && mine?.pointOfSale && (
          <p className="text-sm">
            {t("Point of sale: {name}, {address}", { name: <span className="font-medium">{mine.pointOfSale.name}</span>, address: mine.pointOfSale.address })}
          </p>
        )}
        {agent && mine?.merchants.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            {t("Your merchant codes:")}
            {mine.merchants.map((m) => <span key={m._id} className="chip-muted !whitespace-normal break-words">{merchantLabel(m)}</span>)}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line">
        <div role="tablist" aria-label={t("Merchant payments")} className="tabs !border-b-0">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className="tab" onClick={() => { setTab(id); setNotice(null); }}>{label}</button>
          ))}
        </div>
        {tab === "waiting" && <button type="button" className="btn-ghost btn-sm mb-2" onClick={queue.reload}>{t("Refresh")}</button>}
      </div>
      {notice && (
        <div ref={noticeBox} role="status" className="notice-ok scroll-mt-24 flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 break-words">{notice}</span>
          {tab === "done" && <button type="button" className="link" onClick={() => { setTab("register"); setNotice(null); }}>{t("Register another payment")}</button>}
        </div>
      )}
      {agent && mine && mine.merchants.length === 0 && tab !== "register" && <p className="notice-warn">{t("You have no merchant code yet, so no payments show here. Ask the admin to give you one.")}</p>}
      {error && tab === "waiting" && <div role="alert" className="notice-bad">{error}</div>}

      {tab === "waiting" && (
        !waiting ? !error && <Loader /> : waiting.total === 0 && everyone ? (
          <div className="card p-6 text-sm text-ink-soft">
            {agent ? t("No payments are waiting on your merchant codes and events. This list refreshes by itself.") : t("No payments are waiting. This list refreshes by itself.")}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 items-end">
              <SearchField id="waiting-search" value={list.text} onChange={list.setText} placeholder={t("Transaction ID, merchant, phone, buyer or event")} />
            </div>
            {waiting.payments.length === 0 ? (
              <div className="card p-6 text-sm text-ink-soft">{t("No waiting payment matches.")} <button type="button" className="link" onClick={list.clear}>{t("Show all")}</button></div>
            ) : (
              <>
                <div className="space-y-4">{waiting.payments.map((p) => <Waiting key={p.refId} payment={p} onDone={finished} />)}</div>
                <Pager {...placeOf(waiting, waiting.payments.length)} onPage={list.setPage} />
              </>
            )}
          </div>
        )
      )}
      {tab === "register" && (
        mine ? <Register merchants={mine.merchants} isAdmin={!agent} kept={lastSale} onDone={recorded} />
          : mineError ? <div role="alert" className="notice-bad">{mineError}</div> : <Loader />
      )}
      {tab === "done" && <Done isAdmin={can(user, "revenue")} canReverse={user.role === "admin"} active onReversed={finished} />}
    </main>
  );
}

/** Where agents (on their events) and admins (on all) handle merchant code payments. */
export default function AgentPage() {
  const t = useT();
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    const read = () => setUser(getSession()?.user || null);
    read();
    return onSessionChange(read);
  }, []);

  if (user === undefined) return null;
  if (!user) {
    return (
      <AuthShell>
        <p className="text-sm text-ink-soft">{t("Agents: log in to confirm payments.")}</p>
        <Admin dashboard={false} onLogin={(u) => setUser(u)} />
      </AuthShell>
    );
  }
  if (user.role === "platform" && !can(user, "desk")) return <NoAccess user={user} />;
  if (user.role !== "agent" && !isPlatform(user)) {
    return (
      <Message title={t("Agents only")} text={t("This page is for agents who confirm merchant code payments.")}>
        <Link href="/" className="btn-primary">{t("Back to events")}</Link>
      </Message>
    );
  }
  return <Desk user={user} />;
}
