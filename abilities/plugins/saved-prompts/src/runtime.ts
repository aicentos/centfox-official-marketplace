import type { PluginComposerDraftApi, PluginI18nApi, PluginStorageApi, PluginUiApi } from "@astravia-org/plugin-sdk";
import { useSyncExternalStore } from "react";
import { PromptStore } from "./store";

export const LIBRARY_VIEW_ID = "library";

export type LibraryRequest =
	| { readonly seq: number; readonly kind: "browse" }
	| { readonly seq: number; readonly kind: "new" }
	| { readonly seq: number; readonly kind: "edit"; readonly id: string };

interface LibraryChannel {
	request: LibraryRequest | null;
	readonly subscribe: (listener: () => void) => () => void;
	readonly publish: (intent: { readonly kind: "browse" } | { readonly kind: "new" } | { readonly kind: "edit"; readonly id: string }) => void;
}

function createLibraryChannel(): LibraryChannel {
	const listeners = new Set<() => void>();
	let seq = 0;
	const channel: LibraryChannel = {
		request: null,
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		publish(intent) {
			seq += 1;
			channel.request = { ...intent, seq };
			for (const listener of listeners) listener();
		},
	};
	return channel;
}

interface Runtime {
	readonly store: PromptStore;
	readonly ui: PluginUiApi;
	readonly i18n: PluginI18nApi;
	readonly library: LibraryChannel;
	/** Composers on screen, the latest last. Their draft is the only way to add text without losing what is typed. */
	readonly composers: PluginComposerDraftApi[];
}

// Module Federation may evaluate this module more than once, so the shared state lives on globalThis.
const KEY = "__astraviaSavedPrompts__";

export function setRuntime(ctx: { storage: PluginStorageApi; ui: PluginUiApi; i18n: PluginI18nApi }): PromptStore {
	const store = new PromptStore(ctx.storage, (error) =>
		ctx.ui.notify({ message: ctx.i18n.t("notify.saveFailed"), error }),
	);
	(globalThis as Record<string, unknown>)[KEY] = {
		store,
		ui: ctx.ui,
		i18n: ctx.i18n,
		library: createLibraryChannel(),
		composers: [],
	} satisfies Runtime;
	return store;
}

export function runtime(): Runtime {
	const value = (globalThis as Record<string, unknown>)[KEY];
	if (!value) throw new Error("Saved Prompts is not active");
	return value as Runtime;
}

export function useLibraryRequest(): LibraryRequest | null {
	const { library } = runtime();
	return useSyncExternalStore(library.subscribe, () => library.request);
}
