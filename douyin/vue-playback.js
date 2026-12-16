let active;
let parked;

export function suspendHomeVideo() {
    if (active?.video.closest("#home-index")) {
        parked = active;
        parked.pause();
    }
}

export function resumeHomeVideo() {
    const previous = parked;
    parked = undefined;
    if (previous?.video.isConnected) previous.play();
}

export function pauseDetailVideo() {
    if (active?.video.closest("#video-detail")) active.pause();
}

export function connectVideo(video, getSources, sound, onError) {
    let sources = [];
    let index = 0;
    let epoch = 0;
    let timer;
    let failed = false;
    const clearDeadline = () => clearTimeout(timer);
    const player = {video, play, pause, clearDeadline};

    function pause() {
        epoch += 1;
        clearDeadline();
        video.pause();
        if (active === player) active = undefined;
    }

    function play() {
        const choices = getSources().filter(Boolean);
        if (failed || choices.join("\n") !== sources.join("\n")) {
            sources = choices;
            index = 0;
            failed = false;
            onError(false);
            video.removeAttribute("src");
        }
        if (active !== player) active?.pause();
        active = player;
        video.muted = sound.muted();
        if (!video.hasAttribute("src")) {
            if (!sources[index]) {
                markFailure();
                return;
            }
            video.src = sources[index];
        }
        requestPlay();
    }

    function requestPlay() {
        const token = ++epoch;
        watch();
        video.play().catch(error => {
            if (active !== player || token !== epoch) return;
            if (error.name === "NotAllowedError" && !video.muted) {
                video.muted = true;
                sound.fallback();
                requestPlay();
            } else if (error.name !== "AbortError") {
                advance();
            }
        });
    }

    function watch() {
        clearDeadline();
        if (active === player && video.readyState < 3 && !globalThis.document?.hidden) {
            timer = setTimeout(advance, 15000);
        }
    }

    function advance() {
        if (active !== player) return;
        index += 1;
        if (!sources[index]) {
            markFailure();
            return;
        }
        video.src = sources[index];
        requestPlay();
    }

    function markFailure() {
        failed = true;
        pause();
        onError(true);
    }

    function cleanup() {
        if (parked === player) parked = undefined;
        pause();
        video.removeEventListener("playing", clearDeadline);
        video.removeEventListener("waiting", watch);
        video.removeEventListener("error", advance);
        video.removeAttribute("src");
        video.load();
    }

    video.addEventListener("playing", clearDeadline);
    video.addEventListener("waiting", watch);
    video.addEventListener("error", advance);
    return {...player, cleanup};
}

if (typeof document !== "undefined") {
    function pauseForBackground() {
        active?.clearDeadline();
        active?.video.pause();
    }
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) pauseForBackground();
        else if (active?.video.paused) active.play();
    });
    window.addEventListener("pagehide", pauseForBackground);
}
