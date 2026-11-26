# Google Gemini

Activity API v2 package for [Google Gemini](https://gemini.google.com/), requiring ChudPresence 2.2.0 or newer.

## Supported activity

Account prefixes (`/u/<index>/...`) are stripped internally and never shared.

| Route | Details | State |
| --- | --- | --- |
| `/` or `/app` | Starting a new chat (or Starting a temporary chat) | Optional mode / tool / Task label |
| `/app/<chatId>` | Chatting with Gemini, or the chat title when **Show the chat title in your status** is on (or Chatting in a temporary chat) | Optional mode / tool / Task label |
| `/gems/view` | Browsing Gems | Omitted |
| `/gem/<premade>` | Chatting with `<Gem name>` (e.g. Coding partner) | `Gem` (+ optional mode / tool / Task) |
| `/gem/<custom>` | Chatting with a Gem | Optional mode / tool / Task label |
| `/images` | Creating images | Optional mode label |
| `/videos` | Creating videos | Optional mode label |
| `/library` | Browsing Library | Omitted |
| `/scheduled` | Viewing Scheduled actions | Omitted |
| `/daily-brief` | Viewing Daily brief | Omitted |
| `/notebooks`, `/notebooks/create`, `/notebooks/splash` | Exploring Notebooks | Omitted |
| `/notebooks/<notebookId>` | Working in a Notebook | Omitted |
| `/customize` | Customizing Gemini | Omitted |
| `/customize/skills` | Browsing Skills | Omitted |
| `/devmode` | In Developer Mode | Optional mode / tool / Task label |
| `/share/<shareId>` | Viewing a shared chat | Omitted |

All supported views report `kind: 'generic'` with `focusPolicy: 'foreground'`, an elapsed session timer that resets on route or session changes, the official Gemini sparkle icon, and an **Open Gemini** button pointing to `https://gemini.google.com/`. The core suppresses foreground reports when the tab or browser loses focus and restores valid reports on return.

## Showing the chat title

The Activity has one setting, **Show the chat title in your status**, which is off by default. While it is on, a saved chat at `/app/<chatId>` shows its title, for example `Current Time in Tokyo`, in place of `Chatting with Gemini`.

- Gemini writes a chat's title from what you asked, so turning this on shares a short summary of your conversation with everyone who can see your Discord status.
- The title comes from the browser tab's title, `<chat title> - Google Gemini`. A new or untitled chat, and any tab title in another form, keeps the generic wording.
- A temporary chat never shows a title.
- ChudPresence itself withholds the tab title from this Activity while the setting is off; the Activity does not receive it and then discard it.

## Installation

Load `metadata.json`, `activity.js`, and `icon.png` together through **Activity Library → Developer → Load local Activity**, then approve `https://gemini.google.com/*`.

## Privacy and page access

This package is designed so prompts, chat responses, custom Gem names, notebook titles, account emails, and opaque chat/notebook/share IDs are **never** read or shared. A conversation title is read and shared only while you turn on **Show the chat title in your status**:

- Declares `url: true` (origin and pathname only; no query parameters) and `network: []`.
- Declares `title: { "setting": "shareChatTitle" }`, so the extension releases the browser-tab title only while that setting is on.
- Reads `<head>` Open Graph metadata (`og:site_name` and `og:url`) to distinguish live Gemini pages from 404, consent, or error pages, with a 4-second grace window across brief SPA updates once a session is established.
- Declares narrow UI-only selectors for the active model picker label (`bard-mode-switcher button[aria-label]`), selected composer tool pill (`toolbox-drawer .selected-item-gem-button .gds-body-m`), segmented Chat/Task mode (`gem-segmented-button.gem-segmented-button-selected`), and temporary-chat toggle label (`temp-chat-button button[aria-label]`).
- Excludes and clears `/shopping*`, `/personalization-settings*`, `/import*`, `/sharing*`, `/usage*`, and any unsupported or 404 routes.

### Extension version

ChudPresence 2.2.0 is required for two reasons. It adds the setting-gated `title` page read. It also stops page-wide design flags on `<body>` from hiding every read on the page: Gemini's `<body>` carries `enable-lm-mobile-tokens` and `enable-lm-spacing-tokens`, which earlier versions treated as a secret container, so the model, tool, Task, and temporary-chat reads always returned `null` there.

The `icon.png` asset is Gemini's official 512×512 PNG `<link rel="icon">` from `https://www.gstatic.com/lamda/images/gemini_sparkle_4g_512_lt_f94943af3be039176192d.png`.
