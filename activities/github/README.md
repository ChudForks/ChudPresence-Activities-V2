# GitHub

Activity API v2 package for [GitHub](https://github.com/), requiring ChudPresence 2.2.0 or newer.

## Supported activity

| Page | Details | State (public repositories) |
| --- | --- | --- |
| Repository front page | Viewing a repository | `owner/repo` |
| `tree`, `find` | Browsing code / Finding a file | `owner/repo` |
| `blob`, `blame` | Viewing `<file>` / Viewing blame for `<file>` (Viewing a file without a name) | `owner/repo` |
| `edit`, `new`, `delete`, `upload` | Editing `<file>` / Creating a file / Deleting a file / Uploading files | `owner/repo` |
| `commits`, `commit/<sha>` | Browsing commits / Viewing commit `<sha7>` | `owner/repo` |
| `branches`, `tags`, `releases`, `releases/tag/<tag>` | Browsing branches, tags, or releases / Viewing release `<tag>` | `owner/repo` |
| `issues`, `issues/<n>`, `issues/new` | Browsing issues / Viewing issue #n / Opening an issue | `owner/repo` |
| `pulls`, `pull/<n>`, `pull/<n>/files`, `pull/<n>/checks`, `compare` | Browsing pull requests / Viewing, Reviewing, or Checking pull request #n / Comparing changes | `owner/repo` |
| `actions`, `actions/runs/<id>`, `actions/workflows/<file>` | Viewing Actions / a workflow run / a workflow | `owner/repo` |
| `discussions`, `discussions/<n>` | Browsing discussions / Viewing discussion #n | `owner/repo` |
| `wiki`, `projects`, `security`, insights pages, `forks`, `stargazers`, `watchers`, `labels`, `milestones`, `packages`, `deployments` | Reading the wiki, Browsing projects, Reviewing security, Viewing insights, and so on | `owner/repo` |
| `/<user>` and its `?tab=` pages: `repositories`, `stars`, `projects`, `packages`, `followers`, `following`, `achievements`, `sponsoring` | Viewing `<login>`'s profile / Browsing `<login>`'s repositories, stars, projects, or packages / Viewing `<login>`'s followers or achievements / Viewing who `<login>` follows or sponsors | Omitted |
| `/orgs/<org>/…`: `repositories`, `people`, `teams`, `projects`, `packages`, `discussions`, `sponsoring`, `insights` | Browsing `<org>`'s repositories, projects, packages, or discussions / Viewing `<org>`'s members, teams, or insights / Viewing who `<org>` sponsors | Omitted |
| `/`, `/dashboard`, `/notifications`, `/pulls`, `/issues`, `/discussions` | Browsing GitHub or the dashboard / Checking notifications / Browsing pull requests, issues, or discussions | Omitted |
| `/search`, by result type (`?type=repositories`, `code`, `issues`, `pullrequests`, `discussions`, `users`, `commits`, `packages`, `topics`, `wikis`, `marketplace`) | Searching repositories, code, issues, pull requests, and so on / Searching GitHub | Omitted |
| `/explore`, `/trending`, `/topics`, `/topics/<topic>`, `/collections`, `/marketplace`, `/sponsors` | Exploring GitHub, topics, the `<topic>` topic, collections, or Sponsors / Browsing trending repositories or the Marketplace | Omitted |
| `/stars`, `/watching`, `/repos`, `/codespaces`, `/copilot`, `/new` | Browsing starred, watched, or your repositories / Browsing Codespaces / Using GitHub Copilot / Creating a repository | Omitted |
| Project boards (`/orgs/<org>/projects/<n>`, `/users/<user>/projects/<n>`) | Working in a project | Omitted |

Every supported page reports `kind: 'generic'` with `focusPolicy: 'foreground'` and an elapsed timer. The timer keeps running while you move around one area of a repository, such as its code or one pull request, and starts again in a new area. The core hides foreground reports while the tab or browser is out of focus and restores them on return.

Profile and organization names appear in the first line, linked to the tab you are on, with **View profile** or **View organization** (and **View repositories** on a Repositories tab). Without a confirmed name, or with names off, the same pages read `Viewing a profile`, `Browsing repositories`, and so on.

For a public repository the presence shows the owner's avatar with the GitHub logo as its badge, links the repository line to the repository, and adds **View repository** (plus **View issue**, **View pull request**, or **View discussion** on those pages). Everything else uses GitHub's own logo, the avatar of the GitHub organization.

## Public and private repositories

A repository name, issue or pull request number, file name, tag, or commit is shown only once GitHub has confirmed the repository is public. Until then, the presence uses the generic wording in the table, such as `Viewing an issue`. A repository confirmed private or internal shows `Private repository` and nothing else about it.

The Activity confirms visibility in two ways:

- On a repository's front page, the `Public`, `Private`, or `Internal` label beside the repository name, read only when the name beside it links to the repository in the address bar.
- Elsewhere, one anonymous request to `https://api.github.com/repos/<owner>/<repo>`. The request carries no cookies or GitHub login, so GitHub answers it only for public repositories; a private repository looks the same as one that does not exist. The answer also gives the owner's avatar.

Answers are remembered so most pages need no request: public repositories for 12 hours, others for 6 hours. Public answers are stored by name. Private answers are stored only as a hash of the name, so the Activity's storage holds no private repository names. GitHub allows 60 anonymous API requests an hour from one network. If that limit is reached, the Activity stops asking for 10 minutes and uses the generic wording meanwhile.

Profiles and organizations are always public on GitHub. Their name is shown only when the page's own `og:url`, or the username under a user's avatar, names the same account as the address, so an unfamiliar GitHub page never reads as someone's profile.

## Settings

- **Show public repository and profile names** (on by default). Turn it off to keep every page generic. No API request is made while it is off, unless the next setting is on.
- **Show issue, pull request, and discussion titles** (off by default). While it is on, an issue, pull request, or discussion in a public repository shows its title, for example `Viewing issue #12: Fix crash on startup`. The title comes from the browser tab, and is used only when it names the same item number and repository as the address. ChudPresence releases the tab title to the Activity only while this setting is on. Titles from private repositories are never shown.

ChudPresence's own **Artwork**, **Timestamps**, **Buttons**, and **Status display** options apply as usual. **Show paused** is hidden because GitHub has no paused state.

## Installation

Load `metadata.json`, `activity.js`, and `icon.png` together through **Activity Library → Developer → Load local Activity**, then approve `https://github.com/*` and `https://api.github.com/repos/*`.

## Privacy and page access

- Declares `url: true` (origin and pathname), the `tab` and `type` query parameters (which profile tab or kind of search result is open; never the search text or any other parameter), `title` gated by **Show issue, pull request, and discussion titles**, and `network: ["https://api.github.com/repos/*"]`.
- Reads six public values: `og:site_name` and the GitHub home link (the **Homepage** link, or the GitHub mark in the signed-in top bar) to recognize a GitHub page, `og:url` and a profile's username to confirm a profile, and the repository front page's visibility label and repository link.
- Never reads code, file contents, issue or pull request bodies, comments, search queries, notifications, Copilot conversations, or account details.
- Clears on sign-in, sign-up, session, password reset, account, settings, billing, organization and enterprise administration, GitHub App installation, repository settings and invitations, Marketplace orders, and Sponsors checkout pages.
- The API request sends only the repository's owner and name to GitHub, the site you are already visiting.

### Live DOM inspection note

Inspection of github.com while signed out on 2026-12-04 confirmed:

- `meta[property="og:site_name"]` is `GitHub` on repository, profile, explore, search, and 404 pages, and `a[aria-label^="Homepage"]` links to `https://github.com/`.
- `[data-testid="repo-visibility-label"]` (`Public`) and `[data-testid="repo-name-link"]` (`https://github.com/<owner>/<repo>`) appear only on a repository's front page. Issue, pull request, file, and Actions pages have no visibility label, which is why the API check exists.
- Tab titles are `<title> · Issue #<n> · <owner>/<repo>`, `<title> by <login> · Pull Request #<n> · <owner>/<repo>`, and `<title> · <owner>/<repo> · Discussion #<n>`, sometimes followed by ` · GitHub`.
- `og:url` is `https://github.com/<login>` on user and organization pages, including `/orgs/<org>/repositories`.
- Switching a profile's tabs (Overview, Repositories, Stars) is an in-page navigation that changes only `?tab=`. `og:url` keeps naming the profile, and `[itemprop="additionalName"]` holds the username on every tab. Opening another profile, or a profile from a repository, is a full page load with a fresh `og:url`.
- Search pages carry the result kind in `?type=` and the search text in `?q=`, which the Activity never receives.

A signed-in session in Brave, inspected the same day, showed:

- A repository's front page, folders, and files use a newer layout (`data-render-ssr`) with no `og:` tags at all and no `aria-label="Homepage"`. Its GitHub mark is `[data-testid="top-nav-left"] > a` with `href="/"`, labelled only through `aria-labelledby`, so the home-link read accepts it too. Before this was added, signed-in code pages cleared the presence.
- Issues, pull requests, commits, releases, Actions, profiles, organization pages, search, topics, and the dashboard still carry `og:site_name`, and `og:url` on profiles.
- The front page keeps `[data-testid="repo-visibility-label"]` and `[data-testid="repo-name-link"]`. Signed-in tab titles drop the ` · GitHub` suffix.

Private repositories, notifications, and the dashboard's own content were not inspected.
