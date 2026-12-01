// @ts-check
const { test, expect } = require("@playwright/test");

const API = "http://localhost:8089";
const suffix = Date.now();
const TINY_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
let seeds = 0;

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
  const { token } = await reg.json();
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
  await expect(page.getByText("Tickets issued").locator("..").getByText("1", { exact: true })).toBeVisible();
  await expect(page.getByText("Checked in", { exact: true }).locator("..").getByText("1", { exact: true })).toBeVisible();
  await expect(page.getByText("20,000").first()).toBeVisible();
});

test("organiser can sign up and create an event through the UI", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Organisation or promoter name").fill("UI Org");
  await page.getByLabel("First name").fill("Aline");
  await page.getByLabel("Email (your username)").fill(`ui-${suffix}@example.com`);
  await page.getByLabel("Password").fill("ui-pass-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/organiser$/);
  await expect(page.getByText("No events yet")).toBeVisible();

  await page.goto("/organiser/events/new");
  await page.getByLabel("Event title").fill(`UI Event ${suffix}`);
  await page.getByLabel("Artist or headline act").fill("Someone");
  await page.getByLabel("Venue").fill("Gitega");
  await page.getByLabel("Date and time").fill("2030-05-01T18:00");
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
    data: { firstName: "Gate", email: staffEmail, password: "gate-pass-1" },
  });
  expect(created.ok()).toBeTruthy();

  await page.goto("/scan");
  await page.getByLabel("Your username").fill(staffEmail);
  await page.getByLabel("Password").fill("gate-pass-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Scan tickets" })).toBeVisible();

  await page.getByLabel("Ticket code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Admit" }).click();
  await expect(page.getByText(`Admit ticket ${code}`).first()).toBeVisible();

  // second scan is refused
  await page.getByLabel("Ticket code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Admit" }).click();
  await expect(page.getByText("Already used").first()).toBeVisible();
});
