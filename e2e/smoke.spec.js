// @ts-check
const path = require("path");
const { test, expect } = require("@playwright/test");
// The backend's own driver: the test database is the backend's.
const mongoose = require(path.join(__dirname, "../../tickets-backend/node_modules/mongoose"));

const API = "http://localhost:8089";
const suffix = Date.now();
const TINY_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
let seeds = 0;

const admin = { email: `admin-${suffix}@example.com`, password: "admin-pass-1" };

const login = async (request, who) => {
  const res = await request.post(`${API}/users/login`, { data: { username: who.email, password: who.password } });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).token;
};

/** There is no way to make an admin from outside, so the test's admin is promoted in the database. */
test.beforeAll(async ({ request }) => {
  const made = await request.post(`${API}/users/register`, { data: { firstName: "Test", ...admin, organisation: "Platform" } });
  expect(made.ok()).toBeTruthy();
  const db = await mongoose.createConnection(process.env.E2E_DB).asPromise();
  await db.collection("users").updateOne({ email: admin.email }, { $set: { role: "admin", status: "active" } });
  // Merchants left by an earlier run would add a second payment method to every checkout.
  await db.collection("merchants").deleteMany({});
  await db.collection("points_of_sales").deleteMany({});
  // Agents of earlier runs would push this run's agent off the first page of the Team list.
  await db.collection("users").deleteMany({ role: "agent" });
  await db.close();
});

/** What the admin does on the platform page, straight through the API. */
async function setStatus(request, email, status) {
  const headers = { Authorization: `Bearer ${await login(request, admin)}` };
  const { organisers } = await (await request.get(`${API}/admin/overview`, { headers })).json();
  const account = organisers.find((o) => o.email === email);
  const res = await request.put(`${API}/admin/users/${account._id}/status`, { headers, data: { status } });
  expect(res.ok()).toBeTruthy();
}

/** The gate opens 12 hours before the start, so an event is brought near in the database before anyone is admitted. */
let opened = [];
async function moveEvents(slugs, start) {
  const db = await mongoose.createConnection(process.env.E2E_DB).asPromise();
  await db.collection("events").updateMany({ slug: { $in: slugs } }, { $set: { date: new Date(start), endDate: new Date(start + 6 * 60 * 60 * 1000) } });
  await db.close();
}
async function openGates(event) {
  opened.push(event.slug);
  await moveEvents([event.slug], Date.now() + 60 * 60 * 1000);
}
// Back to its far date afterwards: every test's event has the same title, and a near one would be listed first.
test.afterEach(async () => {
  if (opened.length) await moveEvents(opened, Date.parse("2030-03-15T19:00:00.000Z"));
  opened = [];
});

/** Register a fresh organiser and one event straight through the API so each UI test starts from a known state. */
async function seed(request) {
  const organiser = {
    firstName: "Smoke",
    lastName: "Owner",
    email: `smoke-${suffix}-${++seeds}@example.com`,
    password: "smoke-pass-1",
    organisation: "Smoke Events",
  };
  const reg = await request.post(`${API}/users/register`, { data: organiser });
  expect(reg.ok()).toBeTruthy();
  await setStatus(request, organiser.email, "active");
  const token = await login(request, organiser);
  const ev = await request.post(`${API}/events`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      title: `Smoke Concert ${suffix}`,
      artist: "The Smoke Band",
      date: "2030-03-15T19:00:00.000Z",
      location: "City Arena",
      imageUrl: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=800",
      packages: [
        { title: "Regular", price: 5000, currency: "BIF" },
        { title: "VIP", price: 20000, currency: "BIF" },
      ],
    },
  });
  expect(ev.ok()).toBeTruthy();
  return { token, event: await ev.json(), organiser };
}

