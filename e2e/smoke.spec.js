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
  await page.getByRole("button", { name: "Admit ticket" }).click();
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Ticket already used")).toBeVisible();

  // Organiser dashboard counts it
  await page.goto(`/organiser/events/${event.slug}`);
  await expect(page.getByText(event.title)).toBeVisible();
  await expect(page.getByText("Paid tickets", { exact: true }).locator("..").getByText("1", { exact: true })).toBeVisible();
  await expect(page.getByText("Complimentary tickets", { exact: true }).locator("..").getByText("0", { exact: true })).toBeVisible();
  await expect(page.getByText("Checked in", { exact: true }).locator("..").getByText("1", { exact: true })).toBeVisible();
  await expect(page.getByText("20,000").first()).toBeVisible();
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
  desk.on("dialog", (dialog) => dialog.accept());
  const row = desk.getByRole("row").filter({ hasText: `ui-${suffix}@example.com` });
  await expect(row.getByText("Pending", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: /^Activate / }).click();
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
  await expect(page).toHaveURL(/\/organiser\/events\/ui-event-\d+$/);
  await expect(page.getByText(`UI Event ${suffix}`)).toBeVisible();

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
  await row.getByRole("button", { name: /^Activate / }).click();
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

  await page.getByLabel("Ticket code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Admit" }).click();
  await expect(page.getByText(`Admit ticket ${code}`).first()).toBeVisible();

  // second scan is refused
  await page.getByLabel("Ticket code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Admit" }).click();
  await expect(page.getByText("Already used").first()).toBeVisible();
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
