# OceanVeil

Activity API V2 package for [OceanVeil](https://oceanveil.net/), requiring ChudPresence 2.2.0 or newer.

- Shows the current series, episode number and title, episode artwork, play/pause state, playback speed and progress.
- Labels previews and uses the native preview's duration. When playback ends or the player is unavailable, shows viewing status.
- Shows public catalog, new episodes, rankings, title pages and submitted searches. Browsing presence appears only while the tab is selected in the foreground browser; playback can continue in the background.
- Uses the OceanVeil logo for all browsing and "Viewing" cards, including show and episode pages without active playback.
- During playback, **Status display → Series** shows the series name and **Episode** shows the episode number and title.
- Provides a link to the current title or episode. Only the public episode ID or submitted search query is included in links.

Load `metadata.json`, `activity.js` and `icon.png` together through **Activity Library → Developer → Load local Activity**. Standard ChudPresence controls apply to paused playback, artwork, progress and buttons. The local catalog must be published separately before this package appears in the remote Activity Library.

## Page access

Reads the public OceanVeil logo, title/episode headings, highlighted episode card, canonical title URL and artwork, published JSON-LD episode list, and native media snapshots. Only the `episode` and `q` query parameters are declared. It does not read comment text, input drafts, account information, playback source URLs or page-script state, and declares no network endpoints. Account, login, payment and support routes are excluded; other unsupported routes clear presence.

The highlighted card and episode heading must agree. Public structured episode names and thumbnail IDs are checked together before linking to an episode. If the structured list is missing or exceeds the V2 collector's size budget, playback uses the current visible episode metadata, series artwork and a title link. Series artwork must match the current title ID. Inconsistent metadata clears presence or falls back to viewing status; old episode metadata is never retained across navigation.

OceanVeil's desktop title, episode and search markup and a public PandoraHearts preview were examined in Brave on November 9, 2026. Full subscription playback was unavailable in that session; it uses the same native Video.js playback snapshots. The icon is OceanVeil's public Apple touch icon, used to identify the service.
