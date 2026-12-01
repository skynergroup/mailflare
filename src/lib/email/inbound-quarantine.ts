import { createAuditLog } from "@/lib/mailboxes/audit";
import type { InboundQueueMessage } from "./inbound";

export async function quarantineInboundMessage(env: CloudflareEnv, payload: InboundQueueMessage, reason: string): Promise<void> {
	const raw = await env.BUCKET.get(payload.rawR2Key);
	if (!raw) throw new Error(`Missing R2 object: ${payload.rawR2Key}`);
	const quarantineKey = `quarantine/${new Date().toISOString().slice(0, 10)}/${payload.rawR2Key}`;
	await env.BUCKET.put(quarantineKey, raw.body, {
		httpMetadata: raw.httpMetadata,
		customMetadata: { ...raw.customMetadata, from: payload.from, to: payload.to, rawR2Key: payload.rawR2Key },
	});
	await createAuditLog(env, { action: "email.inbound_quarantined", metadata: { ...payload, quarantineKey, reason } });
	await env.BUCKET.delete(payload.rawR2Key);
	if (payload.quarantineKey && payload.quarantineKey !== quarantineKey) await env.BUCKET.delete(payload.quarantineKey);
}
