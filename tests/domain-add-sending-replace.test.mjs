import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import test, { after } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = mkdtempSync(join(root, "tests", ".tmp-domain-add-sending-"));
after(() => rmSync(outDir, { recursive: true, force: true }));

const mocks = {
	"@/lib/deliverability/mta-sts-guard": "export const assertMxChangeAllowed=async()=>{};export const republishMtaStsAfterMxChange=async()=>{};export const assertDomainRemovable=async()=>{};export class ForceDeleteConfirmError extends Error{};export const forceCleanupMtaSts=async()=>({leftovers:[],cachedUntil:null});",
	"@/lib/mailboxes/audit": "export async function createAuditLog(){}",
	"@/lib/domains/adopt-zone": "export async function assertNoRelatedDomain(){}",
	"drizzle-orm": "export const eq=(c,v)=>({eq:[c,v]});export const and=(...a)=>({and:a});export const ne=(c,v)=>({ne:[c,v]});export const inArray=(c,v)=>({inArray:[c,v]});",
	"@/db/schema": "export const domains={};export const mailboxes={};",
	"@/db": "const rows={from(){return rows},where(){return rows},limit(){return Promise.resolve([])}};export function getDb(){return {select(){return rows}}}",
	"@/lib/mailboxes/domain-addresses": "export async function ensureMailboxDomainRouting(){}",
	"@/lib/ids": "export const newId=(p)=>p",
	"@/lib/cloudflare-api": "export const disableEmailRouting=async()=>{},getEmailRoutingDns=async()=>{},getEmailRoutingSettings=async()=>{},getSendingSubdomainDns=async()=>{},deleteSendingSubdomain=async()=>{},listSendingSubdomains=async()=>{};",
	"@/lib/domains/cloudflare-cleanup": "export async function deleteEmailRoutingRulesForDomain(){}",
	"@/lib/domains/provision": "export const isManualZone=(zoneId)=>zoneId==='manual';export async function provisionDomainOnCloudflare(env,hostname,options){globalThis.__provisionOptions=options;throw new Error('stop')}",
	"@/lib/domains/dns-audit": "export const auditDomainDns=async()=>undefined",
	"@/lib/domains/receiving-dns": "export const isInboundMxPublished=async()=>false",
	"@/lib/domains/rollback": "export async function rollbackDomainProvisioning(){}",
	"@/lib/domains/sending-status": "export const findSendingSubdomain=()=>null",
	"@/lib/domains/preflight": "export async function preflightDomain(){}",
};
await build({
	stdin: { contents: "export { addDomainForUser, getDomainDns } from './src/lib/domains/service';export { getDomainDnsView, summariseDomainDns, isDomainDnsReady } from './src/lib/domains/dns-view';", resolveDir: root, loader: "ts" },
	outfile: join(outDir, "service.mjs"),
	bundle: true,
	platform: "node",
	format: "esm",
	packages: "external",
	alias: { "@": join(root, "src") },
	plugins: [{
		name: "mock-deps",
		setup(builder) {
			const names = Object.keys(mocks).map((name) => name.replace(/[/.-]/g, "\\$&")).join("|");
			builder.onResolve({ filter: new RegExp(`^(${names})$`) }, (args) => ({ path: args.path, namespace: "mock" }));
			builder.onLoad({ filter: /.*/, namespace: "mock" }, (args) => ({ contents: mocks[args.path], loader: "js" }));
		},
	}],
	logLevel: "silent",
});
const { addDomainForUser, getDomainDns, getDomainDnsView, summariseDomainDns, isDomainDnsReady } = await import(pathToFileURL(join(outDir, "service.mjs")).href);

test("confirming the MX replacement reaches the sending step when another service receives mail", async () => {
	await assert.rejects(addDomainForUser({}, "u1", "example.com", { receivingProvider: "resend", sendingProvider: "cloudflare", replaceMxRecords: true }), /stop/);
	assert.equal(globalThis.__provisionOptions.enableSending, true);
	assert.equal(globalThis.__provisionOptions.enableRouting, false);
	assert.equal(globalThis.__provisionOptions.replaceMxRecords, true);
});

const manualDomain = {
	id: "dom1",
	hostname: "example.com",
	zoneId: "manual",
	receivingProvider: "cloudflare",
	sendingProvider: "cloudflare",
	sendingEnabled: true,
};

test("manual Cloudflare sending uses the stored enabled status with the binding mailer", async () => {
	const dns = await getDomainDns({}, manualDomain);
	assert.equal(dns.sendingEnabled, true);
});

test("manual sending with another provider ignores the stored enabled status", async () => {
	const dns = await getDomainDns({}, { ...manualDomain, sendingProvider: "none" });
	assert.equal(dns.sendingEnabled, false);
});

test("an old saved DNS view is refreshed without invalidating manual readiness", async () => {
	const settings = "manual:cloudflare:cloudflare";
	const objects = new Map([
		["dns-checks/dom1/view.json", JSON.stringify({ settings, value: { sendingEnabled: false } })],
		["dns-checks/dom1/ready.json", JSON.stringify({ settings, value: true })],
	]);
	const env = {
		BUCKET: {
			async get(key) {
				const value = objects.get(key);
				return value ? { text: async () => value } : null;
			},
			async put(key, value) { objects.set(key, value); },
		},
	};
	const view = await getDomainDnsView(env, manualDomain, { saved: true });
	assert.equal(view.sendingEnabled, true);
	assert.equal((await summariseDomainDns(env, manualDomain, { saved: true })).sendingEnabled, true);
	assert.equal(await isDomainDnsReady(env, manualDomain, { saved: true }), true);
	assert.equal(JSON.parse(objects.get("dns-checks/dom1/ready.json")).settings, settings);
	const disabled = await getDomainDnsView(env, { ...manualDomain, sendingEnabled: false }, { saved: true });
	assert.equal(disabled.sendingEnabled, false);
});
