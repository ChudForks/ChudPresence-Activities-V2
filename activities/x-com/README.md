# X.com

Activity API v2 package for [X](https://x.com/), listed and shown in Discord as **X.com**, requiring ChudPresence 2.2.0 or newer.

## Supported activity

| Page | Details | State |
| --- | --- | --- |
| `/home` | Browsing the timeline | `For you` or `Following` (a pinned list's name is never shown) |
| `/explore`, `/explore/tabs/<tab>` | Exploring X | `Trending`, `News`, `Sports`, `Entertainment`, or omitted |
| `/search`, `/hashtag/<tag>` | Searching X / Browsing a hashtag (with post text and search terms on: `Searching for: <query>` / `Browsing #<tag>`) | `Latest`, `People`, `Media`, `Lists` (from `?f=`), or omitted |
| `/notifications` | Checking notifications | Omitted |
| `/messages`, `/i/chat` | Checking messages | Omitted |
| `/i/calls` | Checking calls | Omitted |
| `/i/bookmarks`, `/i/history` | Browsing bookmarks / Browsing history | Omitted |
| `/i/lists`, `/i/lists/<id>` and its members and followers | Browsing lists / Browsing a list / Viewing list members or followers | Omitted |
| `/i/communities`, `/i/communities/<id>` | Browsing communities / Browsing a community | Omitted |
| `/i/spaces/<id>`, `/i/broadcasts/<id>` | Listening to a Space / Watching a live broadcast | Omitted |
| `/i/grok`, `/compose/post`, `/compose/articles` | Using Grok / Writing a post / Writing an article | Omitted |
| `/i/topics`, `/i/trends`, `/i/events`, `/i/communitynotes`, `/i/connect_people` | Browsing topics, trends, or an event / Reviewing Community Notes / Finding people to follow | Omitted |
| `/<handle>` and its tabs: replies, highlights, articles, media, reposts, likes, about, photos | Viewing a profile (named: Viewing replies, Viewing media, and so on) | `Display Name (@handle)` |
| `/<handle>/followers`, `verified_followers`, `following`, `affiliates` | Viewing followers / Viewing followed accounts / Viewing affiliates | `Display Name (@handle)` |
| `/<handle>/status/<id>` and its photo, video, quotes, reposts, likes, analytics, and history views | Reading a post (with post text on: the post's text in quotes) / Viewing a photo / Viewing quotes, and so on | `Display Name (@handle)` |
| Anything else that is not excluded | Browsing X | Omitted |

Browsing reports use `kind: 'generic'` with `focusPolicy: 'foreground'` and an elapsed timer, so they show only while the X tab is selected in the focused window. The timer keeps running while you move between one profile's tabs or around one post, and starts again elsewhere.

### Videos

A video becomes `kind: 'video'` with its progress and paused state when it plays with sound on screen. On the timeline and post pages that means it has played for at least three seconds, so scrolling past videos that start by themselves does not count. In the full-screen video viewer (`/status/<id>/video/<n>`) it counts at once. A watched video stays the presence while it is on screen, also when paused, and the presence goes back to browsing once it is scrolled away or ends. Muted videos and GIFs never count. The details line reads `Watching a video` (or the post's text, with post text on, for the post in the address), the state names the posting account (or reads `On X` when the account is not named), and the buttons are **Watch on X** and **View profile**. Video playback is not reported on messages, calls, Grok, or compose pages.

## Accounts, protected accounts, and post text

An account is named only when the page confirms it:

- On a profile, the handle under the profile's name must match the address. On follower lists, the handle in the page header must.
- On a post, the post's own timestamp link, which carries the author's handle and the post ID, must be on the page.
- For a video, every video on the page must sit in its own post card, so each one can be matched to that post's timestamp link. A video inside a quoted post belongs to someone other than the poster, so it is never named.

Accounts with the protected-account lock beside their name are never named, and their post text is never shown: the presence uses the generic wording, such as `Viewing a profile` or `Reading a post`. Until a page confirms the account, or if X's layout changes, the generic wording is used too.

Once confirmed, an account stays named while you stay on the same page, so scrolling a long thread past the post (which X then unloads) keeps it.

## Settings

- **Show while browsing X** (on by default). Turn it off to clear every browsing page and show only videos.
- **Show the public accounts whose profiles, posts, and videos you view** (on by default). Turn it off to keep every page generic.
- **Show post text and search terms** (off by default). While it is on, a post page shows the post's text, `Searching for: <query>` replaces `Searching X`, and hashtags are named. The text comes from the browser tab's title, which ChudPresence releases to the Activity only while this setting is on. A post's text is used only when the title names the same author as the post on the page, without `t.co` links, and cut to 120 characters.

ChudPresence's own **Show paused**, **Timestamps**, **Buttons**, and **Status display** options apply as usual. **Artwork** is hidden because the artwork is always X's logo.

## Installation

Load `metadata.json`, `activity.js`, and `icon.png` together through **Activity Library → Developer → Load local Activity**, then approve `https://x.com/*`.

## Privacy and page access

- Declares `url: true` (origin and pathname), the `f` query parameter (which search tab is open; never the search text), `title` gated by **Show post text and search terms**, `media: true`, and `network: []`.
- Reads the page's `og:site_name` and X's home link to recognize an X page; the selected tab's label; the name and handle on a profile card or follower-list header; whether those carry the protected-account lock; and, for each post card on the page, its timestamp link, its author's display name, and whether it carries the lock, has a video, or quotes a post with a video.
- The `player` media scope reads nothing. Declaring it makes ChudPresence report how much of each video is on screen and whether it is ready to play.
- Never reads message threads, notifications, bookmarks, Grok conversations, drafts, the search box, or account settings. The text of a post reaches the Activity only through the tab title, and only while **Show post text and search terms** is on.
- Clears on sign-in, sign-up, settings, account access, OAuth, Premium, verification, monetization, and payment pages. The signed-out start page (`/`) clears too.

### Live DOM inspection notes

A signed-in session in Brave, inspected on 2026-12-04, showed:

- X's classic signed-in layout with `data-testid` hooks. `og:site_name` is `X (formerly Twitter)` on every page, and `a[data-testid="AppTabBar_Home_Link"]` links to `/home`.
- Profile cards: `[data-testid="UserName"]` holds two `div[dir="ltr"] > span` entries, the display name and `@handle`. Follower lists show the name in the header `h2[role="heading"]`, followed by a `div[dir="ltr"] > span` with the handle. Tab titles are `<name> (@handle) / X`, `People following <name> (@handle) / X`, and so on.
- Post cards: `article[data-testid="tweet"]`, each with exactly one timestamp link `a:has(> time)` (the post itself) and one top-level `[data-testid="User-Name"]` whose first part links the display name. A quoted post sits inside a `[role="link"]` box with its own `User-Name` and no timestamp link. A post page's tab title is `<name> on X: "<text>" / X`.
- Videos sit 20 to 24 elements below their post card, past the 16-ancestor reach of a media scope, which is why videos are matched to posts by order. Each video sits 6 elements below its `[data-testid="videoPlayer"]`. In the full-screen viewer the video is in a dialog, outside any post card, while the post page stays underneath with its own paused copy.
- Home tabs are `[role="tab"]` with `aria-selected`: For you, Following, and pinned lists. Search tabs (Top, Latest, People, Media, Lists) follow `?f=`, and the search page's title is `<query> - Search / X`. `/i/bookmarks` opens `/i/history`, `/i/communities` opens `/<your handle>/communities/explore`, and `/i/grok` opens `/i/jf/grok/entry`.
- Signed out, X serves a newer layout without `data-testid` hooks. Pages there are recognized, but accounts are never named.

The protected-account lock (`[data-testid="icon-lock"]`, `aria-label="Protected account"`) and the GIF poster path (`/tweet_video_thumb/`) follow X's known markup but were not seen on a live page. Message, notification, and history pages were not opened.
