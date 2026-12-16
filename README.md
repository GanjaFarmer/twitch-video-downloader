# Twitch Video & VOD Downloader

A Chromium Manifest V3 extension (`v1.0.6`) that saves Twitch videos locally as MP4 files directly in your browser.

## Install

- **Chrome, Edge, Brave, Opera, Vivaldi:** [Chrome Web Store](https://chromewebstore.google.com/detail/hooakjfdiibmlfgimgaciojnhilkiffi)
- **Firefox:** [Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/twitch-video-downloader-serp/)
- **Manual install:** `twitch-video-downloader-v1.0.6.zip` from [GitHub Releases](https://github.com/GanjaFarmer/twitch-video-downloader/releases) — see *Loading Unpacked Locally*.

## How Twitch Media Is Captured

Twitch VODs, clips, and broadcasts stream over HLS playlists and MP4 clip endpoints. The extension reads the active Twitch video page, detects available renditions, and downloads the selected stream directly into your browser downloads folder.

### What It Does

- **VODs & Clips:** save Twitch clips, highlights, and past broadcasts you have access to.
- **Resolution picker:** choose between available source and transcoded stream qualities before downloading.
- **Local assembly:** HLS segments are fetched and remuxed locally in your browser into a standard MP4 file.
- **Toolbar popup & queue:** monitor active progress without leaving the Twitch tab.

## Repository Layout

```text
.
├── extension/                     # Unpacked MV3 extension (load this folder directly)
│   ├── manifest.json              # v1.0.6
│   ├── background-enhanced.js     # Service worker and download handling
│   ├── popup.html                 # Toolbar popup and account activation
│   └── icons/
├── scripts/package-extension.mjs  # Manifest validator and ZIP release packager
├── CHANGELOG.md
└── LICENSE
```

## Loading Unpacked Locally

1. Download `twitch-video-downloader-v1.0.6.zip` from [GitHub Releases](https://github.com/GanjaFarmer/twitch-video-downloader/releases), or build it from this checkout:
   ```bash
   node scripts/package-extension.mjs
   ```
2. Extract the archive to a local folder (or point your browser directly at `extension/`).
3. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the folder.
4. Open Twitch, sign in if required, and use the toolbar popup to download videos you have access to.

## Permissions

- **Host permissions:** `https://api.github.com/*`, `https://auth.serp.co/*`, `https://www.twitch.tv/*`, `https://twitch.tv/*`, `https://m.twitch.tv/*`, `https://clips.twitch.tv/*`, `https://player.twitch.tv/*`, `https://gql.twitch.tv/*` (and 5 more)
- `downloads`
- `activeTab`
- `storage`
- `notifications`
- `contextMenus`
- `tabs`
- `scripting`
- `offscreen`
- `cookies`
- `declarativeNetRequest`

## Links

- Product page: https://apps.serp.co/twitch-video-downloader
- Support: https://serp.store/support
- Privacy policy: https://apps.serp.co/privacy
