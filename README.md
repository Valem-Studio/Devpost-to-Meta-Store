# Devpost to Store Kit

A free web tool that turns a Devpost project page into a Meta Horizon Store starter folder.

**What you get (one ZIP):**
- `text/`: app name (40 max), short description (500 max), long description (1,500 max), search keywords, and your original Devpost story.
- `screenshots/`: up to 5 screenshots at 2560x1440, with warnings for upscaled, too small, not 16:9, or near-duplicate images.
- `covers/`: drafts for every Store size (hero 3000x900, landscape 2560x1440, square 1440x1440, portrait 1008x1440, mini 1080x360, icon 512x512, trailer cover 2560x1440).
- `trailer/`: your Devpost video link and the Store trailer rules.
- `report.md`: what passes, what to check by eye, and what Devpost doesn't have (trailer, category, specs, privacy policy, IARC rating).

Everything runs in the visitor's browser. Nothing is uploaded or stored on a server.

## How people use it

1. Paste their Devpost link (`https://devpost.com/software/...`).
2. Bring the page in, one of three ways:
   - **Bookmark (one click):** drag the yellow "Send to Store Kit" button to the bookmarks bar once, open the Devpost page, click the bookmark.
   - **Paste:** on the Devpost page press Ctrl+U, then Ctrl+A, Ctrl+C, and paste into the tool.
   - **Drop:** save the Devpost page (Ctrl+S) and drop the `.html` file on step 1.
3. Edit the text, add 5 screenshots, adjust the covers, tick the checklist, download the ZIP.

There is also a sample project button (and `#demo` at the end of the URL) to try it without a Devpost page.

## Why it can't work from the link alone

Browsers don't let a website read pages from another website unless that site allows it (this is called CORS). Devpost doesn't allow it, and it refuses automated requests from servers (they get "403 Forbidden"). So a page on GitHub Pages can't download a Devpost page by itself, and a server that fetched it for you would be working around Devpost's bot protection. The bookmark and the paste option read the page from the visitor's own browser, where they are already looking at it. That's the closest to "paste a link" that works reliably and respects Devpost.

Devpost's image server has the same limit: the tool can show gallery images but can't edit them. Visitors save the images and drop them in, or you can turn on the optional image helper below so they load in one click.

## Put it online for free with GitHub Pages (about 10 minutes, no coding)

1. Create a free account at https://github.com (skip if you have one).
2. Click **+** (top right) > **New repository**. Name it `devpost-to-store-kit`, set it to **Public**, click **Create repository**.
3. On the new repository page, click **uploading an existing file**. Drag in everything from this folder: `index.html`, `app.js`, `zip.js`, `config.js`, `styles.css`, `README.md`, and the `worker` folder. Click **Commit changes**.
4. Go to **Settings** > **Pages**. Under "Build and deployment", set **Source** to "Deploy from a branch", **Branch** to `main` and `/ (root)`. Click **Save**.
5. Wait one or two minutes and refresh. GitHub shows your address: `https://YOUR-USERNAME.github.io/devpost-to-store-kit/`.
6. Open it, click "Try it with a sample project" to check it works, then share the link.

The bookmark button builds itself from the page address, so it points to your site automatically.

**To update it later:** open the file on GitHub, click the pencil icon, edit, **Commit changes**. The site updates within a minute or two.

**Own domain (optional):** Settings > Pages > Custom domain.

## Optional: load Devpost images in one click (free Cloudflare Worker)

Without this, visitors save their Devpost images and drop them in. With it, a "Load these images" button appears.

1. Create a free account at https://dash.cloudflare.com.
2. **Workers & Pages** > **Create** > **Create Worker**. Name it `store-kit-images`, click **Deploy**.
3. Click **Edit code**, replace everything with the content of `worker/image-proxy.js`, click **Deploy**.
4. Copy the Worker address (like `https://store-kit-images.YOUR-NAME.workers.dev`).
5. In `config.js`, set `IMAGE_PROXY: 'https://store-kit-images.YOUR-NAME.workers.dev'` and commit.

The Worker only accepts images from Devpost's image server, so nobody can use it to fetch other sites. It never fetches Devpost pages. The free plan allows 100,000 requests per day.

This part was written but not tested on a live Cloudflare account yet: try it once with your own project.

## Test it on your computer

Any local web server works, for example with Python installed: `python -m http.server 8000` in this folder, then open http://localhost:8000. Opening `index.html` directly as a file mostly works, but the bookmark needs a real web address.

## When Meta changes the specs

All Store numbers are at the top of `app.js`: `LIMITS` (text lengths), `SHOT_W` / `SHOT_H` (screenshots), `COVERS` (cover sizes and approximate safe areas), and `CHECKS` (the checklist). Sources:
- Asset guidelines: https://developers.meta.com/horizon/resources/asset-guidelines
- App metadata: https://developers.meta.com/horizon/resources/publish-app-metadata
- Pre-launch listings: https://developers.meta.com/horizon/resources/pre-launch-listings
- Release channels: https://developers.meta.com/horizon/resources/publish-release-channels-add-users

The cover safe areas in the tool are approximations. Meta's exact ones are in the bleed templates: https://ocul.us/storetemplates

## Limits to know

- The text is drafted with simple rules (no AI): it takes the tagline and "What it does", adds your inspiration and "What's next", and drops sentences about the competition. People should still edit it. The "Copy a prompt for your AI assistant" button helps with that.
- Covers are drafts. People should check every cover against Meta's rules before submitting, or use the Developer Dashboard's crop and "Expand with AI" tools.
- Upscaled 1920x1080 images pass the size check but are not as sharp as real 2560x1440 captures.
- PNG files are exported as 32-bit. Meta accepts them and ignores the alpha channel except for the logo.

Community tool, not an official Meta or Devpost product.
