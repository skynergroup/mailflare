import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeAdminRequest } from "@/app/api/admin/update/utils";
import { hasValidSessionMutationOrigin } from "@/lib/auth/origin";
import { admitInboundMessage } from "@/lib/email/inbound-admission";
import { readHeaderMap } from "@/lib/email/provider-trace";
import type { InboundQueueMessage } from "@/lib/email/inbound";

const replayInput = z.object({
	items: z.array(z.object({
		from: z.string(),
		to: z.string().min(1),
		rawR2Key: z.string().startsWith("inbound/"),
		headers: z.record(z.string(), z.string()).optional(),
		senderIp: z.string().optional(),
		verdicts: z.object({ spf: z.string().optional(), dkim: z.string().optional(), dmarc: z.string().optional(), spam: z.string().optional(), virus: z.string().optional() }).optional(),
		quarantineKey: z.string().regex(/^quarantine\/\d{4}-\d{2}-\d{2}\/inbound\/.+/).optional(),
	})).max(100).default([]),
	quarantineKeys: z.array(z.string().regex(/^quarantine\/\d{4}-\d{2}-\d{2}\/inbound\/.+/)).max(100).default([]),
});

export async function POST(request: Request) {
	const authorization = await authorizeAdminRequest(request);
	if ("error" in authorization) return authorization.error;
	if (!hasValidSessionMutationOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
	const input = replayInput.safeParse(await request.json().catch(() => null));
	if (!input.success || !input.data.items.length && !input.data.quarantineKeys.length) {
		return NextResponse.json({ error: "Supply items or quarantineKeys" }, { status: 400 });
	}
	const { env } = authorization;
	const results: { key: string; status: string }[] = [];
	const entries = [...input.data.items.map((payload) => ({ key: payload.rawR2Key, payload })),
		...input.data.quarantineKeys.map((key) => ({ key, payload: null }))];
	for (const { key, payload } of entries) {
		try {
			const raw = await env.BUCKET.get(key);
			if (!raw) {
				results.push({ key, status: "missing" });
				continue;
			}
			const bytes = await raw.arrayBuffer();
			const rawR2Key = payload?.rawR2Key ?? key.replace(/^quarantine\/\d{4}-\d{2}-\d{2}\//, "");
			const message: InboundQueueMessage = payload ?? {
				from: raw.customMetadata?.from ?? "",
				to: raw.customMetadata?.to ?? "",
				rawR2Key,
				headers: readHeaderMap(bytes),
				quarantineKey: key,
			};
			if (!message.to) {
				results.push({ key, status: "missing_recipient" });
				continue;
			}
			if (!await admitInboundMessage(env, rawR2Key, raw.size)) {
				results.push({ key, status: "over_quota" });
				continue;
			}
			if (!payload) await env.BUCKET.put(rawR2Key, bytes, { httpMetadata: raw.httpMetadata, customMetadata: raw.customMetadata });
			await env.INBOUND_QUEUE.send(message);
			results.push({ key, status: "queued" });
		} catch (error) {
			console.error("Inbound replay failed", { key, error });
			results.push({ key, status: "failed" });
		}
	}
	return NextResponse.json({ results }, { status: 202 });
}
