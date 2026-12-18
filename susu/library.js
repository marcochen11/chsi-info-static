import {isAlbum} from "./catalog.js";
import {localKey, site} from "./site.js";

const key = localKey("douyin-vue.library.v1");
const oldKey = "tide.pwa.feed.v1";
const maxHistory = 240;
const idOf = value => String(value ?? "");
const validId = value => /^\d{1,24}$/.test(value);
const empty = {history: [], saved: [], liked: []};
const listeners = new Set();
let current;
let serialized = null;

function decode(raw, previous) {
    const stored = raw ? JSON.parse(raw) : null;
    const legacy = !stored && previous ? JSON.parse(previous) : null;
    const ids = values => Array.isArray(values) ? [...new Set(values.map(idOf).filter(validId))] : [];
    const history = Array.isArray(stored?.history) ? stored.history.filter(entry =>
        validId(entry?.id) && Number.isFinite(entry.at) && Number.isFinite(entry.position) &&
        Number.isFinite(entry.duration) && ["video", "album"].includes(entry.kind)) : [];
    return {history, saved: ids(stored?.saved ?? legacy?.saved), liked: ids(stored?.liked ?? legacy?.liked)};
}

export function readLibrary() {
    if (current) return current;
    try {
        serialized = localStorage.getItem(key);
        current = decode(serialized, !serialized && site.path === "douyin" ? localStorage.getItem(oldKey) : null);
    } catch {
        current = empty;
    }
    return current;
}

function publish(next) {
    current = next;
    for (const listener of listeners) listener(next);
}

function update(transform) {
    let previous = readLibrary();
    try {
        const raw = localStorage.getItem(key);
        if (raw !== serialized) {
            previous = decode(raw);
            serialized = raw;
        }
    } catch { /* Local storage may be unavailable in some Safari sessions. */ }
    const next = transform(previous);
    if (next === previous) return;
    try {
        const raw = JSON.stringify(next);
        localStorage.setItem(key, raw);
        serialized = raw;
    } catch { /* Retain session state. */ }
    publish(next);
}

export function subscribeLibrary(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

if (typeof window !== "undefined") {
    window.addEventListener("storage", event => {
        if (event.key !== key && event.key !== null) return;
        try {
            const next = event.key === null ? empty : decode(event.newValue);
            serialized = event.key === null ? null : event.newValue;
            publish(next);
        } catch { /* Ignore invalid data. */ }
    });
}

export function toggleReaction(kind, value) {
    const id = idOf(value);
    if (!validId(id) || !["saved", "liked"].includes(kind)) return;
    update(state => {
        const ids = state[kind];
        return {...state, [kind]: ids.includes(id) ? ids.filter(item => item !== id) : [id, ...ids]};
    });
}

export function recordView(value, kind, position = 0, duration = 0, at = Date.now()) {
    const id = idOf(value);
    if (!validId(id) || !["video", "album"].includes(kind)) return;
    if (kind === "video" && (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0)) return;
    const seconds = Math.min(duration, Math.max(0, position));
    update(state => {
        const previous = state.history.find(entry => entry.id === id);
        const nearEnd = duration > 0 && duration - seconds <= Math.min(1, duration * .05);
        const completed = Boolean(previous?.completed || nearEnd);
        const history = [{id, kind, position: seconds, duration, at, completed},
            ...state.history.filter(entry => entry.id !== id)].slice(0, maxHistory);
        return {...state, history};
    });
}

export function clearHistory() {
    update(state => ({...state, history: []}));
}

export function recordAlbum(work) {
    if (isAlbum(work)) recordView(work.aweme_id, "album");
}

export function resumeAt(entry) {
    return entry?.kind === "video" && !entry.completed && entry.position >= 1 ? entry.position : 0;
}
