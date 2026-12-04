// @ts-check
// Online payment switched off, as it is by default: `E2E_ONLINE_PAYMENTS=off npx playwright test`.
const path = require("path");
const { test, expect } = require("@playwright/test");
// The backend's own driver: the test database is the backend's.
const mongoose = require(path.join(__dirname, "../../tickets-backend/node_modules/mongoose"));

const API = "http://localhost:8089";
const suffix = Date.now();
const admin = { email: `admin-off-${suffix}@example.com`, password: "admin-pass-1" };

test("with online payment off, the event page sends buyers to the agents", async ({ page, request }) => {
  const login = async (who) => (await (await request.post(`${API}/users/login`, { data: { username: who.email, password: who.password } })).json()).token;
  const post = async (url, token, data) => {
    const res = await request.post(`${API}${url}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, data });
    expect(res.ok(), `${url}: ${await res.text()}`).toBeTruthy();
    return res.json();
  };

  // An admin has no way in from outside, so this one is promoted in the database
  await post("/users/register", null, { firstName: "Test", ...admin, organisation: "Platform" });
  const db = await mongoose.createConnection(process.env.E2E_DB).asPromise();
  await db.collection("users").updateOne({ email: admin.email }, { $set: { role: "admin", status: "active" } });
  await db.close();
  const token = await login(admin);

  const event = await post("/events", token, {
    title: `Agent Concert ${suffix}`,
    artist: "The Agents",
    date: "2030-03-15T19:00:00.000Z",
    location: "City Arena",
    imageUrl: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=800",
    packages: [{ title: "Regular", price: 5000, currency: "BIF" }],
  });
  const merchant = await post("/admin/merchants", token, { code: `OFF${suffix}`, name: `Bar Alpha ${suffix}` });
  const place = await post("/admin/points-of-sale", token, { name: `Zanzi Bar ${suffix}`, address: "Bujumbura, Avenue 18, Kabezi" });
  await post("/users/staff", token, {
    role: "agent",
    firstName: "Aline",
    lastName: "Niyonkuru",
    email: `agent-off-${suffix}@example.com`,
    password: "agent-pass-1",
    phoneNumber: { countryCode: "257", phone: "79000123" },
    pointOfSale: place._id,
    merchants: [merchant._id],
    events: [event._id],
  });

  await page.goto("/");
  await expect(page.getByText("buy your ticket from one of our agents")).toBeVisible();

  await page.goto(`/events/${event.slug}`);
  await expect(page.getByRole("list", { name: "Ticket prices" })).toContainText("5,000 BIF");
  await expect(page.getByText("Online payment is not available yet").first()).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Ticket package" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);

  await page.getByRole("link", { name: "See where to buy" }).click();
  const where = page.getByRole("region", { name: "Where to buy tickets" });
  await expect(where).toBeInViewport();
  const agent = where.getByRole("listitem").filter({ hasText: "Aline Niyonkuru" });
  await expect(agent).toContainText(place.name);
  await expect(agent).toContainText(place.address);
  await expect(agent).toContainText(merchant.name);
  await expect(agent.getByRole("link", { name: /^Call Aline Niyonkuru/ })).toHaveAttribute("href", "tel:+25779000123");
  // Checking a ticket has nothing to do with paying, and stays
  await expect(page.getByRole("region", { name: "Check a ticket" })).toBeVisible();

  const start = await request.post(`${API}/payments/start`, { data: {} });
  expect(start.status()).toBe(403);
});
