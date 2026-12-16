export function normalize(text) {
    return String(text ?? "").normalize("NFKC").toLocaleLowerCase("zh-CN").trim();
}

export function withRecent(recent, value) {
    const query = value.trim();
    return query
        ? [query, ...recent.filter(item => normalize(item) !== normalize(query))].slice(0, 8)
        : recent;
}
