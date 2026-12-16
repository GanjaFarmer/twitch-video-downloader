// site-adapter.js
// Generated media-provider site adapter for Twitch.
// Profiles: native-hls-v1. Contract: docs/reference/media-provider-profile-contract.md
(function () {
  const Runtime = globalThis.SerpProviderRuntime;
  if (!Runtime) return;
  const SiteAdapter = Runtime.createSiteAdapter({ profiles: ["native-hls-v1"] });
  try {
    globalThis.SerpSiteAdapter = SiteAdapter;
  } catch {}
})();

// SERP streaming-platform BEGIN (from factory/templates/streaming-platform/site-adapter-streaming-hooks.js via factory/tools/sync-streaming-platform-hooks.mjs; edit the source, not this copy)
(function (STREAMING_APP_ID) {
  // Streaming-platform hooks for the public streaming apps (twitch-video, kick-clip, rumble).
  // Source of truth: factory/templates/streaming-platform/site-adapter-streaming-hooks.js. The sync tool
  // (factory/tools/sync-streaming-platform-hooks.mjs) appends this block to factory/adapters/<app>/site-adapter.js
  // and calls it with the app id. Loaded in the content scripts and the background (module import).
  //
  // Each app gets one app-local provider profile (pattern: factory/templates/ott-platform/):
  //   twitch-video  twitch-web-v1  twitch.tv VODs (/videos/<id>) and clips (clips.twitch.tv/<slug>,
  //                                /<channel>/clip/<slug>). The background asks Twitch's public GraphQL API
  //                                for a playback token: VODs resolve to the usher HLS master, clips to
  //                                signed MP4 renditions. With the user's own twitch.tv sign-in (cookie read in
  //                                the background only, never stored or logged) subscriber-only VODs resolve too.
  //   kick-clip     kick-web-v1    kick.com VODs (/<channel>/videos/<uuid>) and clips (/<channel>/clips/clip_<id>).
  //                                The page's own data names the VOD master (stream.kick.com/.../master.m3u8)
  //                                and the clip playlist (clips.kick.com/clips/.../<clip id>/playlist.m3u8).
  //   rumble        rumble-web-v1  rumble.com videos (/v<id>-<slug>.html, /embed/<id>/). The embed id comes
  //                                from the page's VideoObject; the background reads the player's embedJS
  //                                JSON (MP4 renditions, HLS when there is no MP4).
  // Live streams are not downloaded (live playlists are refused by the runtime). Real DRM (Widevine,
  // FairPlay, PlayReady key formats) is refused by the runtime's playlist inspection.
  const root = typeof globalThis !== "undefined" ? globalThis : self;
  const R = root.SerpProviderRuntime;
  if (!R) return;

  function str(value) {
    return typeof value === "string" ? value : value == null ? "" : String(value);
  }

  function pageTitle(doc, suffix) {
    if (!doc || typeof doc.querySelector !== "function") return "";
    try {
      const meta = doc.querySelector('meta[property="og:title"], meta[name="twitter:title"]');
      const value = str((meta && meta.getAttribute("content")) || doc.title || "").trim();
      return suffix ? value.replace(suffix, "").trim() : value;
    } catch {
      return "";
    }
  }

  function requested(helpers) {
    try {
      return (helpers && typeof helpers.requestedUrls === "function" ? helpers.requestedUrls() : R.requestedUrls()) || [];
    } catch {
      return [];
    }
  }

  function pageHtml(doc) {
    try {
      return str(doc && doc.documentElement && doc.documentElement.innerHTML);
    } catch {
      return "";
    }
  }

  // URLs inside JSON/RSC payloads are escaped ("https:\/\/..." and "\u0026").
  function unescapeUrl(value) {
    return str(value).replace(/\\+\//g, "/").replace(/\\u0026/gi, "&").replace(/&amp;/g, "&").replace(/\\+$/, "");
  }

  // ---- Twitch -----------------------------------------------------------------------------------
  // Public web client id of twitch.tv (the same one the site sends with every GraphQL request).
  const TWITCH_CLIENT_ID = "kimne78kx3ncx6brgo4mv6wki5h1ko";
  const TWITCH_GQL = "https://gql.twitch.tv/gql";
  const TWITCH_VOD = /^https?:\/\/(?:(?:www|m|go)\.)?twitch\.tv\/(?:videos\/|[^/?#]+\/v(?:ideo)?\/)(\d{5,})(?:[/?#]|$)/i;
  const TWITCH_PLAYER = /^https?:\/\/player\.twitch\.tv\/\?(?:[^#]*&)?video=v?(\d{5,})/i;
  const TWITCH_CLIP_EMBED = /^https?:\/\/clips\.twitch\.tv\/embed\?(?:[^#]*&)?clip=([A-Za-z0-9_-]{4,})/i;
  const TWITCH_CLIP = /^https?:\/\/(?:clips\.twitch\.tv\/(?!embed\b)|(?:(?:www|m)\.)?twitch\.tv\/(?:[^/?#]+\/)?clip\/)([A-Za-z0-9_-]{4,})(?:[/?#]|$)/i;
  const TWITCH_TOKEN_PARAMS = 'params:{platform:"web",playerBackend:"mediaplayer",playerType:"site"}';

  function twitchRef(url) {
    const value = str(url);
    let match = value.match(TWITCH_VOD) || value.match(TWITCH_PLAYER);
    if (match) return { kind: "vod", id: match[1] };
    match = value.match(TWITCH_CLIP_EMBED) || value.match(TWITCH_CLIP);
    if (match) return { kind: "clip", id: match[1] };
    return null;
  }

  function detectTwitch({ pageUrl, document: doc }) {
    const found = twitchRef(pageUrl);
    if (!found) return [];
    const title = pageTitle(doc, /\s+-\s+(?:[^-]*\bon\s+)?Twitch\s*$/i);
    return [{ mediaId: `${found.kind}-${found.id}`, embedUrl: pageUrl, pageUrl, title, data: { kind: found.kind, id: found.id } }];
  }

  // The user's own twitch.tv sign-in, for subscriber-only VODs. Background only (chrome.cookies); the
  // value is used for this one request and never stored, returned or logged.
  async function twitchAuthHeaders() {
    const cookies = root.chrome && root.chrome.cookies;
    if (!cookies || typeof cookies.get !== "function") return null;
    try {
      const cookie = await cookies.get({ url: "https://www.twitch.tv/", name: "auth-token" });
      const value = str(cookie && cookie.value);
      return /^[A-Za-z0-9]{20,64}$/.test(value) ? { Authorization: `OAuth ${value}` } : null;
    } catch {
      return null;
    }
  }

  async function twitchGql(query, helpers) {
    const send = (extra) => helpers.fetchJson(TWITCH_GQL, {
      method: "POST",
      body: { query },
      headers: { "Client-ID": TWITCH_CLIENT_ID, ...(extra || {}) },
    });
    const auth = await twitchAuthHeaders();
    if (auth) {
      try {
        const signedIn = await send(auth);
        if (signedIn && signedIn.data && !(Array.isArray(signedIn.errors) && signedIn.errors.length)) return signedIn;
      } catch {}
    }
    return send(null);
  }

  function gqlString(value) {
    return JSON.stringify(str(value));
  }

  async function resolveTwitchVod(ref, helpers) {
    const id = str(ref.data && ref.data.id);
    if (!/^\d{5,}$/.test(id)) throw helpers.providerError(helpers.REASONS.notFound, "Twitch video id is missing");
    const json = await twitchGql(`{videoPlaybackAccessToken(id:${gqlString(id)},${TWITCH_TOKEN_PARAMS}){value signature}}`, helpers);
    const token = json && json.data && json.data.videoPlaybackAccessToken;
    if (!token || !token.value || !token.signature) throw helpers.providerError(helpers.REASONS.notFound, "Twitch did not return a playback token for this video");
    const query = new URLSearchParams({
      allow_source: "true",
      allow_audio_only: "true",
      playlist_include_framerate: "true",
      player_backend: "mediaplayer",
      supported_codecs: "h264",
      p: String(Math.floor(Math.random() * 9000000) + 1000000),
      sig: token.signature,
      token: token.value,
    });
    return [{
      url: `https://usher.ttvnw.net/vod/${id}.m3u8?${query.toString()}`,
      delivery: "hls",
      title: ref.title,
      mediaId: ref.mediaId,
      refererUrl: "https://www.twitch.tv/",
      signed: true,
    }];
  }

  async function resolveTwitchClip(ref, helpers) {
    const slug = str(ref.data && ref.data.id);
    if (!/^[A-Za-z0-9_-]{4,}$/.test(slug)) throw helpers.providerError(helpers.REASONS.notFound, "Twitch clip slug is missing");
    const json = await twitchGql(`{clip(slug:${gqlString(slug)}){title durationSeconds videoQualities{quality frameRate sourceURL} playbackAccessToken(${TWITCH_TOKEN_PARAMS}){value signature}}}`, helpers);
    const clip = json && json.data && json.data.clip;
    if (!clip) throw helpers.providerError(helpers.REASONS.notFound, "Twitch clip not found");
    const token = clip.playbackAccessToken || {};
    if (!token.value || !token.signature) throw helpers.providerError(helpers.REASONS.login, "Twitch did not return a playback token for this clip");
    const assets = [];
    for (const quality of Array.isArray(clip.videoQualities) ? clip.videoQualities : []) {
      const source = str(quality && quality.sourceURL);
      if (!/^https:\/\//i.test(source)) continue;
      const height = Number.parseInt(quality.quality, 10) || null;
      const join = source.includes("?") ? "&" : "?";
      assets.push({
        url: `${source}${join}${new URLSearchParams({ sig: token.signature, token: token.value }).toString()}`,
        delivery: "progressive",
        height,
        quality: height ? `${height}p` : "auto",
        title: str(clip.title) || ref.title,
        durationSec: Number(clip.durationSeconds) || null,
        mediaId: ref.mediaId,
        signed: true,
      });
    }
    if (!assets.length) throw helpers.providerError(helpers.REASONS.noMedia, "Twitch returned no clip renditions");
    return assets;
  }

  async function resolveTwitch(ref, helpers) {
    return ref.data && ref.data.kind === "clip" ? resolveTwitchClip(ref, helpers) : resolveTwitchVod(ref, helpers);
  }

  // ---- Kick -------------------------------------------------------------------------------------
  const KICK_VOD_PAGE = /^https?:\/\/(?:www\.)?kick\.com\/(?:[^/?#]+\/)?videos?\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i;
  const KICK_CLIP_PAGE = /^https?:\/\/(?:www\.)?kick\.com\/(?:[^?#]*\/clips\/|[^?#]*[?&]clip=)(clip_[A-Za-z0-9]{10,})(?:[/?#&]|$)/i;
  const KICK_VOD_MASTER = /https?:\\*\/\\*\/stream\.kick\.com\\*\/[^"'\s<>]*?master\.m3u8/gi;
  const KICK_NEAR = 1500;

  function kickClipPlaylist(text, clipId) {
    const re = new RegExp(`https?:\\\\*\\/\\\\*\\/clips\\.kick\\.com\\\\*\\/[^"'\\s<>]*?${clipId}\\\\*\\/[^"'\\s<>]*?\\.(?:m3u8|mp4)`, "i");
    const match = str(text).match(re);
    return match ? unescapeUrl(match[0]) : "";
  }

  // The VOD master that the page data lists next to this VOD's id. After an in-app navigation the
  // document still carries the first page's data, so a master without the id nearby does not count.
  function kickVodMaster(text, uuid) {
    const source = str(text);
    KICK_VOD_MASTER.lastIndex = 0;
    let match;
    while ((match = KICK_VOD_MASTER.exec(source)) !== null) {
      const near = source.slice(Math.max(0, match.index - KICK_NEAR), match.index + match[0].length + KICK_NEAR);
      if (near.includes(uuid)) return unescapeUrl(match[0]);
    }
    return "";
  }

  function detectKick({ urls, pageUrl, document: doc, helpers }) {
    const title = pageTitle(doc, /\s*-\s*[^-]*\b(?:VOD|Clip)\s+on\s+KICK\s*$/i);
    const clip = str(pageUrl).match(KICK_CLIP_PAGE);
    if (clip) {
      const clipId = clip[1];
      const fromRequests = requested(helpers).reverse().map((url) => kickClipPlaylist(url, clipId)).find(Boolean);
      const url = fromRequests || kickClipPlaylist((urls || []).join(" "), clipId) || kickClipPlaylist(pageHtml(doc), clipId);
      return [{ mediaId: clipId, embedUrl: pageUrl, pageUrl, title, data: { kind: "clip", id: clipId, url } }];
    }
    const vod = str(pageUrl).match(KICK_VOD_PAGE);
    if (vod) {
      const uuid = vod[1].toLowerCase();
      const url = kickVodMaster(pageHtml(doc), uuid);
      return [{ mediaId: uuid, embedUrl: pageUrl, pageUrl, title, data: { kind: "vod", id: uuid, url } }];
    }
    return [];
  }

  async function resolveKick(ref, helpers) {
    const data = ref.data || {};
    let url = str(data.url);
    if (!url && data.kind === "clip") {
      const json = await helpers.fetchJson(`https://kick.com/api/v2/clips/${encodeURIComponent(data.id)}`, { credentials: "include", referer: ref.pageUrl });
      const clip = (json && (json.clip || json)) || {};
      url = str(clip.clip_url || clip.video_url);
    }
    if (!url && data.kind === "vod") {
      // In-app navigation: the document has no data for this VOD yet, so read the VOD page itself.
      const html = await helpers.fetchText(ref.pageUrl, { credentials: "include" });
      url = kickVodMaster(html, str(data.id));
    }
    if (!url) throw helpers.providerError(helpers.REASONS.noMedia, "Kick did not list a recording for this page");
    const delivery = /\.m3u8(?:[?#]|$)/i.test(url) ? "hls" : "progressive";
    return [{ url, delivery, title: ref.title, mediaId: ref.mediaId, refererUrl: "https://kick.com/" }];
  }

  // ---- Rumble -----------------------------------------------------------------------------------
  const RUMBLE_PAGE = /^https?:\/\/(?:www\.)?rumble\.com\/(v[a-z0-9]{3,})-[^/?#]*\.html/i;
  const RUMBLE_EMBED = /^https?:\/\/(?:www\.)?rumble\.com\/embed\/(?:[a-z0-9]+\.)?(v[a-z0-9]{3,})\/?/i;
  const RUMBLE_EMBED_ANY = /https?:\\*\/\\*\/(?:www\.)?rumble\.com\\*\/embed\\*\/(?:[a-z0-9]+\.)?(v[a-z0-9]{3,})/i;
  const RUMBLE_MEDIA = /^https?:\/\/[^/?#]*\.(?:rumble\.cloud|rmbl\.ws)\/[^?#]+\.(?:mp4|m3u8)(?:[?#]|$)/i;

  // The page's VideoObject names this video's embed id (related videos are not VideoObjects).
  function rumbleEmbedId(doc, pageUrl) {
    if (!doc || typeof doc.querySelectorAll !== "function") return "";
    const page = str(pageUrl).split(/[?#]/)[0];
    try {
      for (const script of Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))) {
        let json = null;
        try { json = JSON.parse(script.textContent); } catch { continue; }
        for (const item of Array.isArray(json) ? json : [json]) {
          if (!item || !/VideoObject/i.test(str(item["@type"]))) continue;
          if (item.url && page && str(item.url).split(/[?#]/)[0] !== page) continue;
          const match = str(item.embedUrl).match(RUMBLE_EMBED);
          if (match) return match[1];
        }
      }
    } catch {}
    return "";
  }

  function detectRumble({ pageUrl, document: doc, helpers }) {
    const embed = str(pageUrl).match(RUMBLE_EMBED);
    const page = str(pageUrl).match(RUMBLE_PAGE);
    if (!embed && !page) return [];
    let embedId = embed ? embed[1] : rumbleEmbedId(doc, pageUrl);
    if (!embedId) {
      const any = pageHtml(doc).match(RUMBLE_EMBED_ANY);
      if (any) embedId = any[1];
    }
    const media = requested(helpers).filter((url) => RUMBLE_MEDIA.test(url)).reverse();
    const fallback = Array.from(new Set(media.map((url) => url.split("#")[0]))).slice(0, 2);
    if (!embedId && !fallback.length) return [];
    const title = pageTitle(doc, /\s*-\s*Rumble\s*$/i);
    return [{ mediaId: embedId || (page && page[1]) || R.hashString(fallback[0]), embedUrl: embedId ? `https://rumble.com/embed/${embedId}/` : pageUrl, pageUrl, title, data: { embedId, requested: fallback } }];
  }

  function rumbleAssets(json, ref) {
    const assets = [];
    const title = str(json && json.title).trim() || ref.title;
    const durationSec = Number(json && json.duration) || null;
    const ua = (json && json.ua) || {};
    const add = (kind, entries) => {
      for (const [label, entry] of Object.entries(entries || {})) {
        const url = str(entry && entry.url);
        if (!/^https?:\/\//i.test(url)) continue;
        const meta = (entry && entry.meta) || {};
        const height = Number(meta.h) || Number.parseInt(label, 10) || null;
        if (kind === "hls") assets.push({ url, delivery: "hls", title, durationSec, mediaId: ref.mediaId, refererUrl: "https://rumble.com/" });
        else assets.push({ url, delivery: "progressive", height, width: Number(meta.w) || null, quality: height ? `${height}p` : label, bitrate: Number(meta.bitrate) || null, title, durationSec, mediaId: ref.mediaId });
      }
    };
    add("mp4", ua.mp4);
    if (!assets.length) add("hls", ua.hls);
    if (!assets.length && json && json.u && json.u.hls && json.u.hls.url) add("hls", { auto: json.u.hls });
    if (!assets.length) add("webm", ua.webm);
    return assets;
  }

  async function resolveRumble(ref, helpers) {
    const data = ref.data || {};
    let failure = null;
    if (data.embedId) {
      try {
        const json = await helpers.fetchJson(`https://rumble.com/embedJS/u3/?request=video&ver=2&v=${encodeURIComponent(data.embedId)}`, { credentials: "include", referer: ref.pageUrl || "https://rumble.com/" });
        if (!json || typeof json !== "object") throw helpers.providerError(helpers.REASONS.notFound, "Rumble video not found");
        const assets = rumbleAssets(json, ref);
        if (assets.length) return assets;
        failure = helpers.providerError(json.live ? helpers.REASONS.live : helpers.REASONS.noMedia, json.live ? "Rumble live stream" : "Rumble returned no renditions");
      } catch (error) {
        failure = error;
      }
    }
    // The player's own requests (rumble.cloud MP4/HLS), when the embed API is not reachable.
    const fallback = (Array.isArray(data.requested) ? data.requested : []).filter((url) => RUMBLE_MEDIA.test(url));
    if (fallback.length) return fallback.map((url) => ({ url, delivery: /\.m3u8(?:[?#]|$)/i.test(url) ? "hls" : "progressive", title: ref.title, mediaId: ref.mediaId, refererUrl: "https://rumble.com/" }));
    throw failure || helpers.providerError(helpers.REASONS.noMedia, "Rumble did not expose a video");
  }

  const PROFILES = {
    "twitch-video": { id: "twitch-web-v1", provider: "twitch", version: 1, detect: detectTwitch, resolve: resolveTwitch },
    "kick-clip": { id: "kick-web-v1", provider: "kick", version: 1, detect: detectKick, resolve: resolveKick },
    rumble: { id: "rumble-web-v1", provider: "rumble", version: 1, detect: detectRumble, resolve: resolveRumble },
  };

  const profile = PROFILES[STREAMING_APP_ID];
  if (!profile) return;
  if (!R.get(profile.id)) R.register(profile);
  try {
    root.SerpSiteAdapter = R.createSiteAdapter({ profiles: [profile.id] });
    root.SerpStreamingPlatformHooks = { appId: STREAMING_APP_ID, profile: profile.id, twitchRef, kickVodMaster, kickClipPlaylist, rumbleEmbedId, rumbleAssets };
  } catch {}
})("twitch-video");
// SERP streaming-platform END
