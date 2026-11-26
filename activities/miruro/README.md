# Miruro (Activity API v2)

Shows Miruro anime episodes and movies with cover artwork and real playback progress across `miruro.cx`, `miruro.tv`, and `miruro.to`, plus title pages and public catalog browsing.

## Supported pages

- `miruro.cx` / `www.miruro.cx`
- `miruro.tv` / `www.miruro.tv`
- `miruro.to` / `www.miruro.to` (official mirror per status.miruro.com)
- Bare hosts serve Miruro "2.0" (older layout, `tv*` selectors); `www.` hosts serve the main layout (`cx*` selectors)
- `strm.cx` (embedded player iframe used by Miruro watch pages)

## How it works

1. The top-level Miruro page reads public title, episode, cover artwork, audio language, and route metadata.
2. The embedded `strm.cx/?embed=1` player frame reads the active `<video>` playback state (`paused`, `currentTime`, `duration`, `playbackRate`) and shares bounded playback samples with the top frame via Activity-scoped storage with optional title matching and tab-visibility ownership guards.
3. Non-playback routes (`/`, `/trending`, `/discover`, `/schedule`, `/announcements`, `/search`, `/info/...`, or `/watch/...` before playback starts) report foreground browsing with an elapsed session timer.
4. Artwork is the page's AniList cover. Miruro's cover image starts at `opacity: 0` and only fades in once the lazy image loads, so on a cold first visit the extension can treat it as hidden. When that happens the Activity asks AniList's public GraphQL API (`graphql.anilist.co`, the only declared network origin) for the series cover by title, accepts it only on an exact title match, and remembers covers per title. Only the anime title is sent. Without the host grant it falls back to the player poster, then the Miruro logo.
5. `/history` and `/profile` report generic "Viewing watch history" / "Viewing profile" browsing. They never read the username or list contents, and always link the bare route.
6. Auth and settings routes (`/callback`, `/settings`) are excluded and cleared.
7. The fallback logo is the official Miruro no Kuon GitHub organization avatar (`avatars.githubusercontent.com/u/157298438`). Every `miruro.*` image is behind Cloudflare bot protection that Discord's image fetcher can't pass, so Discord renders "?" for them.
