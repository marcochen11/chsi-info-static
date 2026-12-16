export function normalize(text) {
    return String(text ?? "").normalize("NFKC").toLocaleLowerCase("zh-CN").trim();
}

export function filterWorks(works, authors, query, type = "all") {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    return works.filter(work => {
        if (type !== "all" && (work.images.length ? "album" : "video") !== type) return false;
        const author = authors[work.authorID];
        const haystack = normalize([work.caption, author?.name, author?.handle, work.authorID].join(" "));
        return words.every(word => haystack.includes(word));
    });
}

export function withRecent(recent, value) {
    const query = value.trim();
    return query
        ? [query, ...recent.filter(item => normalize(item) !== normalize(query))].slice(0, 8)
        : recent;
}

export function nextIndex(current, delta, count) {
    return Math.min(Math.max(current + delta, 0), count - 1);
}
