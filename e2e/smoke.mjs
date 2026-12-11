// Smoke checks for the Astryx app Template against a running server.
// Usage: node e2e/smoke.mjs [baseUrl]   (default http://localhost:3000)
// The form checks run only where /examples/form exists, which is `next dev`.
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:3000";
const results = [];
const norm = (s) => s.replace(/ | /g, " ").trim();
function check(what, expected, actual) {
  results.push({ what, expected, actual, pass: JSON.stringify(expected) === JSON.stringify(actual) });
}

const browser = await chromium.launch();

async function newPage(options = {}) {
  const page = await browser.newPage(options);
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));
  page.on("pageerror", (e) => errors.push(e.message));
  return { page, errors };
}

// ---- Home ---------------------------------------------------------------------
{
  const { page, errors } = await newPage();
  await page.goto(`${base}/`, { waitUntil: "networkidle" });

  // Bug 7 of the trial: in the wrong CSS order Tailwind preflight strips Astryx buttons.
  const style = await page.getByRole("link", { name: "Get ShipKit" }).first().evaluate((el) => {
    const s = getComputedStyle(el);
    return { bg: s.backgroundColor, padding: s.paddingInlineStart, radius: s.borderTopLeftRadius };
  });
  check("Hero Button keeps its background", true, style.bg !== "rgba(0, 0, 0, 0)");
  check("Hero Button keeps its padding", true, parseFloat(style.padding) > 0);
  check("Hero Button keeps its radius", true, parseFloat(style.radius) > 0);

  check("Sign-in link goes to Auth.js", "/api/auth/signin?callbackUrl=/dashboard",
    await page.getByRole("link", { name: "Sign in" }).getAttribute("href"));
  check("Pricing and FAQ anchors exist", [1, 1], [await page.locator("#pricing").count(), await page.locator("#faq").count()]);

  await page.getByRole("button", { name: "Can I get a refund?" }).click();
  check("FAQ answer opens", true, await page.getByText("Refunds issued in Stripe").isVisible());

  // Checkout still POSTs the plan's price id and follows the returned URL.
  let request;
  await page.route("**/api/stripe/create-checkout", async (route) => {
    request = { method: route.request().method(), body: route.request().postDataJSON() };
    await route.fulfill({ json: { url: `${base}/?checkout=stubbed` } });
  });
  await page.getByRole("button", { name: "Get ShipKit" }).last().click();
  await page.waitForURL(/checkout=stubbed/);
  check("Checkout POSTs the featured plan's price id", "POST", request?.method);
  check("Checkout body carries a priceId", "string", typeof request?.body?.priceId);

  check("No console errors on /", [], errors);
  await page.close();
}

// ---- Dashboard gate -------------------------------------------------------------
{
  const { page } = await newPage();
  await page.goto(`${base}/dashboard`);
  await page.waitForURL(/\/api\/auth\/signin/);
  check("Signed-out /dashboard redirects to sign-in", true, page.url().includes("callbackUrl=%2Fdashboard") || page.url().includes("callbackUrl=/dashboard"));
  await page.close();
}

// ---- Form wrapper (next dev only) -----------------------------------------------
const formPage = await fetch(`${base}/examples/form`);
if (formPage.status === 200) {
  const html = await formPage.text();
  check("Fields are read-only in the server HTML (pre-hydration typing is not lost)", true,
    /<input[^>]*name="fullName"[^>]*readonly/i.test(html) || /<input[^>]*readonly[^>]*name="fullName"/i.test(html));

  const { page, errors } = await newPage({ locale: "vi-VN", timezoneId: "Asia/Ho_Chi_Minh" });
  await page.goto(`${base}/examples/form`, { waitUntil: "networkidle" });
  const submitted = async () => {
    await page.getByRole("button", { name: "Save" }).click();
    await page.waitForTimeout(100);
    const text = await page.getByTestId("submitted").innerText();
    return text ? JSON.parse(text) : null;
  };
  async function typeInto(label, text, end = "Tab") {
    const el = page.getByLabel(label, { exact: true }).first();
    await el.click();
    await el.press("Control+a");
    await el.press("Backspace");
    await el.pressSequentially(text);
    await el.press(end);
    await page.waitForTimeout(100);
  }

  check("Fields are editable after hydration", true, await page.getByLabel("Full name").isEditable());
  await page.getByLabel("Full name").fill("Nguyễn Văn An");
  await typeInto("Lease start", "15/03/2027");
  await typeInto("Deposit", "15.000.000");
  check("VND field shows Intl VND at rest", "15.000.000 ₫", norm(await page.getByLabel("Deposit").inputValue()));
  check("DateInput value posts through the hidden input", { fullName: "Nguyễn Văn An", leaseStart: "2027-03-15", deposit: "15000000", rooms: "" },
    await submitted());

  await typeInto("Rooms", "1,5", "Enter");
  const focused = (await submitted())?.rooms;
  await page.keyboard.press("Tab");
  check("NumberField posts the same string focused and blurred", focused, (await submitted())?.rooms);

  await page.getByTestId("submitted").evaluate((el) => (el.textContent = ""));
  await typeInto("Deposit", "150.000.000");
  check("Out-of-range deposit keeps its value (no silent clamp)", "150.000.000 ₫", norm(await page.getByLabel("Deposit").inputValue()));
  check("Out-of-range deposit blocks submit", null, await submitted());
  check("Out-of-range deposit shows a message", true, await page.getByTestId("example-form").getByText(/Must be at most/).isVisible());

  await typeInto("Deposit", "1234567,89");
  check("Fractional VND blocks submit (Astryx rejects it and would post nothing)", null, await submitted());
  check("Fractional VND shows a message", true, await page.getByTestId("example-form").getByText("Enter a whole number").isVisible());
  await typeInto("Deposit", "15.000.000");

  await page.getByRole("button", { name: /Chọn ngày|lịch/ }).first().click();
  const firstWeekday = await page.locator("[role=grid]").last().locator("[role=columnheader], th").first().innerText();
  check("Calendar week starts Monday for vi-VN", "T2", norm(firstWeekday));

  check("No console errors on /examples/form", [], errors);
  await page.close();
} else {
  console.log(`skip: /examples/form answered ${formPage.status} (it exists only under next dev)`);
}

await browser.close();
for (const r of results) {
  console.log(`${r.pass ? "PASS" : "FAIL"} ${r.what}${r.pass ? "" : `\n     expected ${JSON.stringify(r.expected)} got ${JSON.stringify(r.actual)}`}`);
}
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
