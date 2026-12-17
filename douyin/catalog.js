export function normalize(text) {
    return String(text ?? "").normalize("NFKC").toLocaleLowerCase("zh-CN").trim();
}

export function withRecent(recent, value) {
    const query = value.trim();
    return query
        ? [query, ...recent.filter(item => normalize(item) !== normalize(query))].slice(0, 8)
        : recent;
}

let searchData;
let authorData;
let recommendations;

export function isAlbum(work) {
    return Boolean(work?.images?.length || work?.image_infos?.length);
}

export function playableWork(work, authors) {
    return {
        ...work, type: "recommend-video",
        author: authors[String(work.author_user_id)] ?? {
            uid: String(work.author_user_id),
            nickname: "作者",
            avatar_168x168: {url_list: []},
            avatar_300x300: {url_list: []},
            cover_url: [],
        },
    };
}

async function fetchJSON(name) {
    const response = await fetch(new URL(`./unpacked/data/${name}.json`, import.meta.url));
    if (!response.ok) throw Error(name);
    return response.json();
}

export function loadAuthors() {
    authorData ??= fetchJSON("users").catch(error => {
        authorData = undefined;
        throw error;
    });
    return authorData;
}

export function loadRecommendations() {
    const absolute = path => new URL(path, import.meta.url).href;
    recommendations ??= fetchJSON("iphone-recommended").then(works => works.map(work => {
        const video = work.video;
        video.poster = absolute(video.poster);
        video.cover.url_list = video.cover.url_list.map(absolute);
        video.play_addr.url_list = video.play_addr.url_list.map(absolute);
        return work;
    })).catch(error => {
        recommendations = undefined;
        throw error;
    });
    return recommendations;
}

export async function recommendationPage(start, pageSize) {
    const works = await loadRecommendations();
    return {total: works.length, list: works.slice(start, start + pageSize)};
}

export function loadDirectory() {
    if (!searchData) {
        searchData = Promise.all([fetchJSON("videos"), loadAuthors(), loadRecommendations()]).then(([works, users, archived]) => {
            const archiveIds = new Set(archived.map(work => String(work.aweme_id)));
            const authors = Object.fromEntries(
                [...archived.map(work => work.author), ...users].map(user => [String(user.uid), user])
            );
            return {works: [...works.filter(work => !archiveIds.has(String(work.aweme_id))), ...archived], authors};
        }).catch(error => {
            searchData = undefined;
            throw error;
        });
    }
    return searchData;
}
