const { chromium } = require("playwright");
const path = require("path");

const outDir = path.resolve(__dirname, "..", "screenshots");

async function shot(page, name) {
  await page.screenshot({ path: path.join(outDir, name) });
  console.log("saved", name);
}

async function executeGet(page) {
  const op = page.locator(".opblock.opblock-get").filter({ hasText: "/categories" }).first();
  await op.scrollIntoViewIfNeeded();
  if (!(await op.locator(".opblock-body").isVisible())) {
    await op.locator(".opblock-summary").click();
  }
  const tryOut = op.locator("button.try-out__btn");
  if ((await tryOut.innerText()).includes("Try")) await tryOut.click();
  await op.locator("button.execute").click();
  const status = op.locator(".live-responses-table td.response-col_status").last();
  await status.waitFor({ timeout: 20000 });
  await op.locator(".live-responses-table").scrollIntoViewIfNeeded();
  return (await status.innerText()).trim();
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  await page.goto("http://localhost:3000/api", { waitUntil: "domcontentloaded" });
  await page.getByText("Categories and Products API").waitFor({ timeout: 30000 });
  await page.locator("button.authorize").first().click();
  const modal = page.locator(".modal-ux");
  await modal.waitFor();
  await page.getByRole("heading", { name: "clientCredentials (OAuth2," }).waitFor({ timeout: 15000 });
  await shot(page, "14-swagger-authorize.png");
  await modal.locator(".modal-ux-content").evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await page.waitForTimeout(300);
  await shot(page, "22-swagger-client-credentials.png");

  const clicked = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll(".modal-ux button")].filter((button) =>
      /Authorize/i.test(button.textContent || ""),
    );
    const target = buttons[buttons.length - 1];
    if (!target) return buttons.map((button) => button.outerHTML.slice(0, 160));
    target.click();
    return `clicked ${buttons.length}`;
  });
  console.log(clicked);
  await page.waitForTimeout(1500);
  await page.getByText("Logout").last().waitFor({ timeout: 15000 });
  await shot(page, "22-client-credentials-authorized.png");
  const close = modal.locator("button", { hasText: "Close" });
  if (await close.count()) await close.first().click();
  await page.waitForTimeout(400);

  const status = await executeGet(page);
  console.log("service GET", status);
  await shot(page, "23-client-credentials-get.png");
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
