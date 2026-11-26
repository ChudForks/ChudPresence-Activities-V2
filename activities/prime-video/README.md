# Prime Video 2.0.4

Programmable Activity API V2 package for `primevideo.com`, `www.primevideo.com`,
and Amazon US `/gp/video/` pages, in the top frame. Requires the sandboxed V2
Activity Lab extension 2.2.0 or newer. Install `metadata.json`, `activity.js`, and
`icon.png` together from the Library's Developer view.

Movies show the player title. Episodes show the clean episode name followed by
the series; season/episode numbers stay in media metadata and artwork hover text.
Both include playback position, duration, speed and pause state. The extension's
existing per-Activity artwork, pause and timestamp preferences apply. Until the
player's controls have shown the title once, the playing video appears as
**Watching Prime Video** with its progress, without naming it.

## Browsing

Without an open player, the package reports browsing: **Viewing** and the title on
a title page (with its show art when the art's alt text matches), or the section
name: Browsing Prime Video, movies, TV shows, sports, news, Live TV, kids,
channels, the store or My Stuff, and Searching Prime Video. Genre, collection and
category pages count as Browsing Prime Video. The details line links to the page,
without its query or `/ref=` tracking segment, and an elapsed timer counts time
on the page.

Browsing reports use `focusPolicy: 'foreground'`, so they show only while the
Prime tab is selected in the focused browser window, and they rank below playing
media in the extension's default Activity priority. Search text is never shared.
Settings, profile, sign-up and other unrecognized pages clear. Storefront and
title-page trailers are browsing, never playback. The amazon.com routes were
checked live on November 18, 2026; the primevideo.com route forms
(`/storefront/`, `/detail/…/`, optional `/region/xx` and `/-/xx` prefixes) were
not, because that session was signed out of primevideo.com.

## Public reads and retention

The package declares 32 fixed selectors. It reads the modern
`.dv-player-fullscreen` player's `.atvwebplayersdk-title-text` and
`.atvwebplayersdk-episode-info`, plus a public video-surface marker, optional ad
text, the public detail heading, and title-image attributes. It reads no account
data, script globals, signed playback sources, query parameters, or network APIs.
The native media snapshots provide playback state and geometry.

Prime can mark the video itself `aria-hidden`; the package accepts a playback
snapshot only while the public Prime surface is present, from videos with
rendered dimensions of at least 160×90. Prime also keeps its storefront and
detail-page trailers in the DOM, muted and paused, under the player. When more
than one video qualifies, the package keeps following the one it already reports
(same duration), otherwise takes the only one playing, otherwise the only one with
sound. Snapshots that stay ambiguous clear presence.

Prime removes controls during playback, so the package retains sampled metadata
for the same route and duration. With the controls hidden the player contains no
title text at all, and they did not appear when playback started from a title
page's Resume button, only on mouse movement or pause. Until one sample with the
controls showing (after installing mid-playback, or for a new title or episode),
the video appears as Watching Prime Video. While recognized ad text is present,
the package reports the retained title as an ad, which hides presence, and shows
it again after the break without needing the controls. Player close, absent/ended/empty media, changed route or
duration without fresh title data, and a blank/redacted title clear the cache.
Seeking preserves the sampled title and updates position. A rejected broker
request no longer stops the Activity: the next update sends the current state
again. A refused report also clears presence at once, so an older presence never
stays up in its place.

V2 snapshots intentionally omit source URLs and DOM identity. A replacement player
with the same route and duration cannot be distinguished while controls remain
absent. Filtered and removed title nodes both produce null. These are limits of
package-observable data; the package does not claim the archived adapter's exact
source/player invalidation guarantees. No persisted metadata crosses documents.

## Artwork

Episode art requires agreement between the player series, detail heading, episode
heading, and play button's season/episode label. Each of the first eight sibling
slots under `#tab-content-episodes` has its own scalar label/title/image reads,
which prevents missing values from pairing different rows. Later or virtualized
rows fall back to matching show art; missing episode names fall back to
`Episode N`. Show art also requires its image alt text to match the series/title.

Only HTTPS Amazon title-image CDN paths are accepted. Prime currently serves
title and episode images through an `/images/W/<experiment>/` prefix; the package
drops that segment, which serves the same image. Missing art stays absent;
unrelated detail-page art is not substituted. The package makes no network
requests and adds no presence buttons. Ad hiding is best effort for the declared
ad text classes; it does not promise coverage of every Prime advertising layout.

The official service icon is copied byte-for-byte from the archived package. Its
recorded source is Prime Video's 152×152 Apple touch icon:
`https://m.media-amazon.com/images/G/01/digital/video/DVUI/favicons/apple-touch-icon-152x152.png`.

The player/detail selectors originate in the archived implementation, whose live
Amazon inspection was recorded on October 13, 2026. This replacement has synthetic
browser and actual QuickJS coverage. On November 18, 2026, a signed-in Amazon US
detail page and player confirmed those selectors and the trailer that stays under
the player; no ad break was observed in that session. Other Amazon regions and
legacy players are outside its declared scope.
