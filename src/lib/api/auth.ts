import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/cookies";
import { authenticateApiKeyValue, hasScope } from "@/lib/api/key-auth";
import type { ApiAuthResult } from "@/lib/api/key-auth-types";
import { allowAppPasswordGuess, bearerSecret, warnUnknownKey } from "@/lib/auth/app-passwords";

export type { ApiAuthResult };

export function authenticateApiKey(env: CloudflareEnv, request: Request): Promise<ApiAuthResult | Response | null>;
export function authenticateApiKey(env: CloudflareEnv, authorization: string | null): Promise<ApiAuthResult | null>;
export async function authenticateApiKey(env: CloudflareEnv, requestOrAuthorization: Request | string | null): Promise<ApiAuthResult | Response | null> {
	if (requestOrAuthorization === null || typeof requestOrAuthorization === "string") {
		return requestOrAuthorization?.startsWith("Bearer ") ? authenticateApiKeyValue(env, requestOrAuthorization.slice(7)) : null;
	}
	const request = requestOrAuthorization;
	const secret = bearerSecret(request);
	if (!secret) return null;
	if (!(await allowAppPasswordGuess(env, request, secret))) {
		return NextResponse.json({ error: "Too many attempts" }, { status: 429, headers: { "Retry-After": "60" } });
	}
	const auth = await authenticateApiKeyValue(env, secret);
	if (!auth) warnUnknownKey("api/v1", request, secret);
	return auth;
}

export const requireScope = hasScope;

/**
 * Session auth for route handlers that want the 401 response in hand. `requireUser` throws an
 * `UnauthorizedError`, which the route runtime turns into a 401 when a handler lets it escape.
 */
export async function requireSessionUser(env: CloudflareEnv, request: Request) {
	const user = await getCurrentUser(env, request);
	if (!user) {
		return { user: null, error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
	}
	return { user, error: null } as const;
}
