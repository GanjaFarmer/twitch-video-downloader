// provider profiles: native-hls-v1, native-progressive-v1
// Contract: docs/reference/media-provider-profile-contract.md
// Media the page loads directly (a <video>/<source> src or a performance entry): an HLS playlist or a
// progressive MP4/WebM/M4V file. The page itself is the referer.
(function () {
  const root = typeof globalThis !== "undefined" ? globalThis : self;
  const R = root.SerpProviderRuntime;
  if (!R) return;

  const AD_HOSTS = /(?:^|\.)(?:doubleclick\.net|googlesyndication\.com|googlevideo\.com|imasdk\.googleapis\.com|adnxs\.com|springserve\.com|spotxchange\.com|innovid\.com|moatads\.com)$/i;
  const PREVIEW_PATH = /(?:\/thumbs?\/|sprite|\/ads?\/|\/vast\/|[-_.]preview\.(?:mp4|webm)$)/i;

  function mediaUrls(urls, pattern) {
    const found = [];
    for (const url of urls) {
      if (!pattern.test(url)) continue;
      const host = R.hostOf(url);
      if (!host || AD_HOSTS.test(host)) continue;
      let path = "";
      try { path = new URL(url).pathname; } catch { continue; }
      if (PREVIEW_PATH.test(path)) continue;
      if (!found.includes(url)) found.push(url);
    }
    return found;
  }

  R.register({
    id: "native-hls-v1",
    provider: "native-hls",
    version: 1,
    detect({ urls, pageUrl }) {
      return mediaUrls(urls, /\.m3u8(?:[?#]|$)/i).slice(0, 4).map((url) => ({
        mediaId: R.hashString(url.split("#")[0]),
        embedUrl: pageUrl,
        data: { url },
      }));
    },
    async resolve(ref) {
      return [{ url: ref.data.url, delivery: "hls", refererUrl: ref.pageUrl, requirements: { referer: true } }];
    },
  });

  R.register({
    id: "native-progressive-v1",
    provider: "native-progressive",
    version: 1,
    detect({ urls, pageUrl }) {
      return mediaUrls(urls, /\.(?:mp4|m4v|webm|mov)(?:[?#]|$)/i).slice(0, 6).map((url) => ({
        mediaId: R.hashString(url.split("#")[0]),
        embedUrl: pageUrl,
        data: { url },
      }));
    },
    async resolve(ref) {
      const url = ref.data.url;
      const height = Number((url.match(/(?:^|[^0-9])(2160|1440|1080|720|540|480|360|240)p?(?:[^0-9]|$)/i) || [])[1]) || null;
      return [{
        url,
        delivery: "progressive",
        height,
        mimeType: /\.webm(?:[?#]|$)/i.test(url) ? "video/webm" : "video/mp4",
        refererUrl: ref.pageUrl,
        requirements: { referer: true, range: true },
      }];
    },
  });
})();
