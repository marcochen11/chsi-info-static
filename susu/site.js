export const site = {
    path: "douyin",
    profile: "zhang-yaqian",
};

export function localKey(key) {
    return site.path === "douyin" ? key : `${key}:${site.path}`;
}

Object.assign(site, {"path": "susu", "profile": "susu"});
