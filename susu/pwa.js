const scriptURL = document.currentScript.src;

if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register(new URL("./sw.js", scriptURL)).catch(error => {
        console.warn("离线缓存注册失败", error);
    });
}
