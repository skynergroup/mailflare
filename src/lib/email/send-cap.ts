import { createAuditLog } from "@/lib/mailboxes/audit";

export class SendCapExceeded extends Error {
	constructor() {
		super("Outbound send cap exceeded");
		this.name = "SendCapExceeded";
	}
}

function cap(value: string | undefined, fallback: number, maximum = Number.MAX_SAFE_INTEGER): number {
	const parsed = value === undefined ? fallback : Number(value);
	if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maximum) throw new Error("Invalid outbound send cap configuration");
	return parsed;
}

export function sendCapWindow(env: CloudflareEnv, now = new Date()) {
	const day = cap(env.SEND_CAP_CYCLE_DAY, 17, 31);
	if (day === 0) throw new Error("Invalid outbound send cap cycle day");
	const cycle = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), Math.min(day, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate())));
	if (now < cycle) {
		cycle.setUTCDate(1);
		cycle.setUTCMonth(cycle.getUTCMonth() - 1);
		cycle.setUTCDate(Math.min(day, new Date(Date.UTC(cycle.getUTCFullYear(), cycle.getUTCMonth() + 1, 0)).getUTCDate()));
	}
	return {
		cycle: cycle.toISOString().slice(0, 10),
		hour: now.toISOString().slice(0, 13),
		createdAt: Math.floor(now.getTime() / 1000),
		monthly: cap(env.MONTHLY_SEND_CAP, 2500),
		hourly: cap(env.HOURLY_SEND_CAP, 100),
		jobs: cap(env.OUTBOUND_JOBS_MONTHLY_CAP, 3000),
	};
}

const sendCapacity = `
	(SELECT COALESCE(SUM(recipients), 0) FROM send_quota_ledger WHERE cycle_key = ?) + ? <= ?
	AND (SELECT COALESCE(SUM(recipients), 0) FROM send_quota_ledger WHERE hour_key = ?) + ? <= ?`;

async function rejectSend(env: CloudflareEnv): Promise<never> {
	try {
		await createAuditLog(env, { action: "email.send_cap_exceeded" });
	} finally {
		throw new SendCapExceeded();
	}
}

export async function reserveProviderSend(env: CloudflareEnv, recipients: number): Promise<void> {
	const window = sendCapWindow(env);
	const result = await env.DB.prepare(`
		INSERT INTO send_quota_ledger (reservation_id, recipients, cycle_key, hour_key, created_at)
		SELECT ?, ?, ?, ?, ? WHERE ${sendCapacity}
	`).bind(crypto.randomUUID(), recipients, window.cycle, window.hour, window.createdAt,
		window.cycle, recipients, window.monthly, window.hour, recipients, window.hourly).run();
	if (result.meta.changes === 0) await rejectSend(env);
	if (result.meta.changes !== 1) throw new Error("Outbound send reservation failed");
}

export async function admitOutboundJob(env: CloudflareEnv, jobId: string, recipients: number): Promise<void> {
	const window = sendCapWindow(env);
	jobId = `${window.cycle}:${jobId}`;
	const capacityParams = [window.cycle, recipients, window.monthly, window.hour, recipients, window.hourly];
	const result = await env.DB.prepare(`
		INSERT INTO outbound_job_admissions (job_id, cycle_key, created_at)
		SELECT ?, ?, ? WHERE ${sendCapacity}
		AND (SELECT COUNT(*) FROM outbound_job_admissions WHERE cycle_key = ?) < ?
		AND NOT EXISTS (SELECT 1 FROM outbound_job_admissions WHERE job_id = ?)
	`).bind(jobId, window.cycle, window.createdAt, ...capacityParams, window.cycle, window.jobs, jobId).run();
	if (result.meta.changes === 1) return;
	if (result.meta.changes !== 0) throw new Error("Outbound job admission failed");
	const admitted = await env.DB.prepare(`
		SELECT job_id FROM outbound_job_admissions WHERE job_id = ? AND ${sendCapacity}
	`).bind(jobId, ...capacityParams).first();
	if (!admitted) await rejectSend(env);
}
