const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const outDir = path.resolve(__dirname, "..", "screenshots");
fs.mkdirSync(outDir, { recursive: true });

const keycloak = "http://localhost:8080";
const consoleBase = `${keycloak}/admin/master/console/#`;

async function shot(page, name, fullPage = false) {
  await page.screenshot({ path: path.join(outDir, name), fullPage });
  console.log("saved", name);
}

async function adminToken() {
  const response = await fetch(`${keycloak}/realms/master/protocol/openid-connect/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: "admin-cli",
      grant_type: "password",
      username: "admin",
      password: "admin",
    }),
  });
  if (!response.ok) throw new Error(await response.text());
  return (await response.json()).access_token;
}

async function api(token, resource) {
  const response = await fetch(`${keycloak}${resource}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`${resource} ${response.status}`);
  return response.json();
}

async function openConsole(page, hash) {
  await page.goto(`${consoleBase}/${hash}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1200);
}

async function loginAdmin(page) {
  await page.goto(`${keycloak}/admin/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#username", { timeout: 60000 });
  await shot(page, "01-keycloak-login.png");
  await page.fill("#username", "admin");
  await page.fill("#password", "admin");
  await page.click("#kc-login");
  await page.waitForURL(/\/admin\//, { timeout: 60000 });
  await page.waitForTimeout(1500);
}

async function swaggerAuthorize(page, flowText) {
  await page.locator("button.authorize").first().click();
  const modal = page.locator(".modal-ux");
  await modal.waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  const flow = modal.locator("h4, h2, .flow", { hasText: flowText }).first();
  const section = flow.locator("xpath=ancestor::div[contains(@class,'flow') or contains(@class,'scopes')][1]");
  const button = section.locator("button.authorize").first();
  if (await button.count()) {
    return button;
  }
  return modal.locator("button.authorize").first();
}

async function loginPopup(page, username) {
  const popupPromise = page.waitForEvent("popup", { timeout: 20000 });
  const button = await swaggerAuthorize(page, "authorizationCode");
  await shot(page, username === "viewer" ? "14-swagger-authorize.png" : "18-swagger-authorize-writer.png");
  await button.click();
  const popup = await popupPromise;
  await popup.waitForSelector("#username", { timeout: 30000 });
  await shot(popup, username === "viewer" ? "15-auth-code-login.png" : "19-writer-login.png");
  await popup.fill("#username", username);
  await popup.fill("#password", "password");
  await popup.click("#kc-login");
  await popup.waitForEvent("close", { timeout: 30000 }).catch(async () => {
    await popup.waitForTimeout(2000);
    if (!popup.isClosed()) await popup.close();
  });
  await page.waitForTimeout(1000);
  const close = page.locator(".modal-ux .btn-done, .modal-ux button", { hasText: "Close" });
  if (await close.count()) await close.first().click();
  await page.waitForTimeout(500);
}

async function execute(page, method, pathSuffix, body) {
  const op = page.locator(`.opblock.opblock-${method}`).filter({ hasText: pathSuffix }).first();
  await op.scrollIntoViewIfNeeded();
  if (!(await op.locator(".opblock-body").isVisible())) {
    await op.locator(".opblock-summary").click();
  }
  await op.locator("button.try-out__btn").click();
  if (body !== undefined) {
    const area = op.locator("textarea").first();
    await area.fill(body);
  }
  await op.locator("button.execute").click();
  const status = op.locator(".live-responses-table td.response-col_status").last();
  await status.waitFor({ timeout: 20000 });
  await op.locator(".live-responses-table").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  return { op, status: (await status.innerText()).trim() };
}

async function main() {
  const token = await adminToken();
  const clients = await api(token, "/admin/realms/yevhenii/clients?clientId=products-app");
  const client = clients.find((item) => item.clientId === "products-app");
  if (!client) throw new Error("products-app не знайдено");
  const users = await api(token, "/admin/realms/yevhenii/users?max=50");
  const viewer = users.find((item) => item.username === "viewer");
  const writer = users.find((item) => item.username === "writer");
  const serviceUser = users.find((item) => item.username === "service-account-products-app");

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const admin = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await admin.newPage();

  await loginAdmin(page);
  await openConsole(page, "yevhenii/realm-settings");
  await page.getByText("yevhenii").first().waitFor({ timeout: 30000 });
  await shot(page, "02-realm-settings.png");

  await openConsole(page, "yevhenii/clients");
  await page.getByText("products-app").first().waitFor({ timeout: 30000 });
  await shot(page, "03-clients.png");

  await openConsole(page, `yevhenii/clients/${client.id}/settings`);
  await page.getByText("products-app").first().waitFor({ timeout: 30000 });
  await shot(page, "04-products-app.png", true);

  await page.getByRole("link", { name: "Capability config" }).click();
  await page.getByText("Standard flow").waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  await shot(page, "05-products-app-flows.png");

  const tabInfo = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll("a,button,span")].filter((node) =>
      /Credential|^Roles$|Service accounts/.test(node.textContent || ""),
    );
    return nodes.slice(0, 15).map((node) => ({
      tag: node.tagName,
      className: String(node.className).slice(0, 120),
      text: node.textContent.trim().slice(0, 40),
    }));
  });
  console.log(JSON.stringify(tabInfo, null, 2));
  await page.evaluate(() => {
    const main = document.querySelector("main") || document.scrollingElement;
    if (main) main.scrollTop = 0;
    window.scrollTo(0, 0);
  });
  await page.getByText("Credentials", { exact: true }).click();
  await page.getByText("Client Secret").waitFor({ timeout: 15000 });
  await page.locator("input[type='password']").locator("xpath=following::button[1]").click();
  await page.waitForTimeout(400);
  await shot(page, "06-client-secret.png");

  await page.getByText("Roles", { exact: true }).click();
  await page.getByText("ProductsApiViewer").waitFor({ timeout: 30000 });
  await page.getByText("ProductsApiWriter").waitFor({ timeout: 30000 });
  await shot(page, "07-client-roles.png");

  await openConsole(page, "yevhenii/users");
  await page.getByText("viewer", { exact: true }).waitFor({ timeout: 30000 });
  await shot(page, "08-users.png");

  await openConsole(page, `yevhenii/users/${viewer.id}/role-mapping`);
  await page.getByText("ProductsApiViewer").waitFor({ timeout: 30000 });
  await shot(page, "09-viewer-roles.png");

  await openConsole(page, "yevhenii/users");
  await page.getByRole("link", { name: "writer", exact: true }).click();
  await page.getByRole("heading", { name: "writer" }).waitFor({ timeout: 15000 });
  await page.locator(".pf-c-tabs__link", { hasText: "Role mapping" }).click();
  await page.getByText("ProductsApiWriter").waitFor({ timeout: 15000 });
  await shot(page, "10-writer-roles.png");

  await openConsole(page, `yevhenii/clients/${client.id}/settings`);
  await page.locator(".pf-c-tabs__link", { hasText: "Service accounts roles" }).click();
  await page.getByText("ProductsApiViewer").waitFor({ timeout: 30000 });
  await page.getByText("ProductsApiWriter").waitFor({ timeout: 30000 });
  await shot(page, "11-service-account-roles.png");

  const swaggerContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const swagger = await swaggerContext.newPage();
  await swagger.goto("http://localhost:3000/api", { waitUntil: "domcontentloaded" });
  await swagger.getByText("Categories and Products API").waitFor({ timeout: 30000 });
  await shot(swagger, "12-swagger.png", true);

  await loginPopup(swagger, "viewer");
  await shot(swagger, "16-swagger-viewer-authorized.png");

  const getCategories = await execute(swagger, "get", "/categories");
  await shot(swagger, "17-viewer-get-categories.png");
  console.log("viewer GET", getCategories.status);

  const postCategories = await execute(
    swagger,
    "post",
    "/categories",
    '{\n  "name": "Screenshot denied"\n}',
  );
  await shot(swagger, "18-viewer-post-forbidden.png");
  console.log("viewer POST", postCategories.status);

  await swaggerContext.close();

  const writerContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const writerPage = await writerContext.newPage();
  await writerPage.goto("http://localhost:3000/api", { waitUntil: "domcontentloaded" });
  await writerPage.getByText("Categories and Products API").waitFor({ timeout: 30000 });
  await loginPopup(writerPage, "writer");
  const writerGet = await execute(writerPage, "get", "/categories");
  await shot(writerPage, "20-writer-get-forbidden.png");
  console.log("writer GET", writerGet.status);
  const writerPost = await execute(
    writerPage,
    "post",
    "/categories",
    '{\n  "name": "Screenshot writer"\n}',
  );
  await shot(writerPage, "21-writer-post-created.png");
  console.log("writer POST", writerPost.status);
  await writerContext.close();

  const serviceContext = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const servicePage = await serviceContext.newPage();
  await servicePage.goto("http://localhost:3000/api", { waitUntil: "domcontentloaded" });
  await servicePage.getByText("Categories and Products API").waitFor({ timeout: 30000 });
  await servicePage.locator("button.authorize").first().click();
  const modal = servicePage.locator(".modal-ux");
  await modal.waitFor();
  await shot(servicePage, "22-swagger-client-credentials.png");
  const credButton = modal.getByRole("button", { name: "Authorize" }).nth(1);
  const target = (await credButton.count()) ? credButton : modal.getByRole("button", { name: "Authorize" }).last();
  await target.click();
  await servicePage.waitForTimeout(1500);
  const done = modal.locator("button", { hasText: "Close" });
  if (await done.count()) await done.first().click();
  await servicePage.waitForTimeout(500);
  const serviceGet = await execute(servicePage, "get", "/categories");
  await shot(servicePage, "23-client-credentials-get.png");
  console.log("service GET", serviceGet.status);

  await browser.close();
  console.log("done");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