test("buy a ticket, open it from its link, scan it, see it on the dashboard", async ({ page, request }) => {
  const { event, organiser } = await seed(request);

  // Home lists the event, with every ticket type and its price
  await page.goto("/");
  await expect(page.getByRole("heading", { name: event.title }).first()).toBeVisible();
  const card = page.getByRole("article").filter({ hasText: event.title }).first();
  await expect(card.getByRole("listitem")).toHaveText([/Regular\s*5,000 BIF/, /VIP\s*20,000 BIF/]);

  // The card leads to the event's readable address, and the API never hands out a database id
  expect(event._id).not.toMatch(/^[0-9a-f]{24}$/);
  await expect(card.getByRole("link", { name: "Buy ticket" })).toHaveAttribute("href", `/events/${event.slug}`);
  await page.goto(`/events/${event.slug.toUpperCase()}`);
  await expect(page).toHaveURL(`/events/${event.slug}`);

  // Event page: pick VIP and pay
  // Two tickets on sale: nothing is chosen for the buyer, and the page says what to do.
  await expect(page.getByText("Choose a ticket to continue.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);
  await page.getByRole("radio", { name: /VIP/ }).click();
  await page.getByRole("button", { name: "Pay 20,000 BIF" }).click();
  // The tickets give way to the payment: one method here, so it is already chosen
  await expect(page.getByRole("radio", { name: /VIP/ })).toHaveCount(0);
  await page.getByLabel("Enter a telephone number for payment").fill("79 123 456");
  await page.getByRole("button", { name: /^Pay / }).click();

  // Mock payments confirm within seconds
  const ticketLink = page.getByRole("link", { name: /^Ticket [0-9A-Z]{4}-[0-9A-Z]{4}$/ });
  await expect(ticketLink).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Test mode: no money was taken")).toBeVisible();
  const ticketHref = await ticketLink.getAttribute("href");
  const code = (await ticketLink.textContent()).replace("Ticket ", "").trim();
  expect(ticketHref).toBe(`/tickets/${code.replace("-", "")}?showOnly=1`);

  // Buyer view of the ticket
  await page.goto(ticketHref);
  await expect(page.getByText(code)).toBeVisible();
  await expect(page.getByText("Valid", { exact: true })).toBeVisible();

  // Gate: open the ticket without showOnly, log in inline, consume
  await page.goto(ticketHref.replace("?showOnly=1", ""));
  await page.getByLabel("Your username").fill(organiser.email);
  await page.getByLabel("Password").fill(organiser.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  // Too early: the refusal is shown and the question closes
  await page.getByRole("button", { name: "Admit ticket" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Entry is not open yet" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toHaveCount(0);

  await openGates(event);
  await page.getByRole("button", { name: "Admit ticket" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Ticket already used")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Entry is not open yet" })).toHaveCount(0);

  // Organiser dashboard counts it
  await page.goto(`/organiser/events/${event.slug}`);
  await expect(page.getByRole("heading", { name: event.title })).toBeVisible();
  const tile = (name) => page.getByRole("group", { name, exact: true });
  await expect(tile("Paid tickets").getByText("1", { exact: true })).toBeVisible();
  await expect(tile("Complimentary").getByText("0", { exact: true })).toBeVisible();
  await expect(tile("Checked in").getByText("1", { exact: true })).toBeVisible();
  await expect(tile("Revenue")).toContainText("20,000 BIF");
  await expect(page.getByRole("region", { name: "Revenue by package" })).toContainText("20,000 BIF · 100%");
  // Every package has its row, sold or not
  await expect(page.getByRole("row", { name: /^Regular/ })).toContainText("0 BIF");
});

test("a new organiser waits for activation, creates an event, and loses access when deactivated", async ({ page, request, browser }) => {
  await page.goto("/signup");
  await page.getByLabel("Organisation or promoter name").fill("UI Org");
  await page.getByLabel("First name").fill("Aline");
  await page.getByLabel("Email (your username)").fill(`ui-${suffix}@example.com`);
  await page.getByLabel("Password").fill("ui-pass-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Account created" })).toBeVisible();
  await expect(page.getByText("awaiting approval")).toBeVisible();

  // Not yet activated: the right password is not enough
  const signIn = async (on) => {
    await on.getByLabel("Your username").fill(`ui-${suffix}@example.com`);
    await on.getByLabel("Password").fill("ui-pass-123");
    await on.getByRole("button", { name: "Sign in" }).click();
  };
  await page.goto("/organiser");
  await signIn(page);
  await expect(page.getByRole("alert").filter({ hasText: "awaiting approval" })).toBeVisible();

  // The admin activates the account on the platform page
  const desk = await (await browser.newContext()).newPage();
  await desk.goto("/admin");
  await desk.getByLabel("Your username").fill(admin.email);
  await desk.getByLabel("Password").fill(admin.password);
  await desk.getByRole("button", { name: "Sign in" }).click();
  await expect(desk.getByRole("button", { name: /^Account:/ })).toBeVisible();
  await desk.goto("/admin/platform");
  const row = desk.getByRole("article", { name: `ui-${suffix}@example.com` });
  await expect(row.getByText("Pending", { exact: true })).toBeVisible();
  const approvals = desk.getByRole("region", { name: "Waiting for approval" });
  await approvals.getByRole("button", { name: `Approve ui-${suffix}@example.com` }).click();
  await desk.getByRole("button", { name: "Activate account" }).click();
  await expect(row.getByText("Active", { exact: true })).toBeVisible();

  await signIn(page);
  await expect(page.getByText("No events yet")).toBeVisible();

  await page.goto("/organiser/events/new");
  await page.getByLabel("Event title").fill(`UI Event ${suffix}`);
  await page.getByLabel("Artist or headline act").fill("Someone");
  await page.getByLabel("Venue").fill("Gitega");
  await page.getByLabel("Start date and time").fill("2030-05-01T18:00");
  await page.getByLabel("End date and time").fill("2030-05-01T23:00");
  await page.getByLabel("Upload poster").setInputFiles({ name: "poster.png", mimeType: "image/png", buffer: Buffer.from(TINY_PNG, "base64") });
  const preview = page.getByRole("img", { name: "Poster preview" });
  await expect(preview).toHaveAttribute("src", new RegExp(`^${API}/uploads/posters/.+\\.jpg$`));
  // The browser really loads it from the API, which is another origin than the website.
  await expect.poll(() => preview.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByLabel("Price").first().fill("3000");
  await page.getByRole("button", { name: "Publish event" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publish event" }).click();
  await expect(page).toHaveURL(/\/organiser\/events\/ui-event-\d+$/);
  await expect(page.getByRole("heading", { name: `UI Event ${suffix}` })).toBeVisible();

  // The public page shows the uploaded poster through the website's image resizer.
  await page.goto(page.url().replace("/organiser", ""));
  const poster = page.getByRole("img", { name: `Poster for UI Event ${suffix}` });
  await expect.poll(() => poster.evaluate((img) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  // One ticket on sale: it is already selected, with the payment form showing.
  await expect(page.getByRole("radio", { name: /Regular/ })).toBeChecked();
  await expect(page.getByRole("button", { name: "Pay 3,000 BIF" })).toBeVisible();

  // Deactivated midway: the event leaves the public site and the next click signs the organiser out
  const eventUrl = page.url();
  await setStatus(request, `ui-${suffix}@example.com`, "deactivated");
  await page.goto(eventUrl);
  await expect(page.getByRole("heading", { name: `UI Event ${suffix}` })).toHaveCount(0);
  await page.goto("/organiser");
  await expect(page.getByRole("alert").filter({ hasText: "deactivated" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();

  // Reactivated: everything is back
  await desk.reload();
  await row.getByRole("button", { name: "Manage UI Org" }).click();
  const organiserPanel = desk.getByRole("dialog", { name: "UI Org" });
  await organiserPanel.getByRole("button", { name: "Activate" }).click();
  await desk.getByRole("button", { name: "Activate account" }).click();
  await expect(organiserPanel.getByText("Active", { exact: true })).toBeVisible();
  // A new email is a new login, so saving it asks first
  await organiserPanel.getByLabel("Email (their username)").fill(`moved-${suffix}@example.com`);
  await organiserPanel.getByRole("button", { name: "Save changes" }).click();
  await desk.getByRole("dialog", { name: `Change their login to moved-${suffix}@example.com?` }).getByRole("button", { name: "Keep editing" }).click();
  await organiserPanel.getByLabel("Email (their username)").fill(`ui-${suffix}@example.com`);
  await organiserPanel.getByRole("button", { name: "Close" }).click();
  await expect(row.getByText("Active", { exact: true })).toBeVisible();
  await signIn(page);
  await expect(page.getByText(`UI Event ${suffix}`).first()).toBeVisible();
  await page.goto(eventUrl);
  await expect(page.getByRole("button", { name: "Pay 3,000 BIF" })).toBeVisible();
});

test("gate staff created by an organiser can admit a ticket from the scan page", async ({ page, request }) => {
  const { token, event } = await seed(request);
  // one ticket via mock payment
  const pay = await request.post(`${API}/payments/start`, {
    data: { provider: "mock", eventId: event._id, packageId: event.packages[0]._id, quantity: 1, phone: "79000111" },
  });
  expect(pay.ok()).toBeTruthy();
  const { tickets } = await pay.json();
  // The code as the SMS shows it, typed in small letters
  const code = `${tickets[0].code.slice(0, 4)}-${tickets[0].code.slice(4)}`;

  const staffEmail = `gate-${suffix}@example.com`;
  const created = await request.post(`${API}/users/staff`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { firstName: "Gate", email: staffEmail, password: "gate-pass-1", events: [event._id] },
  });
  expect(created.ok()).toBeTruthy();

  await page.goto("/scan");
  await page.getByLabel("Your username").fill(staffEmail);
  await page.getByLabel("Password").fill("gate-pass-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Scan tickets" })).toBeVisible();
  // One assigned event: it is already chosen, no picker in the way
  await expect(page.getByText("Scanning for")).toBeVisible();

  // The event is years away: nobody gets in yet, and the screen says from when
  await page.getByLabel("Ticket code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Admit" }).click();
  await expect(page.getByText("Entry not open yet").first()).toBeVisible();
  await expect(page.getByText(/It opens Fri 15 Mar 2030/).first()).toBeVisible();

  await openGates(event);
  await page.getByLabel("Ticket code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Admit" }).click();
  await expect(page.getByText(`Admit ticket ${code}`).first()).toBeVisible();

  // second scan is refused
  await page.getByLabel("Ticket code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Admit" }).click();
  await expect(page.getByText("Already used").first()).toBeVisible();
});

test("upcoming events on the home page slide a screenful at a time, by themselves or by the arrows", async ({ page, request }) => {
  for (let i = 0; i < 4; i += 1) await seed(request);
  await page.goto("/");
  const slider = page.getByRole("region", { name: "Upcoming events" });
  const row = slider.locator(".slider-track");
  const at = () => row.evaluate((el) => Math.round(el.scrollLeft));
  const end = () => row.evaluate((el) => el.scrollWidth - el.clientWidth);
  await slider.scrollIntoViewIfNeeded();
  expect(await at()).toBe(0);
  // It waits while someone is looking at a card
  await row.hover();
  await page.waitForTimeout(7000);
  expect(await at()).toBe(0);
  // Left alone, it moves on
  await page.mouse.move(0, 0);
  await expect.poll(at, { timeout: 15000 }).toBeGreaterThan(0);
  // Stopped, it stays where the arrows put it
  await slider.getByRole("button", { name: "Stop the events sliding" }).click();
  await slider.getByRole("button", { name: "Previous events" }).click();
  await expect.poll(at).toBe(0);
  await slider.getByRole("button", { name: "Previous events" }).click();
  const last = await end();
  await expect.poll(at).toBeGreaterThan(last - 3);
  await slider.getByRole("button", { name: "Next events" }).click();
  await expect.poll(at).toBe(0);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(7000);
  expect(await at()).toBe(0);
});

test("anyone can check a ticket on the event page: not used, used, or invalid", async ({ page, request }) => {
  const { token, event } = await seed(request);
  const headers = { Authorization: `Bearer ${token}` };
  const [ticket] = await (await request.post(`${API}/events/${event._id}/complimentary`, { headers, data: { packageId: event.packages[0]._id, quantity: 1, email: "guest@example.com", phone: "25779555999" } })).json();
  await page.goto(`/events/${event.slug}`);
  const box = page.getByRole("region", { name: "Check a ticket" });
  const code = box.getByLabel("Ticket code");
  const submit = box.getByRole("button", { name: "Check ticket" });
  const answer = box.getByRole("status");

  await submit.click();
  await expect(box.getByRole("alert")).toHaveText("Enter the ticket code.");
  await code.fill("abc");
  await submit.click();
  await expect(box.getByRole("alert")).toContainText("A ticket code has 8 letters and numbers");

  // Typed in small letters with a space
  await code.fill(`${ticket.code.slice(0, 4).toLowerCase()} ${ticket.code.slice(4).toLowerCase()}`);
  await submit.click();
  await expect(answer).toContainText("Valid – Not used");
  await expect(answer).toContainText(`${ticket.code.slice(0, 4)}-${ticket.code.slice(4)}`);
  await expect(answer).toContainText("Regular");
  // Nothing about the holder, no QR and no way to the ticket
  await expect(box).not.toContainText("79555999");
  await expect(box.getByRole("img")).toHaveCount(0);
  await expect(box.getByRole("link")).toHaveCount(0);
  // The answer goes as soon as the code is changed
  await code.fill("ZZZZ-ZZZ");
  await expect(answer).toHaveText("");

  await code.fill("ZZZZ-ZZZZ");
  await code.press("Enter");
  await expect(answer).toContainText("Invalid ticket");

  // Admitted at the gate, then checked by the whole link from its SMS
  await openGates(event);
  expect((await request.post(`${API}/tickets/scan/${ticket.code}`, { headers })).ok()).toBeTruthy();
  await code.fill(`Your ticket: localhost:3009/t/${ticket.code}`);
  await submit.click();
  await expect(answer).toContainText("Valid – Used");
  await expect(answer).toContainText("Someone already entered with this ticket on ");

  // A failure to reach the server is never shown as an invalid ticket
  await page.route("**/check", (route) => route.abort());
  await code.fill(ticket.code);
  await submit.click();
  await expect(box.getByRole("alert")).toContainText("could not be checked");
  await expect(answer).toHaveText("");
});

test("the number of tickets goes up to ten, and no higher than what is left", async ({ page, request }) => {
  const { token } = await seed(request);
  const made = await request.post(`${API}/events`, {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      title: `Many Tickets ${suffix}`,
      artist: "Someone",
      date: "2030-04-15T19:00:00.000Z",
      location: "City Arena",
      imageUrl: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=800",
      packages: [{ title: "Regular", price: 5000, currency: "BIF" }, { title: "VIP", price: 20000, currency: "BIF", capacity: 4 }],
    },
  });
  expect(made.ok()).toBeTruthy();
  const event = await made.json();
  await page.goto(`/events/${event.slug}`);
  await page.getByRole("radio", { name: /Regular/ }).click();
  const count = page.getByLabel("Tickets", { exact: true });
  await expect(count.locator("option")).toHaveCount(10);
  await page.getByRole("radio", { name: /VIP/ }).click();
  await expect(count.locator("option")).toHaveCount(4);
  await page.getByRole("radio", { name: /Regular/ }).click();
  await count.selectOption("10");
  await expect(page.getByRole("button", { name: "Pay 50,000 BIF" })).toBeVisible();
});

test("the menu follows the account, and the events page sorts events into tabs", async ({ page, request, browser }) => {
  const { token, event, organiser } = await seed(request);
  const headers = { Authorization: `Bearer ${token}` };
  const add = async (title, more = {}) => {
    const res = await request.post(`${API}/events`, {
      headers,
      data: { title, artist: "Someone", date: "2030-06-15T19:00:00.000Z", location: "Tab Hall", imageUrl: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=800", packages: [], ...more },
    });
    expect(res.ok()).toBeTruthy();
    return res.json();
  };
  const say = async (made, action) => expect((await request.post(`${API}/events/${made._id}/status`, { headers, data: { action } })).ok()).toBeTruthy();
  await add(`Draft Night ${suffix}`, { published: false, date: "2030-07-15T19:00:00.000Z" });
  await say(await add(`Moved Night ${suffix}`, { date: "2030-08-15T19:00:00.000Z" }), "postpone");
  await say(await add(`Dropped Night ${suffix}`), "cancel");
  // The API takes no event in the past, so one is moved there in the database.
  const old = await add(`Old Night ${suffix}`);
  const db = await mongoose.createConnection(process.env.E2E_DB).asPromise();
  await db.collection("events").updateOne({ slug: old.slug }, { $set: { date: new Date("2020-06-15T19:00:00Z"), endDate: new Date("2020-06-15T23:00:00Z") } });
  await db.close();

  const signIn = async (on, who) => {
    await on.goto("/organiser");
    await on.getByLabel("Your username").fill(who.email);
    await on.getByLabel("Password").fill(who.password);
    await on.getByRole("button", { name: "Sign in" }).click();
    await expect(on.getByRole("button", { name: /^Account:/ })).toBeVisible();
  };
  await signIn(page, organiser);

  const menu = page.getByRole("navigation", { name: "Main" });
  await expect(menu.getByRole("link")).toHaveText(["Events", "Team", "Scan tickets"]);
  await expect(menu.getByRole("link", { name: "Events" })).toHaveAttribute("aria-current", "page");

  const titles = page.getByRole("article").getByRole("heading");
  const tab = (name) => page.getByRole("group", { name: "Show events" }).getByRole("button", { name: new RegExp(`^${name}`) });
  // Drafts and postponed events are still to come, so they show under Upcoming too, labelled.
  await expect(tab("Upcoming")).toHaveText("Upcoming · 3");
  await expect(titles).toHaveText([`Moved Night ${suffix}`, `Draft Night ${suffix}`, event.title]);
  await expect(page.getByRole("article").filter({ hasText: "Draft Night" }).getByText("Draft", { exact: true })).toBeVisible();
  await expect(page.getByRole("article").filter({ hasText: "Moved Night" }).getByText("Postponed", { exact: true })).toBeVisible();
  for (const [name, title] of [["Past", "Old"], ["Cancelled", "Dropped"], ["Postponed", "Moved"], ["Drafts", "Draft"]]) {
    await tab(name).click();
    await expect(tab(name)).toHaveText(`${name} · 1`);
    await expect(titles).toHaveText([`${title} Night ${suffix}`]);
  }

  await tab("Upcoming").click();
  await page.getByLabel("Search events or venues").fill("tab hall");
  await expect(titles).toHaveCount(2);
  await page.getByLabel("Search events or venues").fill("nowhere at all");
  await page.getByRole("button", { name: "Clear the search" }).click();
  await expect(titles).toHaveCount(3);

  await menu.getByRole("link", { name: "Team" }).click();
  await expect(page.getByRole("heading", { name: "Team" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Team" })).toHaveAttribute("aria-current", "page");
  await expect(menu.getByRole("link", { name: "Events" })).not.toHaveAttribute("aria-current", "page");

  // The admin's menu; merchant payments are reached from Payments and keep it highlighted.
  const desk = await (await browser.newContext()).newPage();
  await signIn(desk, admin);
  const adminMenu = desk.getByRole("navigation", { name: "Main" });
  await expect(adminMenu.getByRole("link")).toHaveText(["Overview", "Events", "Payments", "Team", "Merchants", "Scan tickets"]);
  await adminMenu.getByRole("link", { name: "Payments" }).click();
  await desk.getByRole("link", { name: "Merchant payments" }).click();
  await expect(desk).toHaveURL("/agent");
  await expect(adminMenu.getByRole("link", { name: "Payments" })).toHaveAttribute("aria-current", "page");
});

test("an event's sections, its More menu and a duplicate; the admin's payments", async ({ page, request, browser }) => {
  const { token, event, organiser } = await seed(request);
  const headers = { Authorization: `Bearer ${token}` };
  const paid = await request.post(`${API}/payments/start`, {
    data: { provider: "mock", eventId: event._id, packageId: event.packages[0]._id, quantity: 2, phone: "79555123" },
  });
  expect(paid.ok()).toBeTruthy();
  const gateEmail = `door-${suffix}@example.com`;
  expect((await request.post(`${API}/users/staff`, { headers, data: { firstName: "Door", email: gateEmail, password: "gate-pass-1", events: [] } })).ok()).toBeTruthy();

  const signIn = async (on, who) => {
    await on.goto("/organiser");
    await on.getByLabel("Your username").fill(who.email);
    await on.getByLabel("Password").fill(who.password);
    await on.getByRole("button", { name: "Sign in" }).click();
    await expect(on.getByRole("button", { name: /^Account:/ })).toBeVisible();
  };
  await signIn(page, organiser);
  // Signed-in work screens have no public footer
  await expect(page.locator("body > footer")).toBeHidden();

  await page.goto(`/organiser/events/${event.slug}`);
  const sections = page.getByRole("navigation", { name: "Event sections" });
  await expect(sections.getByRole("link")).toHaveText(["Overview", "Packages", "Attendees", "Complimentary", "Messages", "Gate staff", "Staff badges"]);
  const open = async (name) => {
    await sections.getByRole("link", { name }).click();
    await expect(sections.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
  };

  await open("Packages");
  await expect(page.getByRole("row", { name: /^Regular/ })).toContainText("5,000 BIF");
  await open("Attendees");
  await expect(page.getByRole("button", { name: "Download CSV" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Tickets" }).getByRole("row")).toHaveCount(3);
  await open("Complimentary");
  // No ticket without an email to send it to
  await page.getByRole("button", { name: "Issue tickets" }).click();
  await expect(page.getByText("Enter an email address")).toBeVisible();
  await page.getByLabel("Email for the tickets").fill("guest@example.com");
  // Issuing asks first, saying what will happen; backing out issues nothing
  await page.getByRole("button", { name: "Issue tickets" }).click();
  const sure = page.getByRole("dialog", { name: "Issue 1 free Regular ticket?" });
  await expect(sure).toContainText("No phone number, so no SMS is sent.");
  await sure.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText(/^Issued /)).toHaveCount(0);
  await page.getByRole("button", { name: "Issue tickets" }).click();
  await sure.getByRole("button", { name: "Issue 1 ticket" }).click();
  // The new ticket is shown where it now is: at the top of the attendees
  await expect(sections.getByRole("link", { name: "Attendees" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText(/^Issued 1 ticket:/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Tickets" }).getByRole("row")).toHaveCount(4);
  await page.getByRole("link", { name: "Issue more tickets" }).click();
  await expect(page.getByLabel("Email for the tickets")).toHaveValue("");
  await open("Messages");
  await expect(page.getByRole("button", { name: "Send SMS" })).toBeVisible();
  await open("Gate staff");
  await page.getByRole("button", { name: `Add ${gateEmail}` }).click();
  await expect(page.getByRole("button", { name: `Take off ${gateEmail}` })).toBeVisible();
  await expect(page.getByText("On this event", { exact: true })).toBeVisible();
  // Taking someone off asks first
  await page.getByRole("button", { name: `Take off ${gateEmail}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Keep them on" }).click();
  // The section is in the address, so a reload stays on it
  await page.reload();
  await expect(page.getByRole("button", { name: `Take off ${gateEmail}` })).toBeVisible();
  await open("Staff badges");
  await expect(page.getByRole("heading", { name: "Staff badges" })).toBeVisible();
  await open("Overview");
  await expect(page.getByRole("group", { name: "Complimentary", exact: true }).getByText("1", { exact: true })).toBeVisible();

  // More: postpone, take it back
  const status = page.getByRole("region", { name: "Event status" });
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Postpone event" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Postpone event" }).click();
  await expect(status.getByText("Postponed", { exact: true })).toBeVisible();
  await status.getByRole("button", { name: "Undo postponement" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Put it back on" }).click();
  await expect(status.getByText("Upcoming", { exact: true })).toBeVisible();

  // More: duplicate. The form is filled but for the dates, and nothing exists until it is published.
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("link", { name: "Duplicate event" }).click();
  await expect(page.getByText(`Copied from ${event.title}`)).toBeVisible();
  await expect(page.getByLabel("Event title")).toHaveValue(event.title);
  await expect(page.getByLabel("Venue")).toHaveValue("City Arena");
  await expect(page.getByLabel("Price").first()).toHaveValue("5000");
  await expect(page.getByLabel("Start date and time")).toHaveValue("");
  const mine = async () => (await (await request.get(`${API}/events/mine`, { headers })).json()).length;
  expect(await mine()).toBe(1);
  await page.getByLabel("Start date and time").fill("2031-01-01T18:00");
  await page.getByLabel("End date and time").fill("2031-01-01T23:00");
  await page.getByRole("button", { name: "Publish event" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publish event" }).click();
  // The copy gets an address of its own
  await expect(page).toHaveURL(/\/organiser\/events\/smoke-concert-[\d-]+$/);
  expect(page.url()).not.toMatch(new RegExp(`/${event.slug}$`));
  await expect(page.getByRole("group", { name: "Paid tickets", exact: true }).getByText("0", { exact: true })).toBeVisible();
  expect(await mine()).toBe(2);

  // Taking a public event off the site asks first
  await page.goto(`/organiser/events/${event.slug}/edit`);
  await page.getByRole("checkbox", { name: /^Published/ }).uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  const hide = page.getByRole("dialog", { name: /off the public site\?$/ });
  await hide.getByRole("button", { name: "Keep it public" }).click();
  await expect(hide).toHaveCount(0);
  await expect(page).toHaveURL(/\/edit$/);

  // Sending a ticket again asks first, and backing out sends nothing; Escape closes one window at a time
  await page.goto(`/organiser/events/${event.slug}?tab=attendees`);
  // A paid ticket: the free one issued above has no number to send to.
  await page.getByRole("row").filter({ hasText: "+25779555123" }).first().getByRole("button", { name: /^SMS and email for / }).click();
  const delivery = page.getByRole("dialog", { name: "Ticket delivery" });
  await delivery.getByRole("button", { name: "Send SMS again" }).click();
  const again = page.getByRole("dialog", { name: /^Send this ticket by SMS to \+257/ });
  await expect(again).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(again).toHaveCount(0);
  await expect(delivery).toBeVisible();
  await delivery.getByRole("button", { name: "Send SMS again" }).click();
  await again.getByRole("button", { name: "Send SMS" }).click();
  await expect(delivery).toContainText("Sent again 1 of 5 times.");
  await delivery.getByRole("button", { name: "Close" }).click();

  // Leaving a half-filled event form asks first
  await page.goto("/organiser/events/new");
  await page.getByLabel("Event title").fill("Half an event");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("dialog", { name: "Discard your changes?" }).getByRole("button", { name: "Discard" }).click();
  await expect(page).toHaveURL("/organiser");

  // The admin's payments: names, counts, filters, hidden digits and the export
  const desk = await (await browser.newContext()).newPage();
  await signIn(desk, admin);
  await desk.goto("/admin/payments");
  await desk.getByLabel("Event", { exact: true }).selectOption(event._id);
  const row = desk.getByRole("region", { name: "Payments" }).getByRole("row").filter({ hasText: event.title });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(`${event.title} · Regular`);
  await expect(row).toContainText("10,000 BIF");
  await expect(row).toContainText("+257 79••••23");
  await row.getByRole("button", { name: "+257 79••••23" }).click();
  await expect(row).toContainText("+25779555123");
  await expect(desk.getByRole("button", { name: "Paid 1" })).toBeVisible();
  await desk.getByRole("button", { name: "Failed 0" }).click();
  await expect(desk.getByText("No payments match.")).toBeVisible();
  await expect(desk.getByLabel("Status")).toHaveValue("FAILED");
  await desk.getByLabel("Status").selectOption("");
  await desk.getByLabel("Date").selectOption("custom");
  await desk.getByLabel("From").fill("2020-01-01");
  await desk.getByLabel("To", { exact: true }).fill("2020-01-02");
  await expect(desk.getByText("No payments match.")).toBeVisible();
  await desk.getByLabel("Date").selectOption("1");
  await expect(row).toHaveCount(1);
  const [file] = await Promise.all([desk.waitForEvent("download"), desk.getByRole("button", { name: "Export CSV" }).click()]);
  const csv = require("fs").readFileSync(await file.path(), "utf8").trim().split("\n");
  expect(csv).toHaveLength(2);
  expect(csv[1]).toContain(`${event.title},Regular,mock,SUCCESSFUL,10000,BIF,25779555123`);
});

test("merchant codes: the buyer chooses one, and the agent sees only theirs", async ({ page, request, browser }) => {
  const { event } = await seed(request);
  const one = { code: `A${suffix}`, name: `Bar Alpha ${suffix}` };
  const two = { code: `B${suffix}`, name: `Shop Beta ${suffix}` };
  const place = { name: `Zanzi Bar ${suffix}`, address: "Bujumbura, Avenue 18, Kabezi" };
  const agent = { email: `agent-${suffix}@example.com`, password: "agent-pass-1" };

  const signIn = async (on, who) => {
    await on.goto(who === admin ? "/organiser" : "/agent");
    await on.getByLabel("Your username").fill(who.email);
    await on.getByLabel("Password").fill(who.password);
    await on.getByRole("button", { name: "Sign in" }).click();
    await expect(on.getByRole("button", { name: /^Account:/ })).toBeVisible();
  };

  // The admin keeps merchants and points of sale
  const boss = await (await browser.newContext()).newPage();
  await signIn(boss, admin);
  await boss.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Merchants" }).click();
  await expect(boss.getByRole("heading", { name: "Merchants", level: 1 })).toBeVisible();
  const dialog = boss.getByRole("dialog");
  for (const merchant of [one, two]) {
    await boss.getByRole("button", { name: "Add merchant" }).click();
    await dialog.getByLabel("Merchant code").fill(merchant.code);
    await dialog.getByLabel("Merchant name").fill(merchant.name);
    await dialog.getByRole("button", { name: "Add merchant" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(boss.getByRole("article", { name: merchant.code })).toContainText(merchant.name);
  }
  await boss.getByRole("button", { name: "Add point of sale" }).click();
  await dialog.getByLabel("Point of sale name").fill(place.name);
  await dialog.getByLabel("Address").fill(place.address);
  await dialog.getByRole("button", { name: "Add point of sale" }).click();
  await expect(boss.getByRole("article", { name: place.name })).toContainText(place.address);

  // An agent is added a step at a time: account, point of sale and codes, then events
  await boss.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Team" }).click();
  await boss.getByRole("tab", { name: /^Agents/ }).click();
  await boss.getByRole("button", { name: "Add team" }).first().click();
  const add = boss.getByRole("dialog", { name: "Add a person" });
  await add.getByLabel("First name").fill("Aline");
  await add.getByLabel("Email (their username)").fill(agent.email);
  await add.getByLabel("Password").fill(agent.password);
  // Buyers call agents, so a number is asked for before going on
  await add.getByRole("button", { name: "Continue" }).click();
  await expect(add.getByRole("alert")).toContainText("phone number");
  await add.getByLabel("Phone number").fill("79 111 222");
  await add.getByRole("button", { name: "Continue" }).click();
  await add.getByRole("button", { name: "Continue" }).click();
  await expect(add.getByRole("alert")).toContainText("point of sale");
  await add.getByLabel("Point of sale").selectOption({ label: place.name });
  await add.getByRole("checkbox", { name: new RegExp(one.code) }).check();
  await add.getByRole("button", { name: "Continue" }).click();
  await add.getByRole("radio", { name: "Only the events chosen here" }).check();
  await add.getByRole("checkbox", { name: new RegExp(event.title) }).first().check();
  await add.getByRole("button", { name: "Add agent" }).click();
  const added = boss.getByRole("dialog", { name: "Aline has been added" });
  await expect(added).toContainText(agent.password);
  await added.getByRole("button", { name: "Done" }).click();
  const member = boss.getByRole("article", { name: agent.email });
  await expect(member).toContainText(place.name);
  await expect(member).toContainText(one.code);
  await expect(member).toContainText("+257 79111222");

  // Two buyers, each paying a different code
  const buy = async (merchant, transactionId) => {
    const buyer = await (await browser.newContext()).newPage();
    await buyer.goto(`/events/${event.slug}`);
    await buyer.getByRole("radio", { name: /Regular/ }).click();
    await buyer.getByRole("button", { name: "Pay 5,000 BIF" }).click();
    await buyer.getByRole("radio", { name: /Merchant code/ }).click();
    await buyer.getByLabel("Phone number you paid from").fill("79 222 333");
    await buyer.getByLabel("Transaction ID").fill(transactionId);
    const send = buyer.getByRole("button", { name: "I have paid, send for confirmation" });
    await send.click();
    await expect(buyer.getByRole("alert").filter({ hasText: "Choose the merchant code" })).toBeVisible();
    await buyer.getByRole("radio", { name: new RegExp(merchant.code) }).check();
    await expect(buyer.getByText(`merchant code ${merchant.code}.`)).toBeVisible();
    await send.click();
    await expect(buyer.getByText("Waiting for confirmation")).toBeVisible();
    await expect(buyer.getByText(`to merchant code ${merchant.code}`)).toBeVisible();
  };
  await buy(one, `ONE-${suffix}`);
  await buy(two, `TWO-${suffix}`);

  // The agent sees their point of sale and only the payment to their code
  await signIn(page, agent);
  // Recording a sale is open from the start; what buyers sent is one tab away
  await expect(page.getByRole("tab", { name: "Register a payment" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: /^Waiting/ }).click();
  await expect(page.getByText(place.address)).toBeVisible();
  const waiting = page.getByRole("article", { name: /^Payment / });
  await expect(waiting).toHaveCount(1);
  await expect(waiting).toContainText(`${one.code} · ${one.name}`);
  await waiting.getByLabel("Amount received (BIF)").fill("5000");
  await waiting.getByRole("button", { name: "Confirm and send ticket" }).click();
  await page.getByRole("dialog", { name: "Have you seen this payment?" }).getByRole("button", { name: "Yes, send the ticket" }).click();
  await expect(page.getByRole("status")).toContainText(`Confirmed ONE-${suffix}`);

  // Register a payment, with the only code already chosen
  await page.getByRole("tab", { name: "Register a payment" }).click();
  const register = page.getByRole("form", { name: "Register a payment" });
  await expect(register.getByLabel("Merchant").locator("option")).toHaveText([`${one.code} · ${one.name}`]);
  await expect(register.getByLabel("Ticket")).toBeDisabled();
  await register.getByLabel("Event").selectOption({ index: 1 });
  await register.getByLabel("Ticket").selectOption({ index: 1 });
  await register.getByLabel("Buyer's phone").fill("79 444 555");
  // No ticket without an email to send it to
  await register.getByLabel("Transaction ID").fill(`DESK-${suffix}`);
  await register.getByLabel("Amount received (BIF)").fill("5000");
  await register.getByRole("button", { name: "Record and send ticket" }).click();
  await expect(register.getByRole("alert")).toContainText("buyer's email");
  await register.getByLabel("Buyer's email").fill("walkin@example.com");
  await register.getByLabel("Transaction ID").fill(`DESK-${suffix}`);
  await register.getByLabel("Amount received (BIF)").fill("5000");
  await register.getByRole("button", { name: "Record and send ticket" }).click();
  await page.getByRole("button", { name: "Yes, send the ticket" }).click();
  // A recorded sale is shown where it now is, and the next one starts with the same merchant and event
  await expect(page.getByRole("tab", { name: "Done" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("status").filter({ hasText: "Recorded." })).toBeVisible();
  await expect(page.getByRole("row", { name: new RegExp(`DESK-${suffix}`) })).toContainText(one.code);
  await page.getByRole("button", { name: "Register another payment" }).click();
  await expect(register.getByLabel("Ticket")).toBeEnabled();
  await expect(register.getByLabel("Transaction ID")).toHaveValue("");

  // Given the second code too, the agent now sees its payment and chooses between the two
  await member.getByRole("button", { name: "Manage Aline" }).click();
  const person = boss.getByRole("dialog", { name: "Aline" });
  await expect(person.getByRole("button", { name: "Save changes" })).toBeDisabled();
  await person.getByRole("checkbox", { name: new RegExp(two.code) }).check();
  // Leaving with unsaved changes asks first
  await boss.keyboard.press("Escape");
  const ask = boss.getByRole("dialog", { name: "Discard your changes?" });
  await boss.keyboard.press("Escape");
  await expect(ask).toHaveCount(0);
  await expect(person).toBeVisible();
  await person.getByRole("button", { name: "Save changes" }).click();
  await expect(person).toHaveCount(0);
  await expect(member).toContainText(two.code);
  await page.reload();
  await page.getByRole("tab", { name: /^Waiting/ }).click();
  await expect(waiting).toContainText(`TWO-${suffix}`);
  await page.getByRole("tab", { name: "Register a payment" }).click();
  await expect(register.getByLabel("Merchant").locator("option")).toHaveCount(3);

  // The admin's payment list names the merchant
  await boss.goto("/admin/payments");
  await expect(boss.getByRole("row").filter({ hasText: two.code })).toContainText(two.name);

  // A code with a payment still waiting cannot be deleted
  await boss.goto("/admin/merchants");
  await boss.getByRole("button", { name: `Manage ${two.code}` }).click();
  const record = boss.getByRole("dialog", { name: "Edit merchant" });
  await expect(record.getByRole("button", { name: "Save changes" })).toBeDisabled();
  // A different code is where buyers would send their money, so changing it asks first
  await record.getByLabel("Merchant code").fill("999999");
  await record.getByRole("button", { name: "Save changes" }).click();
  await boss.getByRole("dialog", { name: `Change code ${two.code} to 999999?` }).getByRole("button", { name: "Keep editing" }).click();
  await record.getByLabel("Merchant code").fill(two.code);
  await record.getByRole("button", { name: "Delete merchant" }).click();
  await boss.getByRole("dialog", { name: `Delete ${two.code}?` }).getByRole("button", { name: "Delete merchant" }).click();
  await expect(record.getByRole("alert").filter({ hasText: "waiting" })).toBeVisible();
});

test("a team member is deactivated and removed from their panel", async ({ page, request }) => {
  const { token, event, organiser } = await seed(request);
  let email = `panel-${suffix}@example.com`;
  expect((await request.post(`${API}/users/staff`, { headers: { Authorization: `Bearer ${token}` }, data: { firstName: "Pia", email, password: "gate-pass-1", events: [] } })).ok()).toBeTruthy();

  const signIn = async (who) => {
    await page.goto("/organiser/staff");
    await page.getByLabel("Your username").fill(who.email);
    await page.getByLabel("Password").fill(who.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Team", level: 1 })).toBeVisible();
  };

  // The organiser gives them an event; only an admin may deactivate
  await signIn(organiser);
  let row = page.getByRole("article", { name: email });
  await expect(row).toContainText("No events yet");
  await row.getByRole("button", { name: "Manage Pia" }).click();
  const panel = page.getByRole("dialog", { name: "Pia" });
  await expect(panel.getByRole("button", { name: "Deactivate" })).toHaveCount(0);
  await panel.getByRole("checkbox", { name: new RegExp(event.title) }).check();
  await panel.getByRole("button", { name: "Save changes" }).click();
  await expect(row).toContainText(event.title);

  // Their details can be corrected; a new email is a new username, so it asks first
  await row.getByRole("button", { name: "Manage Pia" }).click();
  await expect(panel.getByRole("button", { name: "Save changes" })).toBeDisabled();
  email = `panel-moved-${suffix}@example.com`;
  await panel.getByLabel("Email (their username)").fill(email);
  await panel.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("dialog", { name: `Change their login to ${email}?` }).getByRole("button", { name: "Change email" }).click();
  await expect(panel).toHaveCount(0);
  row = page.getByRole("article", { name: email });
  await expect(row).toContainText(event.title);

  await page.evaluate(() => localStorage.clear());
  await signIn(admin);
  // The list is ten to a page and keeps what earlier tests added, so find them by search if it is long
  const search = page.getByRole("searchbox", { name: "Search" });
  await expect(page.getByRole("article").first()).toBeVisible();
  if (await search.count()) await search.fill(email);
  await row.getByRole("button", { name: "Manage Pia" }).click();
  await panel.getByRole("button", { name: "Deactivate" }).click();
  await page.getByRole("button", { name: "Deactivate account" }).click();
  await expect(panel.getByText("Deactivated", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove account" }).click();
  await expect(page.getByRole("status")).toContainText("Removed Pia.");
  await expect(row).toHaveCount(0);
  // Both dialogs closed at once: the page scrolls again
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("a staff badge is added in a window, then changed, revoked and restored from its panel", async ({ page, request }) => {
  const { event, organiser } = await seed(request);
  await page.goto(`/organiser/events/${event.slug}/badges`);
  await page.getByLabel("Your username").fill(organiser.email);
  await page.getByLabel("Password").fill(organiser.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.getByRole("button", { name: "Add person" }).click();
  const add = page.getByRole("dialog", { name: "Add a person" });
  await add.getByLabel("Full name").fill("Chris Badge");
  await add.getByLabel("Role").selectOption({ index: 1 });
  await add.getByRole("button", { name: "Add person" }).click();
  // The window stays open for the next person, with the role kept
  await expect(add.getByRole("status")).toContainText("Added Chris Badge");
  await expect(add.getByLabel("Full name")).toHaveValue("");
  await expect(add.getByLabel("Role")).not.toHaveValue("");
  await add.getByRole("button", { name: "Done" }).click();
  // A half-filled person, or changed zones, are not dropped without asking
  await page.getByRole("button", { name: "Add person" }).click();
  await add.getByLabel("Full name").fill("Never Added");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "Discard this person?" }).getByRole("button", { name: "Discard" }).click();
  await expect(add).toHaveCount(0);
  await page.getByRole("button", { name: "Roles and zones" }).click();
  const zones = page.getByRole("dialog", { name: "Roles and zones" });
  await zones.getByRole("textbox").first().fill("Somewhere new");
  await zones.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("dialog", { name: "Discard your changes?" }).getByRole("button", { name: "Discard" }).click();
  await expect(zones).toHaveCount(0);

  const row = page.getByRole("article", { name: "Chris Badge" });
  await expect(row.getByText("Active", { exact: true })).toBeVisible();
  const manage = () => row.getByRole("button", { name: "Manage Chris Badge" }).click();
  const panel = page.getByRole("dialog", { name: "Chris Badge" });

  await manage();
  await expect(panel.getByRole("button", { name: "Save changes" })).toBeDisabled();
  await panel.getByLabel("Photo of Chris Badge").setInputFiles({ name: "face.png", mimeType: "image/png", buffer: Buffer.from(TINY_PNG, "base64") });
  await expect(panel.getByRole("button", { name: "Remove photo" })).toBeVisible();
  // Removing the photo asks first
  await panel.getByRole("button", { name: "Remove photo" }).click();
  await page.getByRole("dialog", { name: "Remove the photo of Chris Badge?" }).getByRole("button", { name: "Keep photo" }).click();
  await expect(panel.getByRole("button", { name: "Remove photo" })).toBeVisible();
  await panel.getByLabel("Organisation").fill("Door Crew");
  // Revoking would close the panel and lose what was typed, so it waits for a save
  await expect(panel.getByRole("button", { name: "Revoke badge" })).toBeDisabled();
  await panel.getByRole("button", { name: "Save changes" }).click();
  await expect(panel).toHaveCount(0);
  await expect(row).toContainText("Door Crew");

  await manage();
  const [file] = await Promise.all([page.waitForEvent("download"), panel.getByRole("button", { name: "Download this badge (PDF)" }).click()]);
  expect(file.suggestedFilename()).toMatch(/\.pdf$/);
  await panel.getByRole("button", { name: "Revoke badge" }).click();
  const ask = page.getByRole("dialog", { name: "Revoke the badge of Chris Badge?" });
  await ask.getByLabel("Why? (optional)").fill("Lost badge");
  await ask.getByRole("button", { name: "Revoke badge" }).click();
  await expect(panel).toHaveCount(0);
  await expect(row.getByText("Revoked", { exact: true })).toBeVisible();

  await manage();
  await expect(panel).toContainText("Reason: Lost badge");
  await panel.getByRole("button", { name: "Restore badge" }).click();
  await page.getByRole("dialog", { name: "Restore the badge of Chris Badge?" }).getByRole("button", { name: "Restore badge" }).click();
  await expect(row.getByText("Active", { exact: true })).toBeVisible();

  await manage();
  await panel.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete badge" }).click();
  await expect(page.getByText("No badges yet.")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("complimentary tickets are ticked in the list and printed; paid ones cannot be", async ({ page, request }) => {
  const { token, event, organiser } = await seed(request);
  const headers = { Authorization: `Bearer ${token}` };
  expect((await request.post(`${API}/payments/start`, { data: { provider: "mock", eventId: event._id, packageId: event.packages[0]._id, quantity: 1, phone: "79000222" } })).ok()).toBeTruthy();
  const issue = async (quantity, note) => expect((await request.post(`${API}/events/${event._id}/complimentary`, { headers, data: { packageId: event.packages[1]._id, quantity, note, email: "sponsor@example.com" } })).ok()).toBeTruthy();
  await issue(8, "ECONET");
  await issue(4, "BANCOBU");

  await page.goto(`/organiser/events/${event.slug}?tab=attendees`);
  await page.getByLabel("Your username").fill(organiser.email);
  await page.getByLabel("Password").fill(organiser.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  const list = page.getByRole("region", { name: "Tickets", exact: true });
  const boxes = list.getByRole("checkbox", { name: /^Select ticket / });
  const bar = page.getByRole("region", { name: "Print tickets" });
  const header = list.getByRole("checkbox", { name: "Select the printable tickets on this page" });
  // Ten to a page: the twelve free ones are newest, so the paid ticket is on the second page
  await expect(boxes).toHaveCount(10);
  await expect(bar).toHaveCount(0);
  await header.check();
  await expect(bar).toContainText("10 tickets selected · 3 A4 sheets");
  await bar.getByRole("button", { name: "Select all 12" }).click();
  await expect(bar).toContainText("12 tickets selected · 3 A4 sheets");
  // The ticks stay on the next page, where the paid ticket has no box
  await list.getByRole("button", { name: "Next" }).click();
  await expect(list.getByRole("row")).toHaveCount(4);
  await expect(boxes).toHaveCount(2);
  await expect(boxes.first()).toBeChecked();

  // A search narrows what "select all" takes
  await bar.getByRole("button", { name: "Clear" }).click();
  await list.getByRole("searchbox", { name: "Search" }).fill("bancobu");
  await expect(boxes).toHaveCount(4);
  await boxes.first().check();
  await expect(header).not.toBeChecked();
  await bar.getByRole("button", { name: "Select all 4" }).click();
  await expect(bar).toContainText("4 tickets selected · 1 A4 sheet");

  // One of them is scanned at the gate meanwhile: it is unticked, and the rest can be printed
  const { tickets } = await (await request.get(`${API}/events/${event._id}/tickets?q=bancobu`, { headers })).json();
  await openGates(event);
  expect((await request.post(`${API}/tickets/consume/${tickets[0].code}`, { headers })).ok()).toBeTruthy();
  await bar.getByRole("button", { name: "Preview and print 4 tickets" }).click();
  await expect(bar.getByRole("alert")).toContainText("1 ticket could no longer be printed and was unticked.");
  await expect(bar).toContainText("3 tickets selected · 1 A4 sheet");
  // The PDF is looked at first; closing it prints and saves nothing
  const preview = page.getByRole("dialog", { name: "Print 3 tickets" });
  await bar.getByRole("button", { name: "Preview and print 3 tickets" }).click();
  await expect(preview).toContainText("1 A4 sheet");
  await preview.getByRole("button", { name: "Close" }).last().click();
  await expect(preview).toHaveCount(0);
  await expect(bar.getByRole("status")).toHaveCount(0);
  await bar.getByRole("button", { name: "Preview and print 3 tickets" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), preview.getByRole("button", { name: "Download PDF" }).click()]);
  expect(file.suggestedFilename()).toBe("complimentary-tickets.pdf");
  expect(require("fs").readFileSync(await file.path()).subarray(0, 5).toString()).toBe("%PDF-");
  await expect(bar.getByRole("status")).toContainText("print at 100%");

  // Whoever gives tickets away sees what each one is worth
  await page.goto(`/organiser/events/${event.slug}?tab=complimentary`);
  await expect(page.getByLabel("Package").locator("option")).toHaveText(["Regular · 5,000 BIF", "VIP · 20,000 BIF"]);
});

test("a password reset is asked for in the language the page is shown in", async ({ page, context, baseURL }) => {
  const ask = async () => {
    await page.goto("/forgot");
    await page.locator('input[type="email"]').fill(`nobody-${suffix}@example.com`);
    const sent = page.waitForRequest((r) => r.url() === `${API}/users/forgot` && r.method() === "POST");
    await page.locator('main form button[type="submit"]').click();
    return (await sent).headers()["x-language"];
  };
  // Nobody has used the language switch here: the page is in English, and so is what gets sent.
  expect(await ask()).toBe("en");
  await context.addCookies([{ name: "lang", value: "fr", url: baseURL }]);
  expect(await ask()).toBe("fr");
});

test("an invitation is sent in the language of the admin's page", async ({ page, context, baseURL }) => {
  await page.goto("/admin");
  await page.locator("#email").fill(admin.email);
  await page.locator("#password").fill(admin.password);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.endsWith("/admin"));

  const ask = async (words) => {
    await page.goto("/organiser/staff");
    await page.getByRole("tab", { name: words.tab }).click();
    await page.getByRole("button", { name: words.add }).first().click();
    await page.getByLabel(words.first).fill("Invited");
    await page.getByLabel(words.email).fill(`invited-${suffix}@example.com`);
    await page.getByRole("button", { name: words.preset, exact: true }).click();
    const sent = page.waitForRequest((r) => r.url() === `${API}/admin/platform-users` && r.method() === "POST");
    await page.getByRole("button", { name: words.send }).click();
    return (await sent).headers()["x-language"];
  };
  expect(await ask({ tab: /Platform users/, add: "Add platform user", first: "First name", email: "Email (their username)", preset: "Support", send: /Add and send invitation/ })).toBe("en");
  await context.addCookies([{ name: "lang", value: "fr", url: baseURL }]);
  expect(await ask({ tab: /Utilisateurs/, add: "Ajouter un utilisateur", first: "Prénom", email: /^E-mail/, preset: "Assistance", send: /Ajouter et envoyer/ })).toBe("fr");
});

test("a ticket for several people: the gate chooses how many come in, and it is used up by the last", async ({ page, request, browser }) => {
  const { token, event, organiser } = await seed(request);
  const auth = { Authorization: `Bearer ${token}` };
  // The VIP package admits three people. One ticket of each kind is bought.
  const set = await request.put(`${API}/events/${event._id}`, { headers: auth, data: { packages: event.packages.map((p) => (p.title === "VIP" ? { ...p, admits: 3 } : p)) } });
  expect(set.ok()).toBeTruthy();
  const buy = async (index) => {
    const pay = await request.post(`${API}/payments/start`, { data: { provider: "mock", eventId: event._id, packageId: event.packages[index]._id, quantity: 1, phone: "79000111" } });
    expect(pay.ok()).toBeTruthy();
    const code = (await pay.json()).tickets[0].code;
    return `${code.slice(0, 4)}-${code.slice(4)}`;
  };
  const table = await buy(1);
  const single = await buy(0);

  const staffEmail = `table-${suffix}@example.com`;
  expect((await request.post(`${API}/users/staff`, { headers: auth, data: { firstName: "Gate", email: staffEmail, password: "gate-pass-1", events: [event._id] } })).ok()).toBeTruthy();
  await openGates(event);
  await page.goto("/scan");
  await page.getByLabel("Your username").fill(staffEmail);
  await page.getByLabel("Password").fill("gate-pass-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Scanning for")).toBeVisible();
  const scan = async (code) => {
    await page.getByLabel("Ticket code").fill(code);
    await page.getByRole("button", { name: "Admit" }).click();
  };

  // A ticket for one person is admitted at once, as before
  await scan(single);
  await expect(page.getByText(`Admit ticket ${single}`).first()).toBeVisible();

  // The table asks how many; nothing is let in until the gate says
  await scan(table);
  const choose = page.getByText("0 of 3 are in");
  await expect(choose).toBeVisible();
  await expect(page.getByText("3 can still enter on this ticket.")).toBeVisible();
  await expect(page.getByRole("button", { name: "One fewer" })).toBeDisabled();
  await page.getByRole("button", { name: "One more" }).click();
  await expect(page.getByRole("button", { name: "Admit 2 people" })).toBeVisible();
  await page.getByRole("button", { name: "Admit 2 people" }).click();
  await expect(page.getByText("2 people admitted").first()).toBeVisible();
  await expect(page.getByText(/2 of 3 in, 1 left/).first()).toBeVisible();
  await expect(page.getByText("People in: 3 of 4")).toBeVisible();

  // Cancelling lets nobody in; the last person uses the ticket up
  await page.getByRole("status").filter({ hasText: "2 people admitted" }).click();
  await scan(table);
  await expect(page.getByText("2 of 3 are in")).toBeVisible();
  await expect(page.getByRole("button", { name: "One more" })).toBeDisabled();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("2 of 3 are in")).toHaveCount(0);
  await scan(table);
  await page.getByRole("button", { name: "Admit 1 person" }).click();
  await expect(page.getByText(/3 of 3 in: ticket used up/).first()).toBeVisible();

  await page.getByRole("status").filter({ hasText: "1 person admitted" }).click();
  await scan(table);
  await expect(page.getByText("Already used").first()).toBeVisible();

  // The buyer's page and the public check both say how many came in
  await page.goto(`/tickets/${table.replace("-", "")}?showOnly=1`);
  await expect(page.getByText("3 of 3 people in")).toBeVisible();

  // The organiser's dashboard counts the people who came in, not the tickets
  const desk = await (await browser.newContext()).newPage();
  await desk.goto(`/organiser/events/${event.slug}`);
  await desk.getByLabel("Your username").fill(organiser.email);
  await desk.getByLabel("Password").fill(organiser.password);
  await desk.getByRole("button", { name: "Sign in" }).click();
  await expect(desk.getByRole("group", { name: "Checked in", exact: true })).toContainText("4 / 4");
  await expect(desk.getByRole("group", { name: "Checked in", exact: true })).toContainText("People, counting every seat");
  await expect(desk.getByRole("group", { name: "Not yet used", exact: true }).getByText("0", { exact: true })).toBeVisible();
});

test("an organiser gives a gate account a new password, shown once, and the old one stops working", async ({ page, request }) => {
  const { token, organiser } = await seed(request);
  const auth = { Authorization: `Bearer ${token}` };
  const email = `reset-${suffix}@example.com`;
  expect((await request.post(`${API}/users/staff`, { headers: auth, data: { firstName: "Rita", email, password: "gate-pass-1", events: [] } })).ok()).toBeTruthy();
  const loginAs = (password) => request.post(`${API}/users/login`, { data: { username: email, password } });
  const sessionBefore = (await (await loginAs("gate-pass-1")).json()).token;
  // Logins are stamped to the second, and so is the change
  await new Promise((r) => setTimeout(r, 1100));

  await page.goto("/organiser/staff");
  await page.getByLabel("Your username").fill(organiser.email);
  await page.getByLabel("Password").fill(organiser.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("article", { name: email }).getByRole("button", { name: "Manage Rita" }).click();
  const panel = page.getByRole("dialog", { name: "Rita" });
  await panel.getByRole("button", { name: "Set password" }).click();
  const dialog = page.getByRole("dialog", { name: "New password for Rita" });

  // A short one is refused before it is sent
  await dialog.getByRole("radio", { name: /I will type one/ }).check();
  await dialog.getByLabel("New password").fill("abc");
  await dialog.getByRole("button", { name: "Set password" }).click();
  await expect(dialog.getByRole("alert")).toContainText("at least 6 characters");
  expect((await loginAs("gate-pass-1")).ok()).toBeTruthy();

  // One made for them is shown, once
  await dialog.getByRole("radio", { name: /Make one for me/ }).check();
  await dialog.getByRole("button", { name: "Set password" }).click();
  const shown = await dialog.locator("code").textContent();
  expect(shown).toMatch(/^[a-km-z2-9]{4}-[a-km-z2-9]{4}-[a-km-z2-9]{4}$/);
  await expect(dialog).toContainText("not sent to them");
  expect((await loginAs("gate-pass-1")).status()).toBe(401);
  expect((await loginAs(shown)).ok()).toBeTruthy();
  // Their earlier login ended
  expect((await request.get(`${API}/users/me`, { headers: { Authorization: `Bearer ${sessionBefore}` } })).status()).toBe(401);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);

  // Opening it again shows no trace of the password
  await panel.getByRole("button", { name: "Set password" }).click();
  await expect(page.getByRole("dialog", { name: "New password for Rita" }).locator("code")).toHaveCount(0);
});

test("a package that admits several people is set on the form, and kept when saved again", async ({ page, request }) => {
  const { event, organiser } = await seed(request);
  await page.goto(`/organiser/events/${event.slug}/edit`);
  await page.getByLabel("Your username").fill(organiser.email);
  await page.getByLabel("Password").fill(organiser.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Ticket packages" })).toBeVisible();
  // Off by default: one link, no extra field in the way
  await expect(page.getByLabel("People admitted per ticket")).toHaveCount(0);
  await page.getByRole("button", { name: "Admits more than one person?" }).last().click();
  await page.getByLabel("People admitted per ticket").fill("8");
  const [saving] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === "PUT" && r.url().includes("/events/")),
    page.getByRole("button", { name: "Save changes" }).click(),
  ]);
  expect(saving.ok()).toBeTruthy();
  const stored = async () => (await (await request.get(`${API}/events/${event._id}`)).json()).packages.map((p) => p.admits ?? null);
  expect(await stored()).toEqual([null, 8]);

  // Saving the form again without touching it keeps the number
  await page.goto(`/organiser/events/${event.slug}/edit`);
  await expect(page.getByLabel("People admitted per ticket")).toHaveValue("8");
  await page.getByLabel("Package name").first().fill("Regular entry");
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === "PUT" && r.url().includes("/events/")),
    page.getByRole("button", { name: "Save changes" }).click(),
  ]);
  expect(await stored()).toEqual([null, 8]);

  // And the packages table says it
  await page.goto(`/organiser/events/${event.slug}?tab=packages`);
  await expect(page.getByText("Admits 8 people")).toBeVisible();
});
