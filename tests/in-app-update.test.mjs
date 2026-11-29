import assert from "node:assert/strict";
import test from "node:test";
import { loadApp } from "./helpers/real-db.mjs";

const { app, newDatabase } = await loadApp("in-app-update", `
	export { GET, POST, PATCH } from "./src/app/api/admin/update/route.ts";
	export { runAutoUpdate } from "./src/lib/update/auto-update.ts";
	export { createSession } from "./src/lib/auth/session.ts";
`);

test("all updater methods return 404 unless explicitly enabled", async (t) => {
	t.after(() => { delete globalThis.__mailflareNodeEnv; });
	for (const value of [undefined, "false", "TRUE"]) {
		globalThis.__mailflareNodeEnv = { ALLOW_IN_APP_UPDATE: value };
		for (const method of ["GET", "POST", "PATCH"]) {
			const response = await app[method](new Request("http://localhost/api/admin/update", { method }));
			assert.equal(response.status, 404, `${method} with ${value}`);
		}
		await app.runAutoUpdate({ ALLOW_IN_APP_UPDATE: value });
	}
});

test("enabled updater retains authentication and settings behavior", async (t) => {
	const { env, sqlite } = await newDatabase(t, `
		INSERT INTO users (id, email, password_hash, name, role, is_primary_admin, created_at)
		VALUES ('admin', 'owner@example.com', 'hash', 'Owner', 'admin', 1, 1);
	`);
	env.ALLOW_IN_APP_UPDATE = "true";
	env.MAILFLARE_RUNTIME = "node";
	globalThis.__mailflareNodeEnv = env;
	t.after(() => { delete globalThis.__mailflareNodeEnv; });
	assert.equal((await app.GET(new Request("http://localhost/api/admin/update"))).status, 401);
	const token = await app.createSession(env, "admin");
	const request = (method, body) => new Request("http://localhost/api/admin/update", {
		method,
		headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
		...(body ? { body: JSON.stringify(body) } : {}),
	});
	assert.equal((await app.GET(request("GET"))).status, 200);
	assert.equal((await app.PATCH(request("PATCH", { autoUpdate: true }))).status, 200);
	assert.equal(sqlite.prepare("SELECT auto_update FROM app_settings WHERE id = 'default'").get().auto_update, 1);
	assert.equal((await app.POST(request("POST"))).status, 400);
});
