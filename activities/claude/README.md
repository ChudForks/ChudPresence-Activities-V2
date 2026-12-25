# Claude

Activity API v2 package for [Claude](https://claude.ai/), requiring ChudPresence 2.2.0 or newer.

## Supported activity

| Route | Details | State |
| --- | --- | --- |
| `/`, `/new`, `/new/start`, `/chat`, `/chat/new` | Starting a new chat (or Starting an incognito chat when `?incognito` or Exit incognito is active) | Optional model label |
| `/chat/<chatId>` | Chatting with Claude, or the chat title when **Show the chat title in your status** is on (or Chatting in incognito) | Optional model label |
| `/projects`, `/cowork/projects` | Browsing Projects | Omitted |
| `/projects/create`, `/cowork/projects/create` | Creating a Project | Omitted |
| `/project/<projectId>`, `/cowork/project/<projectId>` | Working in a Project | Optional model label |
| `/cowork/agent`, `/cowork/agent/session/<sessionId>`, `/cowork/<sessionId>` | Working in Cowork / Working in a Cowork session | Omitted |
| `/discover/cowork`, `/discover/code` | Exploring Cowork / Exploring Claude Code | Omitted |
| `/code`, `/code/new` | Starting a Claude Code session | Optional model label |
| `/code/<sessionId>` | Coding with Claude Code | Optional model label |
| `/code/agents`, `/code/sessions`, `/code/search`, `/code/security`, `/code/projects/browse`, `/code/project/<projectId>` | Viewing Code agents, sessions, search, security, or projects | Omitted / Optional model label |
| `/code/scheduled`, `/code/routines`, `/scheduled-task` | Viewing or creating Scheduled tasks | Omitted |
| `/artifacts`, `/library`, `/artifacts/design`, `/artifact/<artifactId>`, `/code/artifacts` | Browsing or viewing Artifacts | Omitted |
| `/public/artifacts/<artifactId>` | Viewing a shared Artifact | Omitted |
| `/design` | Designing in Claude Design | Omitted |
| `/customize`, `/customize/skills`, `/customize/connectors`, `/customize/plugins`, `/plugins` | Customizing Claude or browsing Skills, Connectors, Plugins | Omitted |
| `/recents`, `/chats`, `/explore` | Browsing Recents / Exploring Claude | Omitted |
| `/share/<shareId>`, `/code/share/<shareId>` | Viewing a shared chat or shared Code session | Omitted |

All supported views report `kind: 'generic'` with `focusPolicy: 'foreground'`, an elapsed session timer that resets on route or session changes, the official Claude `180×180` icon, and an **Open Claude** button pointing to `https://claude.ai/`. The core suppresses foreground reports when the tab or browser loses focus and restores valid reports on return.

## Showing the chat title

The Activity has one setting, **Show the chat title in your status**, which is off by default. While it is on, a saved chat at `/chat/<chatId>` shows its title in place of `Chatting with Claude`.

- Claude writes a chat's title from what you asked, so turning this on shares a short summary of your conversation with everyone who can see your Discord status.
- The title comes from the browser tab's title, `<chat title> - Claude`. Other Claude pages use the same form, so it is used only on a chat route, and a placeholder such as `New chat` or `Page not found` keeps the generic wording.
- An incognito chat never shows a title. Project chats and every other route keep their existing wording.
- ChudPresence itself withholds the tab title from this Activity while the setting is off; the Activity does not receive it and then discard it. This needs ChudPresence 2.2.0.

## Installation

Load `metadata.json`, `activity.js`, and `icon.png` together through **Activity Library → Developer → Load local Activity**, then approve `https://claude.ai/*`.

## Privacy and page access

This package is designed so prompts, chat responses, project names, artifact contents, repository names, account profiles, and opaque chat/project/session/artifact/share IDs are **never** read or shared. A conversation title is read and shared only while you turn on **Show the chat title in your status**:

- Declares `url: true` (origin and pathname only) plus the single public `incognito` query parameter (`pageAccess.queryParameters: ["incognito"]`), and `network: []`.
- Declares `title: { "setting": "shareChatTitle" }`, so the extension releases the browser-tab title only while that setting is on.
- Verifies live Claude web-app readiness in both Claude designs with an empty structural `<main>` marker (`html.cds-root main div:empty`) and non-private shell fallbacks (the sidebar's `aria-label`, `nav[aria-label="Sidebar"]` or `aside[aria-label="Sidebar"]`, the incognito toggle's `aria-label`, `Use incognito` / `Exit incognito` on an `<a>` or `<button>`, and `#root a` `href` on Claude Design), bridging brief SPA gaps for up to 4 seconds once a session is established. When the page has `<meta property="og:site_name">`, as the original design does, it must say `Claude`.
- Never reads `<main>` body text, sidebar history text, or `.df-session-list` rows; reads only narrow `aria-label` attributes on the model picker (`button[data-testid="model-selector-dropdown"]`, `button[data-testid="environment-row-model"]`) and incognito toggle.
- Excludes and clears authentication, SSO/OAuth, settings, admin-settings, billing, pricing, upgrade/downgrade, onboarding, invites, exports, analytics, verification, download, and unsupported or 404 routes.

### Claude's two designs

Claude serves an original design and a newer one, and users may still be on either. The Activity supports both, with selectors that match each design's markup:

| | Original design | Newer design |
| --- | --- | --- |
| `<meta property="og:site_name">` | `Claude` | absent |
| `<body>` class | includes `chat-ui-core` | no `chat-ui-core` |
| Sidebar | `aside.dframe-sidebar[aria-label="Sidebar"]` | `nav[aria-label="Sidebar"]`, with the old `<aside>` hidden |
| Incognito toggle | `<button aria-label="Use incognito">` | `<a aria-label="Use incognito">` |
| Chat model picker | directly in `<main>`, readable | inside the composer `<form>`, which the page broker never reads, so the model is omitted |
| Code model picker | under a `--session-rail-edge` wrapper, filtered | readable |

Live inspection of the newer design in Brave 157 on 2026-12-09 confirmed that `/new`, `/chat/<uuid>`, `/new?incognito`, `/code`, and `/projects` pass the page broker through `appShell` and, outside incognito, `sidebarShell`. `/code` shows the Code model (for example `Opus 5.5 Extra`). The 404 page (`/skills`, `"Page not found - Claude"`) keeps `html.cds-root` but has no `<main>` or sidebar, so presence clears. A new chat's tab is titled `New session - Claude`, which is treated as a placeholder. Claude Design at `/design` is unchanged.

### Live DOM inspection note (original design)

Live inspection of `claude.ai` in Chrome 157 confirmed:
- On `/new` and `/chat/<uuid>`, `button[data-testid="model-selector-dropdown"]` (`aria-label="Model: <name>"`) passes the V2 page-data broker cleanly and populates the optional model state line.
- In incognito mode (`/new?incognito`), `aside.dframe-sidebar` is removed and `<main>` drops `.dframe-content`, while `html.cds-root body.chat-ui-core main div:empty` and `button[aria-label="Exit incognito"]` remain readable and non-private.
- On `/code`, `button[data-testid="environment-row-model"]` currently sits under a layout wrapper whose class list includes `--session-rail-edge`, so the V2 page-data broker filters `codeModelLabel` to `null` at runtime and `state` is omitted cleanly while `appShell` and `sidebarShell` confirm readiness.
- Unknown routes such as `/skills` render `"Page not found - Claude"` without `body.chat-ui-core`, `<main>`, or `<aside>`, so readiness fails and presence clears immediately.
- The `icon.png` asset is Claude's official 180×180 PNG `<link rel="apple-touch-icon">` served at `https://claude.ai/apple-touch-icon.png`.
