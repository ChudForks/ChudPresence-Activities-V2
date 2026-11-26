# TikTok

Activity API v2 package for [TikTok](https://www.tiktok.com/), requiring ChudPresence 2.0.5 or newer.

## Supported activity

| Route | Kind | Details | State | Progress |
| --- | --- | --- | --- | --- |
| `/`, `/following`, `/friends` (active video or photo post) | `video` | Video/photo caption (or `Watching TikTok` / `Viewing photo post`) | `Display Name (@handle)` or `@handle` | Native playback progress |
| `/`, `/following`, `/friends` (empty or loading feed) | `generic` (`foreground`) | `Browsing For You`, `Browsing Following`, `Browsing Friends` | Omitted | Elapsed session time |
| `/@<handle>/video/<id>`, `/@<handle>/photo/<id>` | `video` | Caption (or fallback) | `Display Name (@handle)` or `@handle` | Native video or slideshow audio progress |
| `/@<handle>/live` | `stream` | `<Streamer> is LIVE` | `@handle` (or `TikTok LIVE`) | Live elapsed time |
| `/@<handle>` | `generic` (`foreground`) | `Viewing profile` | `Display Name (@handle)` or `@handle` | Elapsed session time per profile |
| `/explore` | `generic` (`foreground`) | `Browsing Explore` | Selected category chip (except `All`) or omitted | Elapsed session time |
| `/live`, `/live/...` | `generic` (`foreground`) | `Browsing TikTok LIVE` | Subroute category / `Following` or omitted | Elapsed session time |
| `/shortdrama`, `/shortdrama/...` | `generic` / `video` | `Browsing Short dramas` or active drama title | Omitted or `Short dramas` | Elapsed time or native video progress |
| `/search`, `/search/<tab>` | `generic` (`foreground`) | `Searching for: <query>` or `Searching TikTok` | Tab (`Users`, `Videos`, `LIVE`, `Photos`) or omitted | Elapsed session time |
| `/tag/<slug>` | `generic` (`foreground`) | `Browsing hashtag` | `#tag` | Elapsed session time |
| `/music/<slug>` | `generic` (`foreground`) | Sound title (or `Browsing sound`) | Sound creator or `TikTok Sound` | Elapsed session time |
| `/messages` | `generic` (`foreground`) | `Messages` | Omitted | Elapsed session time |
| `/tiktokstudio/...`, `/upload` | `generic` (`foreground`) | `Uploading a video` or `TikTok Studio` | Omitted | Elapsed session time |
| `/discover` and other non-excluded routes | `generic` (`foreground`) | `Browsing Discover` or `On TikTok` | Omitted | Elapsed session time |

Browsing routes use `focusPolicy: 'foreground'` so ChudPresence publishes them only while the TikTok tab is selected in the focused browser window. Feed playback clears when the tab is hidden (`visibilityState !== 'visible'`). Authentication, signup, settings, account, coins/wallet/billing, verification, downloads, feedback/reports, and `/404` routes are excluded and cleared immediately.

## Installation

Load `metadata.json`, `activity.js`, and `icon.png` together through **Activity Library → Developer → Load local Activity**, then approve `https://www.tiktok.com/*` (and `https://tiktok.com/*`).

## Privacy and page access

- Declares `url: true` (origin and pathname only), `media: true`, `queryParameters: ["q"]`, and `network: []`.
- Reads only public post captions, creator links, sound labels, Explore category chips, profile/tag/music titles, LIVE host headers, and non-sensitive navigation readiness anchors.
- Never reads inbox notifications, direct message threads/recipients, search `<input>` drafts, TikTok Studio draft titles/files, or account/settings content.
- Uses TikTok's official 400×400 PNG icon (`og:image` on `tiktok.com`) rather than signed CDN thumbnail/avatar URLs (which expire and return 403 when stripped of query signatures).

### Live DOM inspection notes

Live inspection of `www.tiktok.com` in Chrome 157 confirmed:
- Super-Resolution video playback (`<tt-vod-sr-wrap><canvas>`) sets `opacity: 0` on the `<video>` element itself while photo carousel posts in feeds play `<audio>` with a `0×0` bounding box; both bypass `mediaScopes` (`visibleArea: 0`). Feed cards are therefore read cleanly and aligned 1-to-1 with `snapshot.media` using `#column-list-container > article:has(video, audio)` sibling selectors (`card0`–`card2`), while `mediaScopes.liveRoom` exposes `readyState` and binds `opacity: 1` LIVE room players.
- Collapsed captions contain `<br style="display: none;">` elements inside `DivDescriptionContentContainer`; top-level `read: 'text'` skips hidden `<br>` nodes without rejecting the caption.
- For You uses `DivCreatorUsername` for the creator link, whereas Following, Friends, and direct `/@handle/video/<id>` detail pages use `DivCreatorInfoContainer`, and modal video overlays opened from profiles/Explore use `DivDescriptionContentWrapper` with `SpanUniqueId`.
- Unknown routes redirect to `/404?fromUrl=...`, and nonexistent profiles render without `H1ShareTitle`/`H2ShareSubTitle`; both clear cleanly.
