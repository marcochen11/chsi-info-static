import {isAlbum, loadDirectory, normalize, playableWork} from "./catalog.js";
import {clearHistory, readLibrary, resumeAt, subscribeLibrary} from "./library.js";

const paths = {
    history: "/me/right-menu/look-history",
    saved: "/me/collect/video-collect",
    liked: "/me/collect/liked",
};
const titles = {history: "观看历史", saved: "我的收藏", liked: "我的喜欢"};
const statusNames = [["all", "全部"], ["unfinished", "未看完"], ["finished", "已看完"], ["album", "图集"]];

export function filterHistory(entries, filter) {
    if (filter === "album") return entries.filter(entry => entry.kind === "album");
    if (filter === "finished") return entries.filter(entry => entry.kind === "video" && entry.completed);
    if (filter === "unfinished") return entries.filter(entry => entry.kind === "video" && !entry.completed);
    return entries;
}

function timeString(seconds) {
    const total = Math.floor(seconds);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function dayKey(timestamp) {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function dayLabel(timestamp) {
    const today = new Date();
    if (dayKey(timestamp) === dayKey(today)) return "今天";
    today.setDate(today.getDate() - 1);
    if (dayKey(timestamp) === dayKey(today)) return "昨天";
    return new Intl.DateTimeFormat("zh-CN", {month: "long", day: "numeric", year: "numeric"}).format(timestamp);
}

export function libraryPage(kind, useBaseStore, imageURL) {
    return {
        name: kind === "history" ? "LookHistory" : kind === "saved" ? "VideoCollect" : "LikedWorks",
        setup() {
            const {h, ref, computed, shallowRef, onUnmounted} = globalThis.Vue;
            const router = globalThis.VueRouter.useRouter();
            const store = useBaseStore();
            const library = shallowRef(readLibrary());
            const stop = subscribeLibrary(value => { library.value = value; });
            onUnmounted(stop);
            const history = kind === "history";
            const directory = shallowRef();
            const status = ref("loading");
            const filter = ref("all");
            const query = ref("");
            const limit = ref(30);

            async function load() {
                status.value = "loading";
                try {
                    const {works, authors} = await loadDirectory();
                    directory.value = {authors, works: new Map(works.map(work => [String(work.aweme_id), work]))};
                    status.value = "ready";
                } catch {
                    status.value = "error";
                }
            }
            load();

            function goBack() {
                if (router.options.history.state.back) router.back();
                else router.replace("/me");
            }

            const allRows = computed(() => {
                if (!directory.value) return [];
                const records = history ? library.value.history : library.value[kind].map(id => ({id}));
                const {works, authors} = directory.value;
                return records.flatMap(entry => {
                    const work = works.get(entry.id);
                    return work ? [{entry, work, author: authors[String(work.author_user_id)]?.nickname}] : [];
                });
            });
            const visible = computed(() => {
                const allowed = history ? new Set(filterHistory(library.value.history, filter.value).map(entry => entry.id)) : null;
                const word = normalize(query.value);
                return allRows.value.filter(row => (!allowed || allowed.has(row.entry.id)) &&
                    (!word || normalize(`${row.work.desc ?? ""} ${row.author ?? ""}`).includes(word)));
            });
            const continueRow = computed(() => allRows.value.find(row => resumeAt(row.entry) > 0));
            const groups = computed(() => {
                const result = [];
                for (const row of visible.value.slice(0, limit.value)) {
                    const key = history ? dayKey(row.entry.at) : kind;
                    if (result.at(-1)?.key !== key) result.push({key, at: row.entry.at, rows: []});
                    result.at(-1).rows.push(row);
                }
                return result;
            });

            function openWork(row) {
                const works = visible.value.includes(row) ? visible.value.slice(0, limit.value) : [row];
                const index = works.indexOf(row);
                store.routeData = {
                    index,
                    list: works.map(({work, entry}, position) => ({
                        ...playableWork(work, directory.value.authors),
                        ...(position === index && history ? {pwaResumeSeconds: resumeAt(entry)} : {}),
                    })),
                };
                router.push("/video-detail");
            }

            function cover(work) {
                const url = work.video?.poster || work.video?.cover?.url_list?.[0];
                return url ? h("img", {src: imageURL(url), alt: "", loading: "lazy"}) : null;
            }

            function tile(row) {
                const {work, entry, author} = row;
                const meta = isAlbum(work) ? "图集" : !history ? "视频" :
                    entry.completed ? "已看完" : `已看 ${timeString(entry.position)}`;
                return h("button", {class: "work-library-card", type: "button", key: entry.id, onClick: () => openWork(row)}, [
                    h("span", {class: "work-library-cover"}, [cover(work), h("span", {class: "work-library-tag"}, meta)]),
                    h("strong", work.desc || (isAlbum(work) ? "图集作品" : "视频作品")),
                    author && h("small", author),
                ]);
            }

            function clear() {
                if (globalThis.confirm("清空此浏览器的观看历史？收藏和喜欢会保留。")) clearHistory();
            }

            return () => {
                const next = continueRow.value;
                const hasRecords = library.value[kind].length > 0;
                return h("section", {class: "work-library", "aria-label": titles[kind]}, [
                    h("header", {class: "work-library-header"}, [
                        h("button", {class: "work-library-back", type: "button", "aria-label": "返回", onClick: goBack}, "‹"),
                        h("h1", titles[kind]),
                        history && hasRecords
                            ? h("button", {class: "work-library-clear", type: "button", onClick: clear}, "清空")
                            : null,
                    ]),
                    h("div", {class: "work-library-scroll"}, [
                        hasRecords && history && h("input", {
                            class: "work-library-query", type: "search", "aria-label": "搜索观看历史",
                            placeholder: "搜标题或作者", value: query.value,
                            onInput: event => { query.value = event.target.value; limit.value = 30; },
                        }),
                        next && !query.value && ["all", "unfinished"].includes(filter.value) &&
                            h("button", {class: "work-library-continue", type: "button", onClick: () => openWork(next)}, [
                                h("span", {class: "work-library-continue-image"}, cover(next.work)),
                                h("span", {class: "work-library-continue-copy"}, [
                                    h("strong", next.work.desc || "视频作品"),
                                    h("small", `已看 ${timeString(next.entry.position)} / ${timeString(next.entry.duration)}`),
                                    h("progress", {max: next.entry.duration, value: next.entry.position, "aria-label": "观看进度"}),
                                ]),
                                h("span", {class: "work-library-continue-label"}, "继续观看"),
                            ]),
                        history && hasRecords && h("div", {class: "work-library-filters", role: "group", "aria-label": "观看状态"},
                            statusNames.map(([value, label]) => h("button", {
                                type: "button", "aria-pressed": filter.value === value,
                                onClick: () => { filter.value = value; limit.value = 30; },
                            }, label))),
                        status.value === "error" && hasRecords
                            ? h("button", {type: "button", class: "work-library-more", onClick: load}, "作品目录未加载，重试")
                            : status.value === "loading" && hasRecords
                                ? h("p", {class: "work-library-empty", role: "status"}, "正在加载作品")
                                : !visible.value.length
                                    ? h("p", {class: "work-library-empty", role: "status"},
                                        hasRecords ? "没有符合条件的作品" : `暂无${titles[kind].replace("我的", "")}`)
                                    : groups.value.map(group => h("section", {class: "work-library-group", key: group.key}, [
                                        history && h("h2", dayLabel(group.at)),
                                        h("div", {class: "work-library-grid"}, group.rows.map(tile)),
                                    ])),
                        visible.value.length > limit.value && h("button", {
                            class: "work-library-more", type: "button", onClick: () => { limit.value += 30; },
                        }, "加载更多"),
                    ]),
                ]);
            };
        },
    };
}

export const libraryPreview = {
    name: "LocalWorkPreview",
    props: {kind: {type: String, required: true}},
    setup(props) {
        const {h, shallowRef, onUnmounted} = globalThis.Vue;
        const router = globalThis.VueRouter.useRouter();
        const library = shallowRef(readLibrary());
        onUnmounted(subscribeLibrary(value => { library.value = value; }));
        return () => {
            const kind = props.kind;
            const count = library.value[kind].length;
            return h("button", {class: "work-library-profile-link", type: "button", onClick: () => router.push(paths[kind])}, [
                h("strong", titles[kind]),
                h("span", count ? `${count} 条作品 ›` : "查看 ›"),
            ]);
        };
    },
};
