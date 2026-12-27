// Pairs the Winter Christmas colour theme with its own scenery and snow globe on hosts that predate
// manifest `pairing` support (Plugin API 2.20.0 / Centfox (Plugin API 2.20.0)). The host stores these three
// appearance choices in localStorage and reads them at boot, so a change needs a reload to show.

export const THEME_STORAGE_KEY = "astravia-color-theme";
export const THEME_ID = "astravia-theme-pack/christmas";
export const PAIRING_STATE_KEY = "astravia-theme-pack/pairing";

export const DECOR_KEYS = {
	texture: "astravia-new-session-texture",
	chatBackground: "astravia-chat-background",
	ornament: "astravia-hero-ornament",
};

export const CHRISTMAS_DECOR = {
	texture: "astravia-theme-pack/christmas-eve",
	chatBackground: "astravia-theme-pack/christmas-sweater",
	ornament: "astravia-theme-pack/snow-globe",
};

// What the host shows when no decor key is stored (new-session texture defaults to doodle,
// chat background and ornament default to none). Used when Christmas decor was already selected
// before pairing knew about it, so leaving the theme still returns to the neutral appearance.
const DEFAULT_DECOR = {
	texture: "doodle",
	chatBackground: null,
	ornament: null,
};

// Host ids that mean "no special decor" for each slot, matching what the host falls back to
// when a stored value is missing.
const DEFAULT_DECOR_ID = {
	texture: "doodle",
	chatBackground: "none",
	ornament: "none",
};

const FIELDS = ["texture", "chatBackground", "ornament"];

function readState(storage) {
	const raw = storage.getItem(PAIRING_STATE_KEY);
	if (!raw) return null;
	try {
		const state = JSON.parse(raw);
		if (state && typeof state === "object" && state.previous && state.applied) return state;
	} catch {
		// A corrupted marker falls through as no state, which lets the next sync repair it.
	}
	return null;
}

/**
 * Applies or restores the Christmas appearance pair in storage and reports the decor ids the
 * host should switch to. `changed: false` means nothing needs to be pushed into the running app.
 * Returns `{ changed, targets }` where targets maps slot -> host decor id.
 */
export function syncThemePairingPlan(storage, themeId) {
	const state = readState(storage);
	if (themeId === THEME_ID) {
		if (state) return { changed: false, targets: {} };
		const previous = {};
		const targets = {};
		let changed = false;
		for (const field of FIELDS) {
			const key = DECOR_KEYS[field];
			const current = storage.getItem(key);
			if (current === CHRISTMAS_DECOR[field]) {
				previous[field] = DEFAULT_DECOR[field];
				continue;
			}
			previous[field] = current;
			storage.setItem(key, CHRISTMAS_DECOR[field]);
			targets[field] = CHRISTMAS_DECOR[field];
			changed = true;
		}
		// Even with nothing to change, remember a baseline so switching away can undo the scenery.
		storage.setItem(PAIRING_STATE_KEY, JSON.stringify({ previous, applied: CHRISTMAS_DECOR }));
		return { changed, targets };
	}
	if (!state) return { changed: false, targets: {} };
	const targets = {};
	let changed = false;
	for (const field of FIELDS) {
		const key = DECOR_KEYS[field];
		// Only revert what the pairing wrote; a manual choice made since is left alone.
		if (storage.getItem(key) !== state.applied[field]) continue;
		const previous = state.previous[field];
		if (typeof previous === "string" && previous.length > 0) {
			storage.setItem(key, previous);
			targets[field] = previous;
		} else {
			storage.removeItem(key);
			targets[field] = DEFAULT_DECOR_ID[field];
		}
		changed = true;
	}
	storage.removeItem(PAIRING_STATE_KEY);
	return { changed, targets };
}

/**
 * Backwards-compatible boolean form used by older callers and tests.
 */
export function syncThemePairing(storage, themeId) {
	return syncThemePairingPlan(storage, themeId).changed;
}

const HOST_DECOR_ACTIONS = {
	texture: "setTexture",
	chatBackground: "setChatBackground",
	ornament: "setOrnament",
};

function reactFiberOf(node) {
	if (!node) return null;
	const key = Object.keys(node).find(
		(name) => name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$"),
	);
	return key ? node[key] : null;
}

/**
 * The appearance settings component keeps the same setters the decor cards call on its `model`
 * prop. Calling them updates the host's atoms and storage together, so the running window
 * switches decor immediately without a page reload (and without the black flash one causes).
 * Returns null when the appearance page is not mounted.
 */
export function findAppearanceActions(doc = typeof document === "undefined" ? null : document) {
	if (!doc || typeof doc.querySelector !== "function") return null;
	const anchor =
		doc.querySelector('[data-setting-section-id="appearance-texture"]') ??
		doc.querySelector('#appearance-texture');
	let fiber = reactFiberOf(anchor);
	const wanted = Object.values(HOST_DECOR_ACTIONS);
	for (let depth = 0; fiber && depth < 80; depth += 1) {
		const actions = fiber.memoizedProps?.model?.actions;
		if (actions && wanted.every((name) => typeof actions[name] === "function")) return actions;
		fiber = fiber.return;
	}
	return null;
}

/**
 * Pushes decor targets into the mounted host settings model. Returns true when every target was
 * handed to a host setter, false when the caller must fall back to writing storage and reloading.
 */
export function applyDecorThroughHost(targets, doc = typeof document === "undefined" ? null : document) {
	const entries = Object.entries(targets ?? {});
	if (entries.length === 0) return true;
	const actions = findAppearanceActions(doc);
	if (!actions) return false;
	let applied = 0;
	for (const [field, id] of entries) {
		const action = HOST_DECOR_ACTIONS[field];
		if (!action || typeof id !== "string") continue;
		try {
			actions[action](id);
			applied += 1;
		} catch (error) {
			console.warn(`[astravia-theme-pack] host decor setter ${action} failed`, error);
			return false;
		}
	}
	return applied === entries.length;
}
