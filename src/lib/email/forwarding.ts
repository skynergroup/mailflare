export function isForwardingAllowed(env: Pick<CloudflareEnv, "ALLOW_FORWARDING">): boolean {
	return env.ALLOW_FORWARDING === "true";
}
