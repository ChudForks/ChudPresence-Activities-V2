# ChatGPT

Activity API v2 package for [ChatGPT](https://chatgpt.com/), requiring ChudPresence 2.2.0 or newer.

## Supported activity

| Route | Details | State |
| --- | --- | --- |
| `/` | Starting a new chat (or Starting a temporary chat when `temporary-chat=true` or active) | Optional model label |
| `/c/<chatId>` | Chatting with ChatGPT, or the chat title when **Show the chat title in your status** is on (or Chatting in a temporary chat) | Optional model label |
| `/g/g-p-<projectId>` or `/g/g-p-<projectId>/project` | Working in a Project | Optional model label |
| `/g/g-p-<projectId>/c/<chatId>` | Chatting in a Project | Optional model label |
| `/g/<gptId>` | Starting a GPT chat | Optional model label |
| `/g/<gptId>/c/<chatId>` | Chatting with a GPT | Optional model label |
| `/gpts` | Browsing GPTs | Omitted |
| `/gpts/mine` | Viewing My GPTs | Omitted |
| `/gpts/editor` or `/gpts/editor/<gptId>` | Editing a GPT | Omitted |
| `/images` | Creating images | Omitted |
| `/scheduled` | Viewing Scheduled tasks | Omitted |
| `/library` | Browsing Library | Omitted |
| `/plugins` | Browsing Plugins | Omitted |
| `/plugins/<pluginId>` | Viewing a Plugin | Omitted |
| `/skills` | Browsing Skills | Omitted |
| `/health` | Using ChatGPT Health | Omitted |
| `/finances` | Using ChatGPT Finances | Omitted |
| `/maps` | Exploring Maps | Omitted |
| `/share/<shareId>` | Viewing a shared chat | Omitted |

All supported views report `kind: 'generic'` with `focusPolicy: 'foreground'`, an elapsed session timer that resets on route or session changes, the official ChatGPT `180×180` icon, and an **Open ChatGPT** button pointing to `https://chatgpt.com/`. The core suppresses foreground reports when the tab or browser loses focus and restores valid reports on return.

## Showing the chat title

The Activity has one setting, **Show the chat title in your status**, which is off by default. While it is on, a saved chat at `/c/<chatId>` shows its title in place of `Chatting with ChatGPT`.

- ChatGPT writes a chat's title from what you asked, so turning this on shares a short summary of your conversation with everyone who can see your Discord status.
- ChatGPT uses a saved chat's title as the whole tab title, with no suffix, and shows `ChatGPT` until the chat has one. A placeholder such as `ChatGPT` or `New chat` keeps the generic wording.
- A temporary chat never shows a title. Project chats and every other route keep their existing wording.
- ChudPresence itself withholds the tab title from this Activity while the setting is off; the Activity does not receive it and then discard it. This needs ChudPresence 2.2.0.

## Installation

Load `metadata.json`, `activity.js`, and `icon.png` together through **Activity Library → Developer → Load local Activity**, then approve `https://chatgpt.com/*`.

## Privacy and page access

This package is designed so prompts, chat responses, project names, custom GPT names, account profiles, and opaque chat/project/GPT/plugin/share IDs are **never** read or shared. A conversation title is read and shared only while you turn on **Show the chat title in your status**:

- Declares `url: true` (origin and pathname only) plus the single public `temporary-chat` query parameter (`pageAccess.queryParameters: ["temporary-chat"]`), and `network: []`.
- Declares `title: { "setting": "shareChatTitle" }`, so the extension releases the browser-tab title only while that setting is on.
- Verifies live ChatGPT web-app readiness with an empty structural shell marker (`html.chatgpt-theme main > div.shrink-0:empty`) and non-private `aria-label` fallbacks (`Temporary chat` / `Turn off temporary chat`, `aside nav[aria-label="Chat history"]`), bridging brief SPA gaps for up to 4 seconds once a session is established.
- Never reads `<main>` body text, `<aside>` sidebar history text, or composer `<form>` controls; an optional header model-picker selector (`main > header button[aria-label="Select ChatGPT model"]`, `main > header button[data-testid="model-switcher-dropdown-button"]`) is read only when present in the public header and omitted cleanly when absent or filtered.
- Excludes and clears `/auth/*`, `/settings*`, `/admin*`, `/billing*`, `/checkout*`, `/payment*`, `/pricing*`, `/account*`, `/invite*`, `/shopping*`, `/subscribe*`, `/usage*`, marketing pages without the ChatGPT app shell (such as `/codex/`, `/overview/`, `/remote/`), and unsupported routes.

### Live DOM inspection note

Live inspection of `chatgpt.com` in Chrome 157 confirmed:
- On Free-tier layouts, model selection lives inside the composer `<form>` with `-token-` Tailwind design-system utility classes, which the V2 page-data broker properly filters (`null`), so `state` is cleanly omitted.
- `html.chatgpt-theme main > div.shrink-0:empty` and `main button[aria-label="Temporary chat"]` / `button[aria-label="Turn off temporary chat"]` remain visible and public whether the sidebar is expanded or collapsed.
- The `icon.png` asset is ChatGPT's official 180×180 PNG `<link rel="apple-touch-icon">` from `https://chatgpt.com/cdn/assets/favicon-180x180.9e0103ce69.png`.
