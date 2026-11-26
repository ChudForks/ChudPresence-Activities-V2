# Grok

Activity API v2 package for [Grok](https://grok.com/), requiring ChudPresence 2.2.0 or newer.

## Supported activity

| Route | Details | State |
| --- | --- | --- |
| `/`, `/c`, `/chat` | Starting a new chat (or Starting a private chat when Exit Private Chat is active) | Omitted |
| `/c/<chatId>`, `/chat/<chatId>` | Chatting with Grok, or the chat title when **Show the chat title in your status** is on (or Chatting in a private chat) | Omitted |
| `/project`, `/workspace` | Browsing Projects | Selected Projects tab (`Chats`, `Imagine`) or omitted |
| `/project/<projectId>` | Working in a Project | Omitted |
| `/library` | Browsing Library | Selected Library tab (`Media`, `Projects`, `Apps`, `Files`) or omitted |
| `/files` | Browsing Files | Omitted |
| `/bot`, `/bot/<botId>` | Viewing Grok Bot / Working with Grok Bot | Omitted |
| `/imagine` | Exploring Grok Imagine | Omitted |
| `/imagine/canvas`, `/imagine/canvas/new`, `/imagine/canvas/<id>`, `/imagine/canvas/share/<id>` | Creating in Imagine Canvas / Viewing a shared Canvas | Omitted |
| `/imagine/director`, `/imagine/director/new`, `/imagine/director/recents`, `/imagine/director/<id>`, `/imagine/director/share/<id>` | Creating in Imagine Director / Browsing Director recents / Viewing a shared Director | Omitted |
| `/imagine/agent`, `/imagine/agent/<id>` | Creating with Imagine Agent | Omitted |
| `/imagine/draw`, `/imagine/saved`, `/imagine/templates`, `/imagine/post` | Drawing in Grok Imagine, browsing saved creations or templates, or viewing an Imagine creation | Omitted |
| `/skills`, `/connectors`, `/skills-and-connectors` | Browsing Skills, Connectors, or Skills and Connectors | Omitted |
| `/automations`, `/history`, `/share-links`, `/remix` | Viewing Automations, History, Shared Conversations, or Remixing a Grok app | Omitted |
| `/build`, `/builders`, `/release-notes` | Exploring Grok Build, Grok for Builders, or Reading Release Notes | Omitted |
| `/share/<shareId>` | Viewing a shared chat | Omitted |

All supported views report `kind: 'generic'` with `focusPolicy: 'foreground'`, an elapsed session timer that resets on route, session, private-chat, or tab changes, the official Grok `512×512` icon, and an **Open Grok** button pointing to `https://grok.com/`. The core suppresses foreground reports when the tab or browser loses focus and restores valid reports on return.

## Showing the chat title

The Activity has one setting, **Show the chat title in your status**, which is off by default. While it is on, a saved chat at `/c/<chatId>` shows its title in place of `Chatting with Grok`.

- Grok writes a chat's title from what you asked, so turning this on shares a short summary of your conversation with everyone who can see your Discord status.
- The title comes from the browser tab's title, `<chat title> - Grok`. Grok shows `Grok` until a chat has a title; that, a placeholder such as `New chat`, and any tab title in another form keep the generic wording.
- A private chat never shows a title. Projects and every other route keep their existing wording.
- ChudPresence itself withholds the tab title from this Activity while the setting is off; the Activity does not receive it and then discard it. This needs ChudPresence 2.2.0.

## Installation

Load `metadata.json`, `activity.js`, and `icon.png` together through **Activity Library → Developer → Load local Activity**, then approve `https://grok.com/*`.

## Privacy and page access

This package is designed so prompts, chat responses, project names, file names, account details, and opaque chat/project/bot/creation/share IDs are **never** read or shared. A conversation title is read and shared only while you turn on **Show the chat title in your status**:

- Declares `url: true` (origin and pathname only), zero `queryParameters`, and `network: []`.
- Declares `title: { "setting": "shareChatTitle" }`, so the extension releases the browser-tab title only while that setting is on.
- Verifies live Grok web-app readiness with `<meta property="og:site_name" content="Grok">` plus structural non-private markers: `#grok-app-root #grok-content-area[role="main"] div:empty`, `aside#app-sidebar[aria-label="App navigation"]`, `button[aria-label="Switch to Private Chat"]` / `button[aria-label="Exit Private Chat"]`, and `body:has(#grok-app-root #grok-content-area[role="main"]) > a` `href`, bridging brief SPA gaps for up to 4 seconds once a session is established.
- Never reads `<div id="grok-content-area">` body text, `<aside id="app-sidebar">` chat/project history rows, `<button aria-label="Account menu for ...">`, or composer `<form>` controls (including `#model-select-trigger`, which lives inside the composer `<form>`).
- Reads `activeTab` only from `#grok-app-root #grok-content-area [role="tablist"] button[role="tab"][aria-selected="true"]` and only emits exact allowlisted tab names on `/library` (`Media`, `Projects`, `Apps`, `Files`) and `/project` (`Chats`, `Imagine`).
- Excludes and clears authentication, sign-in/sign-up/sign-out, MFA, account, billing, plans, subscriptions, SuperGrok, settings, workspace-settings, team-management, members, usage, finance/bank-linking, OAuth/consent, downloads, internal `/dev/*` routes, and unsupported or 404 routes.

### Live DOM inspection note

Live inspection of `grok.com` in Chrome 157 confirmed:
- The composer model selector (`#model-select-trigger`, `aria-label="Model: Fast"`) sits inside the composer `<form>`, which the V2 page-data broker blocks as form content, so no model-picker selector is declared and model names are not exposed.
- Toggling Private Chat updates the header button outside `<form>` between `button[aria-label="Switch to Private Chat"]` (`aria-pressed="false"`) and `button[aria-label="Exit Private Chat"]` (`aria-pressed="true"`), passing the V2 broker cleanly.
- Sidebar-less routes such as `/builders` retain `#grok-app-root`, `#grok-content-area[role="main"]`, `meta[property="og:site_name"]`, and the `body > a` skip-to-content link (`#grok-content-area`).
- On `/library`, `[role="tablist"] button[role="tab"][aria-selected="true"]` passes the V2 broker cleanly (`All`, `Media`, `Projects`, `Apps`, `Files`), while on `/project` tabs read `All`, `Chats`, `Imagine`.
- Unknown routes such as `/settings` and `/nonexistent-test-404` render `"Page not found - Grok"` inside the Grok shell; explicit route allowlisting ensures unknown and 404 routes clear immediately.
- The `icon.png` asset is Grok's official 512×512 PNG icon served at `https://grok.com/icon-512x512.png` (`og:image`).
