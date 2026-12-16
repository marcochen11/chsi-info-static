import {normalize, withRecent} from "./catalog.js";

const storageKey = "douyin-vue.search-history";
let searchData;
let authorData;

export function matchWorks(works, authors, query, kind) {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    return works.filter(work => {
        const album = Boolean(work.images?.length || work.image_infos?.length);
        if ((kind === "video" && album) || (kind === "album" && !album)) return false;
        const author = authors[String(work.author_user_id)];
        const summary = normalize([
            work.desc, author?.nickname, author?.unique_id, author?.short_id, work.author_user_id,
        ].join(" "));
        return words.every(word => summary.includes(word));
    });
}

async function fetchJSON(name) {
    const response = await fetch(new URL(`./unpacked/data/${name}.json`, import.meta.url));
    if (!response.ok) throw Error(name);
    return response.json();
}

function loadAuthors() {
    authorData ??= fetchJSON("users").catch(error => {
        authorData = undefined;
        throw error;
    });
    return authorData;
}

function loadDirectory() {
    if (!searchData) {
        searchData = Promise.all([fetchJSON("videos"), loadAuthors()]).then(([works, users]) => {
            const authors = Object.fromEntries(users.map(user => [String(user.uid), user]));
            return {works, authors};
        }).catch(error => {
            searchData = undefined;
            throw error;
        });
    }
    return searchData;
}

export function setupWorkSearch(Search, toDetail, imageURL) {
    const {h, ref, shallowRef, computed} = globalThis.Vue;
    const router = globalThis.VueRouter.useRouter();
    const route = globalThis.VueRouter.useRoute();
    const input = ref(String(route.query.q ?? ""));
    const keyword = computed(() => typeof route.query.q === "string" ? route.query.q : "");
    const kind = computed(() => ["video", "album"].includes(route.query.type) ? route.query.type : "all");
    const limit = ref(24);
    const directory = shallowRef(null);
    const failed = ref(false);
    const scroll = ref(null);
    const history = ref(readHistory());
    const authors = ref([]);
    loadAuthors().then(users => {
        authors.value = [...new Set(users.map(user => user.nickname).filter(Boolean))].slice(0, 6);
    }).catch(() => {});

    function readHistory() {
        try {
            const items = JSON.parse(localStorage.getItem(storageKey) || "[]");
            return Array.isArray(items) ? items.filter(item => typeof item === "string") : [];
        } catch {
            return [];
        }
    }

    function setHistory(items) {
        history.value = items;
        try { localStorage.setItem(storageKey, JSON.stringify(items)); } catch { /* private browsing */ }
    }

    async function load() {
        failed.value = false;
        try {
            directory.value = await loadDirectory();
        } catch {
            failed.value = true;
        }
    }

    function changeQuery(value, type = "all") {
        const text = value.trim().slice(0, 80);
        input.value = text;
        limit.value = 24;
        if (scroll.value) scroll.value.scrollTop = 0;
        router.replace({path: route.path, query: text ? {q: text, type} : {}});
        if (text) {
            setHistory(withRecent(history.value, text));
            if (!directory.value) load();
        }
    }

    if (keyword.value) load();
    const matches = computed(() => directory.value
        ? matchWorks(directory.value.works, directory.value.authors, keyword.value, kind.value)
        : []);
    const types = [["all", "综合"], ["video", "视频"], ["album", "图集"]];

    function openWork(index) {
        const {authors} = directory.value;
        const list = matches.value.slice(0, limit.value).map(work => ({
            ...work, type: "recommend-video",
            author: authors[String(work.author_user_id)] ?? {
                uid: String(work.author_user_id),
                nickname: "作者",
                avatar_168x168: {url_list: []},
                avatar_300x300: {url_list: []},
                cover_url: [],
            },
        }));
        toDetail("/video-detail", {}, {index, list});
    }

    return () => h("div", {class: "Search douyin-work-search"}, [
        h("header", {class: "header"}, [
            h("button", {
                type: "button", class: "search-back", "aria-label": "返回",
                onClick: () => router.back(),
            }, "‹"),
            h("form", {role: "search", onSubmit: event => {
                event.preventDefault();
                if (event.target.contains(document.activeElement)) document.activeElement.blur();
                changeQuery(input.value);
            }}, [
                h(Search, {
                    placeholder: "搜索作品、话题或作者",
                    modelValue: input.value,
                    mode: "dark",
                    "onUpdate:modelValue": value => { input.value = value; },
                    onClear: () => changeQuery(""),
                }),
                h("button", {type: "submit"}, "搜索"),
            ]),
        ]),
        h("div", {class: "content", ref: scroll}, keyword.value ? [
            h("div", {class: "search-types", role: "group", "aria-label": "作品类型"},
                types.map(([value, label]) => h("button", {
                    type: "button", "aria-pressed": kind.value === value,
                    onClick: () => changeQuery(keyword.value, value),
                }, label))),
            failed.value
                ? h("button", {type: "button", onClick: load}, "目录加载失败，重试")
                : h("p", {role: "status"}, !directory.value ? "正在载入作品…" :
                    matches.value.length ? `${matches.value.length} 条作品` : "没有找到相关作品"),
            h("div", {class: "search-grid"}, matches.value.slice(0, limit.value).map((work, index) => {
                const cover = work.video?.poster || work.video?.cover?.url_list?.[0];
                const nickname = directory.value.authors[String(work.author_user_id)]?.nickname;
                return h("button", {key: work.aweme_id, type: "button", onClick: () => openWork(index)}, [
                    cover && h("img", {src: imageURL(cover), alt: "", loading: "lazy"}),
                    h("strong", work.desc || "未命名作品"),
                    nickname && h("small", nickname),
                ]);
            })),
            limit.value < matches.value.length
                ? h("button", {type: "button", onClick: () => { limit.value += 24; }}, "查看更多")
                : null,
        ] : [
            history.value.length > 0 && h("div", {class: "search-history-head"}, [
                h("strong", "最近搜索"),
                history.value.length ? h("button", {type: "button", onClick: () => setHistory([])}, "清空") : null,
            ]),
            h("div", {class: "search-history"}, history.value.map(text =>
                h("button", {type: "button", key: text, onClick: () => changeQuery(text)}, text))),
            authors.value.length > 0 && h("section", {"aria-label": "搜索建议"}, [
                h("div", {class: "search-history-head"}, [h("strong", "搜索建议")]),
                h("div", {class: "search-history"}, authors.value.map(text =>
                    h("button", {type: "button", key: text, onClick: () => changeQuery(text)}, text))),
            ]),
        ]),
    ]);
}
