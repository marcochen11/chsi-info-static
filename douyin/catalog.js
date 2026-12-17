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

export function loadDirectory() {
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
