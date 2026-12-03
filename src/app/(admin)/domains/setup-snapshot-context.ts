import { createContext, useContext, useEffect } from "react";
import type { ProviderStateKind } from "@/lib/domains/provider-state-types";
import type { DomainSetupSnapshot } from "@/lib/domains/setup-snapshot-types";

export function createSetupSnapshotStore(snapshot: DomainSetupSnapshot | undefined) {
	if (!snapshot) return undefined;
	return {
		snapshot,
		rememberSetup(kind: ProviderStateKind, value: unknown) {
			snapshot.states[kind] = value;
		},
		rememberResendKey(configured: boolean) {
			snapshot.resendKey.configured = configured;
		},
	};
}

/** The saved setup that came with the DNS view; sections start from it while they refresh. */
export const SetupSnapshotContext = createContext<ReturnType<typeof createSetupSnapshotStore>>(undefined);

export const useSetupSnapshot = () => useContext(SetupSnapshotContext)?.snapshot;

/**
 * Writes what a section now shows back into the snapshot. The page keeps the DNS view while it is closed, so
 * reopening starts from this instead of what first arrived.
 */
export function useRememberSetup(kind: ProviderStateKind, value: unknown) {
	const store = useContext(SetupSnapshotContext);
	useEffect(() => {
		if (store && value) store.rememberSetup(kind, value);
	}, [store, kind, value]);
}

export function useRememberResendKey(configured: boolean | null) {
	const store = useContext(SetupSnapshotContext);
	useEffect(() => {
		if (store && configured !== null) store.rememberResendKey(configured);
	}, [store, configured]);
}
