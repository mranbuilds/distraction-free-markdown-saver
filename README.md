# Distraction-Free Markdown Saver

A Chrome extension that turns the page you're reading into clean Markdown.

## Features

- **Main content:** extracts the article and skips navigation and sidebars. The open tab also switches to a plain reader view; reload to get the original page back.
- **Full page:** converts the whole page, leaving out scripts, styles, icons and `nav` elements.
- **Select section:** click any part of a page to download just that part.
- Keep or drop links.
- Edit the result, then copy it or download it as a `.md` file.
- Light and dark themes.

## Install

1. Download or clone this repository.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the folder.

## Permissions

| Permission | Used for |
|---|---|
| `activeTab`, `scripting` | Reading the page you run it on |
| `downloads` | Saving the Markdown file |

## Built with

[Readability.js](https://github.com/mozilla/readability) for finding the article and [Turndown](https://github.com/mixmark-io/turndown) for the Markdown conversion.
