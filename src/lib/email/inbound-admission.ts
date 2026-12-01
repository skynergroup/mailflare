function cap(value: string | undefined, fallback: number): number {
	const parsed = value === undefined ? fallback : Number(value);
	if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error("Invalid inbound cap configuration");
	return parsed;
}

export async function admitInboundMessage(env: CloudflareEnv, rawR2Key: string, rawSize: number): Promise<boolean> {
	try {
		if (!Number.isSafeInteger(rawSize) || rawSize < 0 || !Number.isSafeInteger(rawSize * 3)) throw new Error("Invalid inbound size");
		const now = new Date();
		const day = now.toISOString().slice(0, 10);
		const result = await env.DB.prepare(`
			INSERT INTO inbound_admission (reservation_id, raw_r2_key, day_key, raw_bytes, reserved_bytes, created_at)
			SELECT ?, ?, ?, ?, ?, ?
			WHERE (SELECT COUNT(*) FROM inbound_admission WHERE day_key = ?) + 1 <= ?
			AND (SELECT COALESCE(SUM(raw_bytes), 0) FROM inbound_admission WHERE day_key = ?) + ? <= ?
			AND (SELECT COALESCE(SUM(reserved_bytes), 0) FROM inbound_admission) + ? <= ?
		`).bind(crypto.randomUUID(), rawR2Key, day, rawSize, rawSize * 3, Math.floor(now.getTime() / 1000),
			day, cap(env.INBOUND_DAILY_CAP, 1000), day, rawSize, cap(env.INBOUND_DAILY_BYTES, 157286400),
			rawSize * 3, cap(env.STORED_BYTES_CAP, 8589934592)).run();
		return result.meta.changes === 1;
	} catch (error) {
		console.error("Inbound admission failed", error);
		return false;
	}
}
