import {filterWorks, nextIndex, withRecent} from "./catalog.js";

const archive = new URL("./archive.html", import.meta.url);
if (location.hash.startsWith("#/")) {
    archive.hash = location.hash;
    location.replace(archive);
} else {
    startFeed();
}

function startFeed() {
    const find = selector => document.querySelector(selector);
    const action = name => find(`[data-action="${name}"]`);
    const asset = path => new URL(path, import.meta.url);
    const posters = name => asset(`images/${encodeURIComponent(name)}`);
    const search = find("#feed-search");
    const comments = find("#feed-comments");
    const query = find("#query");
    const results = find("#results");
    const searchContent = find(".search-content");
    const timeline = find(".timeline");
    const status = find("#media-status");
    const media = find("#media");
    const recall = new Map();
    const storageKey = "tide.pwa.feed.v1";
    let stored = {};
    try {
        stored = JSON.parse(localStorage.getItem(storageKey) || "{}") || {};
    } catch {
        // A disabled or cleared storage profile can still browse the feed.
    }
    const liked = new Set(stored.liked ?? []);
    const saved = new Set(stored.saved ?? []);
    let notes = stored.notes ?? {};
    let recent = stored.recent ?? [];
    let sound = Boolean(stored.sound);
    let works = [];
    let byId = new Map();
    let authors = {};
    let commentIds = new Set();
    let view = {mode: "recommend", id: null, screen: "feed"};
    let active;
    let player;
    let audioBlocked = false;
    let attempt = 0;
    let loadTimer;
    let onMediaTimeout;
    let noticeTimer;
    let source = 0;
    let photo = 0;
    let manuallyPaused = false;
    let shown = 0;
    let shownSearchKey;
    let searchMatches = [];
    let searchOffset = 0;
    let commentRequest;
    let gesture;
    let wheelStep = 0;
    let catalogLoading = false;

    const author = work => authors[work.authorID]?.name ?? `作者 · ${work.authorID}`;
    const title = work => work.caption || "未命名作品";
    const setOfWorks = () => view.mode === "saved" ? works.filter(work => saved.has(work.id)) : works;
    const overlay = () => view.screen === "search" || view.screen === "results";
    const permitted = () => !overlay() && !document.hidden && !manuallyPaused && Boolean(player);
    const own = (video, token) => player === video && attempt === token;
    const showStatus = message => {
        status.textContent = message;
        status.hidden = !message;
    };
    const persist = () => {
        try {
            localStorage.setItem(storageKey, JSON.stringify({liked: [...liked], saved: [...saved], notes, recent, sound}));
        } catch {
            // Session state survives if the browser storage quota is full.
        }
    };

    function navigate(next, method = "pushState") {
        history[method]({tide: next}, "");
        setView(next);
    }

    function setView(next) {
        const previous = view;
        view = next;
        if (!overlay() && search.open) {
            searchOffset = searchContent.scrollTop;
            search.close();
        }
        if (view.screen !== "comments" && comments.open) {
            commentRequest?.abort();
            comments.close();
        }

        const visibleWorks = setOfWorks();
        const preview = view.preview;
        const work = preview ? byId.get(preview) :
            visibleWorks.find(item => item.id === view.id) ?? visibleWorks[0];
        if (work !== active) showWork(work);
        const index = work ? visibleWorks.indexOf(work) : -1;
        find("#work-position").textContent = preview ? "搜索预览" :
            index < 0 ? "" : `${index + 1} / ${visibleWorks.length}`;
        for (const mode of ["recommend", "saved"]) {
            action(mode).setAttribute("aria-current", String(!preview && mode === view.mode));
        }
        action("prev").disabled = !work || Boolean(preview) || index <= 0;
        action("next").disabled = !work || Boolean(preview) || index < 0 || index === visibleWorks.length - 1;
        // The entry into preview placed a history entry directly above its results.
        action("search").textContent = preview ? "‹ 返回结果" : "搜索作品 ↗";

        if (overlay()) {
            player?.pause();
            window.clearTimeout(loadTimer);
            renderSearch(previous);
        } else {
            if (view.screen === "comments" && !comments.open) openComments();
            if (permitted() && player.paused) play(player, attempt);
        }
    }

    function rememberWork() {
        if (!active) return;
        recall.set(active.id, {seconds: player?.currentTime ?? 0, photo, paused: manuallyPaused});
    }

    function stopWork() {
        const video = player;
        player = undefined;
        onMediaTimeout = undefined;
        attempt += 1;
        window.clearTimeout(loadTimer);
        if (video) {
            video.pause();
            video.removeAttribute("src");
            video.load();
        }
        media.replaceChildren();
    }

    function showWork(work) {
        rememberWork();
        stopWork();
        active = work;
        const restored = recall.get(work?.id);
        photo = restored?.photo ?? 0;
        manuallyPaused = restored?.paused ?? false;
        audioBlocked = false;
        source = 0;
        const gallery = Boolean(work?.images.length);
        action("play").hidden = !work || gallery;
        action("sound").hidden = !work || gallery;
        action("retry").hidden = true;
        timeline.hidden = !work || gallery;
        timeline.value = "0";
        find(".gallery-controls").hidden = !gallery;
        find("#work-type").hidden = !work;
        find("#work-type").textContent = gallery ? "图集" : "视频";
        find("#author-name").textContent = work ? author(work) : "";
        const caption = find("#caption");
        caption.classList.remove("expanded");
        caption.textContent = work ? title(work) : "";
        action("caption").hidden = !work || caption.scrollHeight <= caption.clientHeight;
        action("caption").setAttribute("aria-expanded", "false");
        action("caption").textContent = "展开全文";
        find(".work-actions").hidden = !work;
        updateReactions();
        if (!work) {
            showStatus(view.mode === "saved" ? "还没有收藏作品" : "没有找到作品");
            return;
        }
        if (gallery) {
            showPhoto();
        } else {
            loadVideo(restored?.seconds ?? 0);
        }
    }

    function showPhoto() {
        const image = new Image();
        const work = active;
        image.alt = `图集 · 第 ${photo + 1} 张`;
        showStatus("");
        image.addEventListener("error", () => {
            if (image.isConnected) showStatus("这张原图暂时无法加载");
        }, {once: true});
        // The first image has a bundled cover and can display offline.
        image.src = photo === 0 ? posters(work.poster) : work.images[photo];
        media.replaceChildren(image);
        find("#photo-position").textContent = `${photo + 1} / ${work.images.length}`;
        action("photo-prev").disabled = photo === 0;
        action("photo-next").disabled = photo === work.images.length - 1;
    }

    function loadVideo(position) {
        stopWork();
        const video = document.createElement("video");
        player = video;
        const token = attempt;
        video.playsInline = true;
        video.muted = !sound || audioBlocked;
        video.preload = "auto";
        video.loop = true;
        video.poster = posters(active.poster);
        timeline.value = "0";
        timeline.disabled = true;
        action("retry").hidden = true;
        action("play").setAttribute("aria-label", manuallyPaused ? "播放" : "暂停");
        updateSound();
        showStatus(manuallyPaused ? "已暂停" : "正在加载…");

        const failed = () => {
            if (!own(video, token) || !video.hasAttribute("src")) return;
            const position = video.currentTime || recall.get(active.id)?.seconds || 0;
            source += 1;
            if (source < active.sources.length) {
                loadVideo(position);
                return;
            }
            window.clearTimeout(loadTimer);
            manuallyPaused = true;
            video.pause();
            video.removeAttribute("src");
            video.load();
            timeline.disabled = true;
            action("play").setAttribute("aria-label", "播放");
            showStatus("视频暂时无法播放");
            action("retry").hidden = false;
        };
        onMediaTimeout = failed;
        video.addEventListener("error", failed);
        video.addEventListener("waiting", () => {
            if (!own(video, token) || !permitted()) return;
            showStatus("正在缓冲…");
            watchPlayback(video);
        });
        video.addEventListener("loadedmetadata", () => {
            if (!own(video, token) || !Number.isFinite(video.duration)) return;
            if (position > 0 && position < video.duration) video.currentTime = position;
            timeline.disabled = false;
        });
        video.addEventListener("playing", () => {
            if (!own(video, token)) return;
            if (!permitted()) {
                video.pause();
                return;
            }
            window.clearTimeout(loadTimer);
            showStatus("");
        });
        video.addEventListener("timeupdate", () => {
            if (own(video, token) && video.duration && document.activeElement !== timeline) {
                timeline.value = String(video.currentTime / video.duration * 1000);
            }
        });
        media.replaceChildren(video);
        if (!active.sources[source]) {
            showStatus("目录中没有可用的视频地址");
            return;
        }
        video.src = active.sources[source];
        if (permitted()) play(video, token);
    }

    function watchPlayback(video) {
        window.clearTimeout(loadTimer);
        if (video.readyState < 3 && onMediaTimeout && permitted()) {
            loadTimer = window.setTimeout(onMediaTimeout, 14000);
        }
    }

    function play(video, token) {
        if (!own(video, token) || !permitted() || !video.hasAttribute("src")) return;
        watchPlayback(video);
        video.play().then(() => {
            if (own(video, token) && !permitted()) video.pause();
        }).catch(error => {
            if (!own(video, token) || !permitted() || error.name !== "NotAllowedError") return;
            if (!video.muted) {
                audioBlocked = true;
                video.muted = true;
                updateSound();
                play(video, token);
                return;
            }
            manuallyPaused = true;
            window.clearTimeout(loadTimer);
            action("play").setAttribute("aria-label", "播放");
            showStatus("点按播放");
        });
    }

    function updateSound() {
        const enabled = sound && !audioBlocked;
        action("sound").setAttribute("aria-pressed", String(enabled));
        action("sound").textContent = enabled ? "关闭声音" : "开启声音";
    }

    function step(delta) {
        if (!active || view.preview || view.screen !== "feed") return;
        const list = setOfWorks();
        const current = list.indexOf(active);
        const next = nextIndex(current, delta, list.length);
        if (next !== current && list[next]) navigate({...view, id: list[next].id}, "replaceState");
    }

    function updateReactions() {
        const isLiked = Boolean(active && liked.has(active.id));
        const isSaved = Boolean(active && saved.has(active.id));
        action("like").setAttribute("aria-pressed", String(isLiked));
        action("save").setAttribute("aria-pressed", String(isSaved));
        find("#save-label").textContent = isSaved ? "已收藏" : "收藏";
        const count = (active?.likes ?? 0) + Number(isLiked);
        find("#like-count").textContent = count >= 10000 ? `${(count / 10000).toFixed(1)} 万` : String(count);
        action("like").setAttribute("aria-label", isLiked ? `取消喜欢，${count}` : `喜欢，${count}`);
    }

    function writeReaction(values) {
        if (!active) return;
        if (values.has(active.id)) values.delete(active.id);
        else values.add(active.id);
        persist();
        setView(view);
        updateReactions();
    }

    function renderSearch(previous) {
        const wasOpen = search.open;
        if (!wasOpen) search.showModal();
        const isResults = view.screen === "results";
        find(".search-start").hidden = isResults;
        find(".search-results").hidden = !isResults;
        if (!isResults) {
            renderHistory();
            if (previous.screen !== "search") {
                query.value = "";
                searchContent.scrollTop = 0;
                query.focus();
            }
            return;
        }
        query.value = view.query;
        const key = JSON.stringify([view.query, view.type]);
        if (key !== shownSearchKey) {
            shownSearchKey = key;
            searchMatches = filterWorks(works, authors, view.query, view.type);
            shown = 0;
            results.replaceChildren();
            searchOffset = 0;
            renderMore();
        }
        for (const button of search.querySelectorAll('[data-action="filter"]')) {
            button.setAttribute("aria-pressed", String(button.dataset.value === view.type));
        }
        if (!wasOpen || previous.type !== view.type || previous.query !== view.query) {
            searchContent.scrollTop = searchOffset;
        }
    }

    function searchFor(value) {
        const text = value.trim().slice(0, 80);
        if (!text) return;
        recent = withRecent(recent, text);
        persist();
        query.blur();
        const method = view.screen === "results" ? "replaceState" : "pushState";
        navigate({...view, screen: "results", query: text, type: "all"}, method);
    }

    function renderHistory() {
        const add = (target, list) => target.replaceChildren(...list.map(value => {
            const button = document.createElement("button");
            button.dataset.action = "query";
            button.dataset.value = value;
            button.textContent = value;
            return button;
        }));
        add(find("#search-history"), recent);
        action("clear-search").disabled = recent.length === 0;
        if (!recent.length) find("#search-history").textContent = "暂无搜索记录";
        add(find("#suggestions"), Object.values(authors).slice(0, 6).map(item => item.name));
    }

    function renderMore() {
        const count = searchMatches.length;
        find("#result-count").textContent = count ? `${count} 条作品` : "没有找到相关作品";
        const end = Math.min(shown + 30, count);
        const fragment = document.createDocumentFragment();
        for (const work of searchMatches.slice(shown, end)) {
            const button = document.createElement("button");
            button.className = "result";
            button.dataset.action = "result";
            button.dataset.value = work.id;
            const image = new Image();
            image.src = posters(work.poster);
            image.alt = "";
            image.loading = "lazy";
            const heading = document.createElement("strong");
            heading.textContent = title(work);
            const detail = document.createElement("small");
            detail.textContent = `${work.images.length ? "图集" : "视频"} · ${author(work)}`;
            button.append(image, heading, detail);
            fragment.append(button);
        }
        results.append(fragment);
        shown = end;
        action("more-results").hidden = shown >= count;
    }

    function addComment(name, content, prepend = false) {
        const entry = document.createElement("article");
        entry.className = "comment";
        const author = document.createElement("strong");
        author.textContent = name;
        const body = document.createElement("p");
        body.textContent = content;
        entry.append(author, body);
        const list = find("#comments-list");
        if (prepend) list.prepend(entry);
        else list.append(entry);
    }

    function openComments() {
        if (!active) return;
        const id = active.id;
        const list = find("#comments-list");
        const description = find("#comment-source");
        find("#comment-form").reset();
        list.replaceChildren();
        for (const note of notes[id] ?? []) addComment("我 · 本机留言", note);
        comments.showModal();
        list.scrollTop = 0;
        if (!commentIds.has(id)) {
            description.textContent = "此作品没有收录评论样本";
            return;
        }
        description.textContent = "正在载入评论样本…";
        commentRequest = new AbortController();
        const {signal} = commentRequest;
        fetch(asset(`unpacked/data/comments/video_id_${id}.json`), {signal})
            .then(response => {
                if (!response.ok) throw Error("Comments unavailable");
                return response.json();
            }).then(rows => {
                if (signal.aborted || !comments.open || active?.id !== id) return;
                const sameWork = rows.filter(row => String(row.aweme_id) === id);
                for (const row of sameWork) addComment(row.nickname || "用户", row.content);
                description.textContent = sameWork.length ? `${sameWork.length} 条收录样本 · 留言仅本机可见` : "此作品没有收录评论样本";
            }).catch(() => {
                if (!signal.aborted) description.textContent = "暂时无法载入评论样本";
            });
    }

    function flash(message) {
        const notice = find("#notice");
        notice.textContent = message;
        notice.hidden = false;
        window.clearTimeout(noticeTimer);
        noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 2400);
    }

    async function share() {
        if (!active) return;
        const url = new URL("./", import.meta.url);
        url.searchParams.set("work", active.id);
        try {
            if (navigator.share) {
                await navigator.share({title: title(active), url: url.href});
            } else {
                await navigator.clipboard.writeText(url.href);
                flash("已复制作品链接");
            }
        } catch (error) {
            if (error.name !== "AbortError") flash("暂时无法分享链接");
        }
    }

    document.addEventListener("click", event => {
        const button = event.target.closest("[data-action]");
        if (!button) return;
        const {action: name, value} = button.dataset;
        switch (name) {
            case "search":
                if (view.preview) history.back();
                else if (works.length) navigate({...view, id: active?.id, screen: "search"});
                break;
            case "back": history.back(); break;
            case "recommend":
            case "saved":
                if (view.mode !== name || view.preview) {
                    if (view.preview) history.back();
                    else navigate({mode: name, screen: "feed", id: null}, "replaceState");
                }
                break;
            case "prev": step(-1); break;
            case "next": step(1); break;
            case "play":
                if (!player) break;
                if (!player.hasAttribute("src")) {
                    if (!action("retry").hidden) action("retry").click();
                    break;
                }
                manuallyPaused = !manuallyPaused && !player.paused;
                action("play").setAttribute("aria-label", manuallyPaused ? "播放" : "暂停");
                if (manuallyPaused) {
                    player.pause();
                    window.clearTimeout(loadTimer);
                    showStatus("已暂停");
                } else {
                    play(player, attempt);
                }
                break;
            case "retry":
                if (!active) {
                    loadCatalog();
                    break;
                }
                source = 0;
                manuallyPaused = false;
                loadVideo(0);
                break;
            case "sound":
                if (!player) break;
                sound = !(sound && !audioBlocked);
                audioBlocked = false;
                player.muted = !sound;
                if (permitted()) play(player, attempt);
                updateSound();
                persist();
                break;
            case "photo-prev":
            case "photo-next":
                photo = nextIndex(photo, name === "photo-prev" ? -1 : 1, active.images.length);
                showPhoto();
                break;
            case "caption": {
                const expanded = find("#caption").classList.toggle("expanded");
                button.setAttribute("aria-expanded", String(expanded));
                button.textContent = expanded ? "收起全文" : "展开全文";
                break;
            }
            case "like": writeReaction(liked); break;
            case "save": writeReaction(saved); break;
            case "share": share(); break;
            case "comments":
                if (active) navigate({...view, id: active.id, screen: "comments"});
                break;
            case "clear-search":
                recent = [];
                persist();
                renderHistory();
                break;
            case "query": searchFor(value); break;
            case "filter":
                navigate({...view, type: value}, "replaceState");
                break;
            case "more-results": renderMore(); break;
            case "result":
                navigate({...view, preview: value, screen: "feed"});
                break;
        }
    });

    find(".search-form").addEventListener("submit", event => {
        event.preventDefault();
        searchFor(query.value);
    });
    find("#comment-form").addEventListener("submit", event => {
        event.preventDefault();
        const form = event.currentTarget;
        const message = new FormData(form).get("comment").trim();
        if (!active || !message) return;
        const previous = notes[active.id] ?? [];
        notes = {...notes, [active.id]: [message, ...previous].slice(0, 40)};
        persist();
        addComment("我 · 本机留言", message, true);
        find("#comments-list").scrollTop = 0;
        form.reset();
    });

    for (const dialog of [search, comments]) {
        dialog.addEventListener("cancel", event => {
            event.preventDefault();
            history.back();
        });
    }
    comments.addEventListener("click", event => {
        if (event.target !== comments) return;
        if (event.clientY < comments.getBoundingClientRect().top) history.back();
    });
    timeline.addEventListener("input", () => {
        if (player && Number.isFinite(player.duration)) player.currentTime = Number(timeline.value) / 1000 * player.duration;
    });

    const viewer = find(".viewer");
    viewer.addEventListener("touchstart", event => {
        if (event.touches.length !== 1 || event.target.closest("button:not(.media-touch), input, .expanded")) {
            gesture = undefined;
            return;
        }
        const touch = event.touches[0];
        gesture = {x: touch.clientX, y: touch.clientY};
    }, {passive: true});
    viewer.addEventListener("touchcancel", () => { gesture = undefined; });
    viewer.addEventListener("touchend", event => {
        if (!gesture || !event.changedTouches.length || view.screen !== "feed") return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - gesture.x;
        const dy = touch.clientY - gesture.y;
        gesture = undefined;
        if (Math.abs(dy) > 44 && Math.abs(dy) > Math.abs(dx)) {
            event.preventDefault();
            step(dy < 0 ? 1 : -1);
        } else if (active?.images.length && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
            event.preventDefault();
            photo = nextIndex(photo, dx < 0 ? 1 : -1, active.images.length);
            showPhoto();
        }
    }, {passive: false});
    viewer.addEventListener("wheel", event => {
        if (view.screen !== "feed" || event.target.closest(".expanded") || Math.abs(event.deltaY) < 10) return;
        if (performance.now() - wheelStep < 500) return;
        wheelStep = performance.now();
        step(Math.sign(event.deltaY));
    }, {passive: true});
    document.addEventListener("keydown", event => {
        if (event.altKey || event.metaKey || event.ctrlKey ||
            event.target.closest("input, button") || view.screen !== "feed") return;
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            step(event.key === "ArrowUp" ? -1 : 1);
        }
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            player?.pause();
            window.clearTimeout(loadTimer);
        } else if (permitted()) {
            play(player, attempt);
        }
    });
    window.addEventListener("pagehide", () => player?.pause());
    window.addEventListener("pageshow", () => {
        if (permitted() && player.paused) play(player, attempt);
    });
    window.addEventListener("popstate", event => {
        if (works.length && event.state?.tide) setView(event.state.tide);
    });

    async function loadCatalog() {
        if (catalogLoading) return;
        catalogLoading = true;
        action("retry").hidden = true;
        showStatus("正在载入作品…");
        try {
            const response = await fetch(asset("feed.json"));
            if (!response.ok) throw Error("Catalog unavailable");
            const payload = await response.json();
            works = payload.works;
            authors = payload.authors;
            byId = new Map(works.map(work => [work.id, work]));
            commentIds = new Set(payload.commentIds);
            const id = new URL(location.href).searchParams.get("work");
            const initial = {...view, id: byId.has(id) ? id : works[0]?.id};
            navigate(initial, "replaceState");
        } catch (error) {
            console.warn("作品目录载入失败", error);
            showStatus("目录暂时无法加载");
            action("retry").hidden = false;
        } finally {
            catalogLoading = false;
        }
    }

    loadCatalog();
}
