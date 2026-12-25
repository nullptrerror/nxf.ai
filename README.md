# nxf.ai

The website [nxf.ai](https://nxf.ai), about my open source tools. The main one is [PAVE](https://github.com/nullptrerror/pave-core), an accessibility checker for PDFs.

Each page is a single file of 6 to 12 KB, compressed, with its styles and its script inside. There is no framework, no font to load and no cookie. Without JavaScript, all of the content is still there.

## How it works

- **Dots:** the 240 dots on the home page are the 240 broken files of a public test set. They find their places along a [Hilbert curve](src/client/dots.js), so that each goes to a place near it, and move with springs that are solved exactly, so the frame rate does not matter. When nothing moves, nothing is drawn.
- **State:** the pages follow the light or dark theme, less motion, more contrast, the colours of the system, the operating system, the last tool that you looked at, and paper.
- **Search:** Ctrl+K or ⌘K opens [pages and commands](src/client/search.js), and works with the keyboard alone.
- **Security:** the build writes a policy that allows only the scripts and styles of these pages, by their hash, and the visit counter of Cloudflare.

## Build

Needs Node.js 22.12 or newer.

```sh
npm ci
npm start        # http://localhost:8788
npm run build    # writes dist/
```

## Tests

```sh
npm test                 # needs Chrome
npm run test:published   # needs uv and Rust
```

`npm test` opens the pages in Chrome and fails if any of this is not true:

- axe finds nothing on any page, in both themes, on a phone, with more contrast and with the colours of the system.
- Everything fits a screen of 320 pixels, and still does with more space between letters or text of double size.
- Every control can be reached with the keyboard, with a visible focus.
- All movement ends within five seconds, and there is none if the visitor asked for less.
- Each page is smaller than 14 KB, compressed, and nothing jumps while it loads.
- The tests reach every line and branch of the code, and every style.

`npm run test:published` runs the code of the guides with the published packages, and compares the numbers on the pages with their sources.

axe finds only a part of the possible problems. If something on the site does not work for you, please [open an issue](https://github.com/nullptrerror/nxf.ai/issues).

## Publishing

Cloudflare Pages builds each commit on `main` with `npm run build` and serves `dist/`. Three settings of the domain change pages on their way out, and tests on your own computer do not show that:

- **Email Address Obfuscation** takes `pave-core@v1.2.3` for an email address. The [layout](src/layout.mjs) switches it off for the content with a comment.
- **JavaScript detections** adds a script that the policy blocks, which shows as an error in the console. It is off, and so is Bot fight mode, which comes with it. The dashboard of the free plan has no switch for it, but the API has: `enable_js` in the zone's `bot_management`.
- **Bot Preference Sync** puts its own rules above those in `robots.txt`. It is off.

## Licence

[MPL-2.0](LICENSE)
