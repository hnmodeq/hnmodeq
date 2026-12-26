# gallery-new — Thibaut Foussard clone (study)

A **static recreation** of [thibautfoussard.com](https://thibautfoussard.com/)
(Thibaut Foussard — Creative Developer), placed in this repo at `gallery-new/`.

## Why a recreation and not a byte-for-byte clone?
The sandbox cannot reach `thibautfoussard.com` directly (only GitHub, npm and
PyPI are whitelisted for outbound traffic), and the page is a WebGL/Three.js
build whose source and binary assets can't be downloaded here. This folder
instead reproduces, by hand, the site's **real content, layout and aesthetic**:

Rechecked against the live site (hero screenshots + DOM): near-black canvas,
tiny uppercase header meta with a `/` mark and underlined ABOUT, huge tight
grotesque THIBAUT / FOUSSARD title, a blurred mouse-reactive WebGL form
behind it, SCROLL DOWN + vertical progress line, Works as a typographic
list (`YYYY | MM` meta), and About as a full-screen panel.

Implemented motions/details:

- Curtain preloader counting 0 → 100 (tied to the real `/api/gallery` fetch),
  then a letter-by-letter masked hero intro
- Raw WebGL (no dependencies): FBM noise field with domain warping,
  cursor swirl + velocity, chromatic fringe, sparkle, vignette, grain;
  paused off-screen, disabled under `prefers-reduced-motion`
- Hero title letters react to cursor proximity (wave + tilt)
- **Works** list filled with hnmodeq's real Vercel Blob videos
  (`1.mp4` … `106.mp4`): hovering a row shows a floating video preview
  that lerps after the cursor and tilts with velocity; clicking opens
  the modal player (prev/next, arrow keys, counter, Esc to close)
- About full-screen panel (slide-up, staggered content), custom cursor
  with a PLAY state, magnetic header links, film-grain overlay,
  staggered scroll reveals, hero parallax + scroll-progress dot
- On touch devices rows show poster thumbnails instead of the hover preview

Live at **https://hnmodeq.ir/gallery-new/** (also linked from the
hnmodeq.ir homepage nav and Works section; `/new-gallery` redirects there).

## Files
- `index.html` — preloader, hero, works list shell, about panel, player
- `styles.css` — typographic system, cursor, grain, panel/player motion
- `main.js` — WebGL shader, cursor/preview physics, data loading
  (`/api/gallery` with Blob fallback) and all interactions

## Run it
Open `index.html` directly, or serve the folder:

```bash
cd gallery-new
python3 -m http.server 8080
# visit http://localhost:8080
```

The portrait image is hot-linked from the live site
(`https://thibautfoussard.com/images/portrait.jpg`); it loads when online.
To make the clone fully self-contained, download that image into this folder
and point the `<img src>` at the local copy.

> Original content &copy; Thibaut Foussard. This is an unofficial study clone.
