const keycloak = process.env.KEYCLOAK_URL ?? "http://localhost:8080";
const api = process.env.API_URL ?? "http://localhost:3000";
const realm = "yevhenii";
const clientId = "products-app";
const clientSecret = "products-app-secret";
const redirectUri = "http://localhost:3000/api/oauth2-redirect.html";
const tokenUrl = `${keycloak}/realms/${realm}/protocol/openid-connect/token`;

function decode(token) {
  const part = token.split(".")[1];
  const padded = part
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(part.length / 4) * 4, "=");
  return JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
}

function rolesOf(accessToken) {
  const claims = decode(accessToken);
  return {
    username: claims.preferred_username,
    clientRoles: claims.resource_access?.[clientId]?.roles ?? [],
  };
}

class Jar {
  constructor() {
    this.map = new Map();
  }
  store(response) {
    for (const cookie of response.headers.getSetCookie?.() ?? []) {
      const [pair] = cookie.split(";");
      const eq = pair.indexOf("=");
      this.map.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
    }
  }
  header() {
    return [...this.map.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
  }
}

async function request(url, { method = "GET", jar, body, headers = {} } = {}) {
  const response = await fetch(url, {
    method,
    redirect: "manual",
    headers: {
      ...(jar ? { Cookie: jar.header() } : {}),
      ...headers,
    },
    body,
  });
  if (jar) jar.store(response);
  return response;
}

async function passwordToken(username) {
  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "password",
      client_id: clientId,
      client_secret: clientSecret,
      username,
      password: "password",
      scope: "openid profile email",
    }),
  });
  const json = await response.json();
  if (!response.ok) {
    throw new Error(`password ${username} ${response.status}: ${JSON.stringify(json)}`);
  }
  return json.access_token;
}

async function clientCredentialsToken() {
  const response = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret,
      scope: "openid",
    }),
  });
  const json = await response.json();
  if (!response.ok) {
    throw new Error(`client_credentials ${response.status}: ${JSON.stringify(json)}`);
  }
  return json.access_token;
}

async function authorizationCodeToken(username) {
  const jar = new Jar();
  const auth = new URL(`${keycloak}/realms/${realm}/protocol/openid-connect/auth`);
  auth.searchParams.set("client_id", clientId);
  auth.searchParams.set("redirect_uri", redirectUri);
  auth.searchParams.set("response_type", "code");
  auth.searchParams.set("scope", "openid profile email");
  auth.searchParams.set("state", "lab5");

  let response = await request(auth, { jar });
  let html = await response.text();

  for (let step = 0; step < 8; step++) {
    const location = response.headers.get("location");
    if (location && location.includes("code=")) {
      const code = new URL(location).searchParams.get("code");
      const exchanged = await fetch(tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
      });
      const json = await exchanged.json();
      if (!exchanged.ok) {
        throw new Error(
          `authorization_code ${username} ${exchanged.status}: ${JSON.stringify(json)}`,
        );
      }
      return json.access_token;
    }
    if (response.status >= 300 && response.status < 400 && location) {
      response = await request(new URL(location, keycloak), { jar });
      html = await response.text();
      continue;
    }
    const action = html.match(/<form[^>]*action="([^"]+)"/i)?.[1]?.replace(/&amp;/g, "&");
    if (!action) {
      throw new Error(`Немає форми входу для ${username}: ${html.slice(0, 400)}`);
    }
    response = await request(new URL(action, keycloak), {
      method: "POST",
      jar,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username, password: "password" }),
    });
    html = await response.text();
  }
  throw new Error(`Забагато кроків входу для ${username}`);
}

async function call(method, path, token, body) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text.slice(0, 180);
  }
  return { status: response.status, body: parsed };
}

const tokens = {
  viewerPassword: await passwordToken("viewer"),
  writerPassword: await passwordToken("writer"),
  service: await clientCredentialsToken(),
  viewerCode: await authorizationCodeToken("viewer"),
  writerCode: await authorizationCodeToken("writer"),
};

const identities = Object.fromEntries(
  Object.entries(tokens).map(([name, token]) => [name, rolesOf(token)]),
);

const created = await call("POST", "/categories", tokens.writerPassword, {
  name: `Lab5 ${Date.now()}`,
  description: "Створено під час перевірки авторизації",
});
const categoryId = created.body?.id;

const checks = [
  ["GET / без токена", await call("GET", "/")],
  ["GET /categories без токена", await call("GET", "/categories")],
  ["GET /categories viewer password", await call("GET", "/categories", tokens.viewerPassword)],
  ["POST /categories viewer password", await call("POST", "/categories", tokens.viewerPassword, { name: "denied" })],
  ["GET /categories writer password", await call("GET", "/categories", tokens.writerPassword)],
  ["POST /categories writer password", created],
  ["GET /categories service", await call("GET", "/categories", tokens.service)],
  ["GET /categories viewer auth code", await call("GET", "/categories", tokens.viewerCode)],
  ["POST /categories writer auth code", await call("POST", "/products", tokens.writerCode, categoryId ? { name: "Auth code product", price: 10, category_id: categoryId } : { name: "x", price: 1, category_id: 1 })],
  ["POST /products viewer auth code", await call("POST", "/products", tokens.viewerCode, { name: "nope", price: 1, category_id: categoryId ?? 1 })],
];

if (categoryId) {
  checks.push([
    "DELETE /categories writer password",
    await call("DELETE", `/categories/${categoryId}`, tokens.writerPassword),
  ]);
}

const report = {
  identities,
  checks: checks.map(([name, result]) => ({
    name,
    status: result.status,
    hint:
      result.body && typeof result.body === "object"
        ? result.body.message ?? result.body.name ?? result.body.statusCode
        : result.body,
  })),
};

console.log(JSON.stringify(report, null, 2));
