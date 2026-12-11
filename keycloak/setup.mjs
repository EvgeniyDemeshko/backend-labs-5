const base = process.env.KEYCLOAK_URL ?? "http://localhost:8080";

const password = "password";
const serviceSecret = "service-app-secret";
const productsSecret = "products-app-secret";

async function waitReady() {
  for (let attempt = 1; attempt <= 90; attempt++) {
    try {
      const response = await fetch(`${base}/realms/master`);
      if (response.ok) return;
    } catch {
      // Keycloak is still booting.
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error("Keycloak не відповів на /realms/master");
}

async function adminToken() {
  const body = new URLSearchParams({
    client_id: "admin-cli",
    grant_type: "password",
    username: "admin",
    password: "admin",
  });
  const response = await fetch(
    `${base}/realms/master/protocol/openid-connect/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    },
  );
  if (!response.ok) {
    throw new Error(`Admin token ${response.status}: ${await response.text()}`);
  }
  return (await response.json()).access_token;
}

async function api(token, path, { method = "GET", body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  const parsed = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = new Error(`${method} ${path} -> ${response.status}: ${text}`);
    error.status = response.status;
    throw error;
  }
  return { body: parsed, location: response.headers.get("location") };
}

function idFromLocation(location) {
  return location.split("/").filter(Boolean).pop();
}

async function ensureRealm(token) {
  const exists = await fetch(`${base}/admin/realms/yevhenii`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (exists.ok) {
    console.log("Realm yevhenii вже існує, конфігурацію не перезаписую.");
    return false;
  }
  await api(token, "/admin/realms", {
    method: "POST",
    body: {
      realm: "yevhenii",
      displayName: "Yevhenii",
      enabled: true,
      sslRequired: "none",
      registrationAllowed: false,
      loginWithEmailAllowed: true,
      duplicateEmailsAllowed: false,
      resetPasswordAllowed: false,
      editUsernameAllowed: false,
    },
  });
  console.log("Створено realm yevhenii");
  return true;
}

async function createClient(token, representation) {
  await api(token, "/admin/realms/yevhenii/clients", {
    method: "POST",
    body: representation,
  });
  const found = await api(
    token,
    `/admin/realms/yevhenii/clients?clientId=${encodeURIComponent(representation.clientId)}`,
  );
  const client = found.body.find((item) => item.clientId === representation.clientId);
  if (!client) throw new Error(`Не знайдено клієнта ${representation.clientId}`);
  return client.id;
}

async function findClient(token, clientId) {
  const found = await api(
    token,
    `/admin/realms/yevhenii/clients?clientId=${encodeURIComponent(clientId)}`,
  );
  return found.body.find((item) => item.clientId === clientId) ?? null;
}

async function ensureClientRole(token, clientUuid, role) {
  try {
    await api(token, `/admin/realms/yevhenii/clients/${clientUuid}/roles`, {
      method: "POST",
      body: role,
    });
  } catch (error) {
    if (error.status !== 409) throw error;
  }
  return (
    await api(
      token,
      `/admin/realms/yevhenii/clients/${clientUuid}/roles/${encodeURIComponent(role.name)}`,
    )
  ).body;
}

async function ensureUser(token, representation) {
  const existing = await api(
    token,
    `/admin/realms/yevhenii/users?username=${encodeURIComponent(representation.username)}&exact=true`,
  );
  const found = existing.body.find(
    (item) => item.username === representation.username.toLowerCase(),
  );
  if (found) return found.id;
  const created = await api(token, "/admin/realms/yevhenii/users", {
    method: "POST",
    body: representation,
  });
  return idFromLocation(created.location);
}

async function assignClientRoles(token, userId, clientUuid, roles) {
  try {
    await api(
      token,
      `/admin/realms/yevhenii/users/${userId}/role-mappings/clients/${clientUuid}`,
      { method: "POST", body: roles },
    );
  } catch (error) {
    if (error.status !== 409) throw error;
  }
}

async function ensureProductsApp(token) {
  const representation = {
    clientId: "products-app",
    name: "Products API",
    description:
      "Confidential-клієнт NestJS: authorization code і client credentials",
    protocol: "openid-connect",
    enabled: true,
    publicClient: false,
    bearerOnly: false,
    secret: productsSecret,
    clientAuthenticatorType: "client-secret",
    standardFlowEnabled: true,
    implicitFlowEnabled: false,
    directAccessGrantsEnabled: true,
    serviceAccountsEnabled: true,
    fullScopeAllowed: true,
    redirectUris: [
      "http://localhost:3000/*",
      "http://localhost:3000/api/oauth2-redirect.html",
      "https://oauth.pstmn.io/v1/callback",
    ],
    webOrigins: ["http://localhost:3000", "https://oauth.pstmn.io", "+"],
  };

  let client = await findClient(token, "products-app");
  if (!client) {
    await createClient(token, representation);
    client = await findClient(token, "products-app");
    console.log("Створено клієнт products-app");
  } else {
    await api(token, `/admin/realms/yevhenii/clients/${client.id}`, {
      method: "PUT",
      body: { ...client, ...representation },
    });
    console.log("Оновлено клієнт products-app");
  }

  const viewer = await ensureClientRole(token, client.id, {
    name: "ProductsApiViewer",
    description: "Перегляд категорій і товарів",
  });
  const writer = await ensureClientRole(token, client.id, {
    name: "ProductsApiWriter",
    description: "Створення, зміна і видалення категорій і товарів",
  });

  const users = [
    {
      username: "viewer",
      firstName: "Api",
      lastName: "Viewer",
      email: "viewer@lab.local",
      roles: [viewer],
    },
    {
      username: "writer",
      firstName: "Api",
      lastName: "Writer",
      email: "writer@lab.local",
      roles: [writer],
    },
  ];

  for (const user of users) {
    const userId = await ensureUser(token, {
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      emailVerified: true,
      enabled: true,
    });
    await api(token, `/admin/realms/yevhenii/users/${userId}/reset-password`, {
      method: "PUT",
      body: { type: "password", value: password, temporary: false },
    });
    await assignClientRoles(token, userId, client.id, user.roles);
    console.log(`Ролі products-app призначено ${user.username}`);
  }

  const serviceAccount = (
    await api(
      token,
      `/admin/realms/yevhenii/clients/${client.id}/service-account-user`,
    )
  ).body;
  await assignClientRoles(token, serviceAccount.id, client.id, [
    viewer,
    writer,
  ]);
  console.log(
    "Service account products-app має ProductsApiViewer і ProductsApiWriter",
  );
}

async function main() {
  await waitReady();
  const token = await adminToken();
  const created = await ensureRealm(token);
  if (!created) {
    console.log("Realm yevhenii вже існує, базову конфігурацію не перезаписую.");
    await ensureProductsApp(token);
    return;
  }

  const nestId = await createClient(token, {
    clientId: "nest-app",
    name: "NestJS API",
    description: "Bearer-only клієнт бекенду",
    protocol: "openid-connect",
    enabled: true,
    bearerOnly: true,
    publicClient: false,
    standardFlowEnabled: false,
    implicitFlowEnabled: false,
    directAccessGrantsEnabled: false,
    serviceAccountsEnabled: false,
    fullScopeAllowed: true,
  });

  await createClient(token, {
    clientId: "swagger-app",
    name: "Swagger UI",
    description: "Public-клієнт для Authorization Code, Implicit і Password",
    protocol: "openid-connect",
    enabled: true,
    publicClient: true,
    bearerOnly: false,
    standardFlowEnabled: true,
    implicitFlowEnabled: true,
    directAccessGrantsEnabled: true,
    serviceAccountsEnabled: false,
    fullScopeAllowed: true,
    redirectUris: ["http://localhost:8081/*"],
    webOrigins: ["http://localhost:8081", "+"],
  });

  await createClient(token, {
    clientId: "service-app",
    name: "Service account",
    description: "Confidential-клієнт для Client Credentials",
    protocol: "openid-connect",
    enabled: true,
    publicClient: false,
    bearerOnly: false,
    secret: serviceSecret,
    clientAuthenticatorType: "client-secret",
    standardFlowEnabled: false,
    implicitFlowEnabled: false,
    directAccessGrantsEnabled: false,
    serviceAccountsEnabled: true,
    fullScopeAllowed: true,
    webOrigins: ["http://localhost:8081", "+"],
  });

  for (const role of [
    { name: "admin", description: "Адміністратор API" },
    { name: "user", description: "Користувач API" },
  ]) {
    await api(token, `/admin/realms/yevhenii/clients/${nestId}/roles`, {
      method: "POST",
      body: role,
    });
  }

  await api(token, "/admin/realms/yevhenii/roles", {
    method: "POST",
    body: {
      name: "app-admin",
      description: "Адміністратор застосунку",
      composite: true,
    },
  });
  await api(token, "/admin/realms/yevhenii/roles", {
    method: "POST",
    body: {
      name: "app-user",
      description: "Користувач застосунку",
      composite: true,
    },
  });

  const adminRole = (
    await api(token, `/admin/realms/yevhenii/clients/${nestId}/roles/admin`)
  ).body;
  const userRole = (
    await api(token, `/admin/realms/yevhenii/clients/${nestId}/roles/user`)
  ).body;
  await api(token, "/admin/realms/yevhenii/roles/app-admin/composites", {
    method: "POST",
    body: [adminRole],
  });
  await api(token, "/admin/realms/yevhenii/roles/app-user/composites", {
    method: "POST",
    body: [userRole],
  });

  const groups = {};
  for (const name of ["users", "admins"]) {
    const createdGroup = await api(token, "/admin/realms/yevhenii/groups", {
      method: "POST",
      body: { name },
    });
    groups[name] = idFromLocation(createdGroup.location);
  }

  const appUser = (await api(token, "/admin/realms/yevhenii/roles/app-user")).body;
  const appAdmin = (await api(token, "/admin/realms/yevhenii/roles/app-admin")).body;
  await api(token, `/admin/realms/yevhenii/groups/${groups.users}/role-mappings/realm`, {
    method: "POST",
    body: [appUser],
  });
  await api(token, `/admin/realms/yevhenii/groups/${groups.admins}/role-mappings/realm`, {
    method: "POST",
    body: [appAdmin],
  });

  const users = [
    {
      username: "User1",
      firstName: "User",
      lastName: "One",
      email: "user1@lab.local",
      roles: [appUser],
      groupIds: [groups.users],
    },
    {
      username: "User2",
      firstName: "User",
      lastName: "Two",
      email: "user2@lab.local",
      roles: [appAdmin],
      groupIds: [groups.admins],
    },
    {
      username: "User3",
      firstName: "User",
      lastName: "Three",
      email: "user3@lab.local",
      roles: [appUser, appAdmin],
      groupIds: [groups.users, groups.admins],
    },
  ];

  for (const user of users) {
    const createdUser = await api(token, "/admin/realms/yevhenii/users", {
      method: "POST",
      body: {
        username: user.username,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        emailVerified: true,
        enabled: true,
      },
    });
    const userId = idFromLocation(createdUser.location);
    await api(token, `/admin/realms/yevhenii/users/${userId}/reset-password`, {
      method: "PUT",
      body: { type: "password", value: password, temporary: false },
    });
    await api(token, `/admin/realms/yevhenii/users/${userId}/role-mappings/realm`, {
      method: "POST",
      body: user.roles,
    });
    for (const groupId of user.groupIds) {
      await api(token, `/admin/realms/yevhenii/users/${userId}/groups/${groupId}`, {
        method: "PUT",
      });
    }
    console.log(`Створено ${user.username}`);
  }

  console.log("Realm yevhenii налаштовано.");
  await ensureProductsApp(token);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
