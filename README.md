# Devpost to Store Kit

Live: https://valem-studio.github.io/Devpost-to-Meta-Store/

A free web tool that turns a Devpost project page into a Meta Horizon Store starter folder.

## How to use it

1. Open your project page on Devpost.
2. Press Ctrl+U (Mac: Option+Cmd+U) to see the page source, then Ctrl+A and Ctrl+C.
3. Paste it into the tool.
4. Edit your Store text, pick 5 screenshots, pick one image for your covers (with your app name on it, or no text).
5. Download the ZIP.

**What's in the ZIP:**
- `text/`: app name (40 max), short description (500 max), long description (1,500 max), search keywords, and your original Devpost story.
- `screenshots/`: your 5 screenshots at 2560x1440, in the order you picked them.
- `covers/`: hero 3000x900, landscape 2560x1440, square 1440x1440, portrait 1008x1440, mini 1080x360, icon 512x512, trailer cover 2560x1440.
- `trailer/`: your Devpost video link and the Store trailer rules.
- `report.md`: what passes, what to check by eye, and what Devpost doesn't have (trailer, category, specs, privacy policy, IARC rating).

## How it works

Everything runs in the visitor's browser. Two things go over the network:
- **Google Fonts**, for the page and the cover title.
- **Devpost gallery images**, loaded through [wsrv.nl](https://wsrv.nl), a free, open-source image service. Devpost's image server doesn't let other websites edit its images (no CORS header), so the tool can't turn them into 2560x1440 files directly. wsrv.nl fetches the public image and adds that permission.

To use your own image helper instead of wsrv.nl, deploy `worker/image-proxy.js` as a free Cloudflare Worker and put its address in `config.js` (`IMAGE_PROXY`).

**Why paste the page source and not just the link?** Browsers don't let one website read another website's pages unless that site allows it, and Devpost doesn't. Devpost also refuses automated requests from servers. Pasting the source uses the page the visitor already has open.

## Update the live site

Edit the files in this folder, then in GitHub Desktop: write a summary, **Commit to main**, then **Push origin**. GitHub Pages updates within a minute or two.

If you changed `app.js`, `styles.css`, `zip.js` or `config.js`, also raise the `?v=` number on their lines in `index.html` (for example `app.js?v=3` to `app.js?v=4`). GitHub Pages lets browsers reuse a file for 10 minutes, and without a new number a visitor could get the new page with an old script, which breaks it.

## When Meta changes the specs

All Store numbers are at the top of `app.js`: `LIMITS` (text lengths), `SHOT_W` / `SHOT_H` (screenshots), `COVERS` (cover sizes and where the title goes) and `CHECKS` (the list of what Devpost doesn't have). Sources:
- Asset guidelines: https://developers.meta.com/horizon/resources/asset-guidelines
- App metadata: https://developers.meta.com/horizon/resources/publish-app-metadata
- Pre-launch listings: https://developers.meta.com/horizon/resources/pre-launch-listings
- Release channels: https://developers.meta.com/horizon/resources/publish-release-channels-add-users

The title area on the covers is an approximation of Meta's safe area. The exact one is in Meta's bleed templates: https://ocul.us/storetemplates

## Limits to know

- The text is drafted with simple rules (no AI): tagline and "What it does", plus inspiration and "What's next", without sentences about the competition. People should still edit it.
- Covers are drafts: check them against Meta's rules, or use the Developer Dashboard's crop and "Expand with AI" tools.
- Devpost images are usually 1920x1080. They are upscaled to 2560x1440, which passes the size check but is less sharp than a real capture.
- Opening the page with `#demo` at the end of the address loads a sample project (handy for screenshots).

Community tool, not an official Meta or Devpost product.
