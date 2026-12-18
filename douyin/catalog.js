import {site} from "./site.js";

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
let profileArchive;

export function isAlbum(work) {
    return Boolean(work?.images?.length || work?.image_infos?.length);
}

export function playableWork(work, authors) {
    return {
        ...work, type: "recommend-video",
        author: work.author ?? authors[String(work.author_user_id)] ?? {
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

const local = path => new URL(path, import.meta.url).href;

function withLocalVideo(work) {
    const video = work.video;
    return {
        ...work,
        video: {...video, poster: local(video.poster), cover: {url_list: video.cover.url_list.map(local)},
            play_addr: {url_list: video.play_addr.url_list.map(local)}},
    };
}

export function loadRecommendations() {
    recommendations ??= fetchJSON("iphone-recommended").then(works => works.map(withLocalVideo)).catch(error => {
        recommendations = undefined;
        throw error;
    });
    return recommendations;
}

export async function recommendationPage(start, pageSize) {
    const works = await loadRecommendations();
    return {total: works.length, list: works.slice(start, start + pageSize)};
}

export function ageInYears(birthDate, now = new Date()) {
    const [year, month, day] = birthDate.split("-").map(Number);
    const thisMonth = now.getMonth() + 1;
    const beforeBirthday = thisMonth < month || (thisMonth === month && now.getDate() < day);
    return now.getFullYear() - year - Number(beforeBirthday);
}

export function loadProfileArchive() {
    profileArchive ??= fetchJSON(site.profile).then(({profile, works}) => {
        const avatar = local(profile.avatar);
        const cover = local(profile.cover);
        const age = profile.birthDate ? ageInYears(profile.birthDate) : profile.age ?? null;
        const author = {
            uid: profile.uid, unique_id: profile.handle, short_id: "", nickname: profile.name,
            avatar_168x168: {url_list: [avatar]}, avatar_300x300: {url_list: [avatar]},
            cover_url: [{url_list: [cover]}], ip_location: profile.ipRegion, user_age: age ?? -1,
            aweme_count: works.length, following_count: Number(profile.following),
            mplatform_followers_count: profile.followers, total_favorited: profile.likes,
        };
        return {
            profile: {...profile, avatar, cover, age},
            works: works.map(work => ({
                ...withLocalVideo(work), type: "recommend-video",
                author: work.archiveCollaboration ? {
                    uid: work.author_user_id, unique_id: "", short_id: "", nickname: work.archivePublisher,
                    avatar_168x168: {url_list: []}, avatar_300x300: {url_list: []},
                    cover_url: [{url_list: []}], user_age: -1,
                } : author,
            })),
        };
    }).catch(error => {
        profileArchive = undefined;
        throw error;
    });
    return profileArchive;
}

export function loadDirectory() {
    if (!searchData) {
        searchData = Promise.all([fetchJSON("videos"), loadAuthors(), loadRecommendations(), loadProfileArchive()])
            .then(([works, users, recommended, profile]) => {
                const archived = new Map([...profile.works, ...recommended].map(work => [String(work.aweme_id), work]));
                const items = [...archived.values()];
                const authors = Object.fromEntries(
                    [...users, ...items.map(work => work.author)].map(user => [String(user.uid), user])
                );
                return {works: [...works.filter(work => !archived.has(String(work.aweme_id))), ...items], authors};
            }).catch(error => {
                searchData = undefined;
                throw error;
            });
    }
    return searchData;
}
