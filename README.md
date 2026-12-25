# Tab Tidy · 归页

**English** · [简体中文](README.zh-CN.md)

Tab Tidy organizes each Chrome window by domain. Sites with two or more tabs get their own native Chrome group. Single tabs share a gray `↳ Other` group, so you can collapse them all with one click.

**[Download the latest ZIP](https://github.com/HammerCloth/tab-tidy/releases/latest/download/tab-tidy.zip)** · [Release notes](https://github.com/HammerCloth/tab-tidy/releases) · [Report an issue](https://github.com/HammerCloth/tab-tidy/issues)

Desktop Chrome 121+ · English & Simplified Chinese · Runs locally without an account or API key

![Tab Tidy in Chrome with vertical tabs grouped by domain. GitHub issues appear in numerical order, and single tabs share the Other group.](docs/tab-tidy.png)

**Horizontal tabs**

![Illustration of title sorting. API, Issue 2 and Issue 10 move into example.com. Blog and Notes from two other sites move into Other.](docs/tab-groups.svg)

**Vertical tabs**

![The same five tabs in a vertical list. The three example.com tabs are sorted by title, with Blog and Notes grouped under Other.](docs/vertical-tabs.svg)

## How groups change

Open the docs at `docs.example.com` and a blog at `example.org`. Then open the issue tracker at `issues.example.com`.

| What you do | ↳ example.com | ↳ Other |
| --- | --- | --- |
| Open the docs and blog | — | Blog, Docs |
| Open the issue tracker | Docs, Issues | Blog |
| Close the docs | — | Blog, Issues |

By default, tabs sort by title within each group. The first title in each group determines the order of the groups. Sorting ignores case, uses pinyin for Chinese, and puts “Issue 2” before “Issue 10”.

## Install or update

> **On first load, Tab Tidy organizes all regular windows and automatically closes extra blank New Tab pages.** Closing duplicate web pages requires your confirmation.

1. Download and unzip `tab-tidy.zip` into a folder you plan to keep. If you cloned the repository, use its `extension/` folder directly.
2. Open `chrome://extensions/` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that directly contains `manifest.json`.
4. Pin **Tab Tidy** from Chrome’s Extensions menu. Click its icon to open the settings.

To update, extract the latest ZIP over the files in the same folder. Click **Reload** on the extension card in `chrome://extensions/`. Keep the folder in place while the extension is installed.

## Settings

The popup follows Chrome by default. Chinese browser locales use Simplified Chinese. Other locales use English. Choose **English**, **简体中文** or **Follow Chrome** under **Language**. Your choice is saved on this device. Chrome controls the extension name and toolbar tooltip separately.

| Goal | What to do |
| --- | --- |
| Organize only on demand | Turn off **Auto-organize all regular windows**. Click **Organize this window** when you want to tidy the current window. |
| Change the order | Under **Sort by**, choose title, most recently visited group, largest group, blank tabs on the right, or no sorting, in that order. |
| Manage a group yourself | Remove the leading `↳ ` from its name. Tab Tidy will leave membership alone. Select **Keep current order** to preserve positions too. |
| Keep several blank tabs | Turn off **Keep one blank tab per window**. Otherwise, the active blank tab wins, followed by the most recently visited one. |
| Review duplicates | Expand **Review duplicates**, uncheck any tabs you want to keep, then check the count on the **Close** button before clicking it. |

Automatic cleanup only targets Chrome’s own blank New Tab pages. It skips ordinary websites, `about:blank` pop-ups and third-party extension pages.

Duplicate review compares full URLs in the current window, including query strings and fragments. **Save your drafts first.** Two tabs can have the same address and different form data. Tab Tidy closes selected copies without combining their contents. Active, pinned, audible, split-view and manually grouped tabs are protected, so multiple copies can remain.

## Privacy and permissions

Tab Tidy processes URLs and titles locally. It skips incognito windows, injects no page scripts and sends no browsing data to a server.

| Permission | Purpose |
| --- | --- |
| `tabs` | Read URLs, titles and tab state, move tabs, and close extra blank tabs or confirmed duplicates |
| `tabGroups` | Find, name, color and move Chrome tab groups |
| `storage` | Save organization, sorting and cleanup preferences locally |

## Development

The Manifest V3 extension includes its domain parser. Load `extension/` directly without a build step. To run the tests, use Node.js 22 or later from the repository root.

```sh
npm test
```

The tests use a simulated Chrome API. To check the behavior in Chrome, load the extension in a separate profile, follow the three steps in the grouping example, then open the same URL twice and review the duplicate list.

In `extension/`, `worker.js` schedules work, `groups.js` and `sorting.js` organize tabs, and `newtab.js` and `duplicates.js` handle automatic cleanup and manual review. Domain parsing uses [tldts](https://github.com/remusao/tldts), pinned in `package-lock.json`.

## License

Original code and documentation use [MITNC-1.0 (MIT + NO CLAUDE)](LICENSE). The license permits commercial use subject to its terms and excludes Anthropic, PBC and other defined parties. Keep the copyright and license notices when redistributing. See the [MITNC project](https://github.com/the-shop/mitnc) for background.

Bundled tldts and tldts-core retain their MIT licenses. See [third-party notices](extension/LICENSES.txt).
