import {loadProfileArchive, normalize} from "./catalog.js";
import {libraryPreview} from "./vue-library-page.js";

const groupSize = 30;

function likesLabel(value) {
    return value >= 10000 ? `${(value / 10000).toFixed(1)}万` : String(value);
}

export function makeArchiveProfile(useDetailNavigation) {
    return {
        name: "Me",
        setup() {
            const {h, ref, shallowRef, computed, watch, nextTick, resolveComponent, onUnmounted} = globalThis.Vue;
            const router = globalThis.VueRouter.useRouter();
            const navigate = useDetailNavigation();
            // The upstream app mixin registers these components after setup.
            const icon = name => h(resolveComponent("Icon"), {icon: name, "aria-hidden": true});
            const archive = shallowRef();
            const status = ref("loading");
            const tab = ref("works");
            const limit = ref(groupSize);
            const showSearch = ref(false);
            const search = ref("");
            const searchInput = ref();
            const sentinel = ref();
            let observer;

            async function load() {
                status.value = "loading";
                try {
                    archive.value = await loadProfileArchive();
                    status.value = "ready";
                } catch {
                    status.value = "error";
                }
            }
            load();

            const filtered = computed(() => {
                const works = archive.value?.works ?? [];
                const query = normalize(search.value);
                return query ? works.filter(work => normalize(`${work.desc} ${work.archivePublisher}`).includes(query)) : works;
            });
            const more = () => { limit.value += groupSize; };
            watch(sentinel, element => {
                observer?.disconnect();
                if (!element || !globalThis.IntersectionObserver) return;
                observer = new IntersectionObserver(entries => {
                    if (entries.some(entry => entry.isIntersecting) && limit.value < filtered.value.length) more();
                }, {rootMargin: "120px"});
                observer.observe(element);
            });
            onUnmounted(() => observer?.disconnect());
            watch(search, () => { limit.value = groupSize; });

            function toggleSearch() {
                tab.value = "works";
                showSearch.value = !showSearch.value;
                if (showSearch.value) nextTick(() => searchInput.value?.focus());
                else search.value = "";
            }

            function workCard(work, index) {
                return h("button", {
                    type: "button", key: work.aweme_id, class: "profile-archive-work",
                    "aria-label": [work.is_top && "置顶", work.desc || "未命名作品",
                        work.archiveCollaboration && `${work.archivePublisher}创作的合作作品`].filter(Boolean).join("，"),
                    onClick: () => navigate("/video-detail", {}, {index, list: filtered.value}),
                }, [
                    h("img", {src: work.video.poster, loading: index < 9 ? "eager" : "lazy", decoding: "async", alt: ""}),
                    work.is_top && h("span", {class: "profile-archive-pinned"}, "置顶"),
                    h("span", {class: "profile-archive-card-meta"}, [
                        icon("lucide:heart"),
                        likesLabel(work.statistics.digg_count),
                    ]),
                ]);
            }

            function header(profile) {
                return [
                    h("header", {class: "profile-archive-header", style: {backgroundImage: `url("${profile.cover}")`}}, [
                        h("div", {class: "profile-archive-heading"}, [
                            h("span", "我"),
                            h("small", "公开资料归档"),
                        ]),
                        h("div", {class: "profile-archive-identity"}, [
                            h("img", {src: profile.avatar, alt: "", width: 64, height: 64}),
                            h("div", [
                                h("h1", profile.name),
                                h("p", `抖音号 ${profile.handle}`),
                            ]),
                        ]),
                    ]),
                    h("section", {class: "profile-archive-details", "aria-label": "公开资料"}, [
                        h("dl", {class: "profile-archive-stats"}, [
                            ["获赞", profile.likes], ["朋友", profile.friends ?? "未公开"],
                            ["关注", profile.following], ["粉丝", profile.followers],
                        ].map(([label, value]) => h("div", {key: label}, [h("dt", label), h("dd", value)]))),
                        h("p", {class: "profile-archive-bio"}, profile.bio),
                        h("div", {class: "profile-archive-tags"}, [
                            profile.gender && h("span", profile.gender),
                            profile.age === null ? h("span", "年龄未公开") :
                                h("a", {href: profile.ageSource ?? profile.source, target: "_blank", rel: "noopener noreferrer",
                                    "aria-label": `${profile.age} 岁，查看公开年龄来源`}, `${profile.age} 岁`),
                            h("span", `IP 属地 · ${profile.ipRegion}`),
                        ]),
                        h("div", {class: "profile-archive-actions"}, [
                            h("button", {type: "button", onClick: toggleSearch, "aria-expanded": showSearch.value},
                                [icon("lucide:search"), "搜索作品"]),
                            h("button", {type: "button", onClick: () => router.push("/me/right-menu/look-history")},
                                [icon("lucide:history"), "观看历史"]),
                            h("a", {href: profile.source, target: "_blank", rel: "noopener noreferrer"},
                                [icon("lucide:external-link"), "抖音主页"]),
                        ]),
                    ]),
                ];
            }

            function worksSection(works) {
                return [
                    showSearch.value && h("div", {class: "profile-archive-search"}, [
                        h("input", {ref: searchInput, type: "search", value: search.value,
                            placeholder: "搜索作品标题或作者", "aria-label": "搜索作品标题或作者",
                            onInput: event => { search.value = event.target.value; }}),
                        search.value && h("small", {role: "status"}, `${works.length} 条结果`),
                    ]),
                    works.length
                        ? h("div", {class: "profile-archive-grid"}, works.slice(0, limit.value).map(workCard))
                        : h("p", {class: "profile-archive-empty"}, "没有符合条件的作品"),
                    works.length > limit.value && h("button", {ref: sentinel, type: "button",
                        class: "profile-archive-more", onClick: more}, "加载更多作品"),
                ];
            }

            return () => h("div", {class: "Me profile-archive"}, [
                h("main", {class: "profile-archive-scroll"}, archive.value ? [
                    ...header(archive.value.profile),
                    h("nav", {class: "profile-archive-tabs", "aria-label": "作品和本机资料库"}, [
                        ["works", `作品 ${archive.value.works.length}`], ["saved", "本机收藏"], ["liked", "本机喜欢"],
                    ].map(([key, label]) => h("button", {
                        type: "button", "aria-pressed": tab.value === key, key,
                        onClick: () => { tab.value = key; },
                    }, label))),
                    tab.value === "works"
                        ? h("section", {"aria-label": "已归档的作品"}, worksSection(filtered.value))
                        : h("div", {class: "profile-archive-library"}, [h(libraryPreview, {kind: tab.value})]),
                ] : [
                    h("div", {class: "profile-archive-empty", role: "status"},
                        status.value === "loading" ? "正在加载公开资料和作品" : "资料加载失败"),
                    status.value === "error" && h("button", {
                        type: "button", class: "profile-archive-more", onClick: load,
                    }, "重新加载"),
                ]),
                h(resolveComponent("BaseFooter"), {initTab: 5}),
            ]);
        },
    };
}
