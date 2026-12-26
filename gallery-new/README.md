# gallery-new — Thibaut Foussard clone (study)

A **static recreation** of [thibautfoussard.com](https://thibautfoussard.com/)
(Thibaut Foussard — Creative Developer), placed in this repo at `gallery-new/`.

## Why a recreation and not a byte-for-byte clone?
The sandbox cannot reach `thibautfoussard.com` directly (only GitHub, npm and
PyPI are whitelisted for outbound traffic), and the page is a WebGL/Three.js
build whose source and binary assets can't be downloaded here. This folder
instead reproduces, by hand, the site's **real content, layout and aesthetic**:

- Hero with the "THIBAUT FOUSSARD" wordmark and intro copy
- A horizontal **Works** slider filled with hnmodeq's real Vercel Blob videos
  (`1.mp4` … `106.mp4`) instead of placeholder images
- Clicking any video card opens a simple modal player and plays the video;
  hovering a card plays a muted preview
- The **About** bio and the real contact / social links
- A dependency-free animated particle-network background that evokes the
  creative-developer feel of the original (no Three.js required to run it)

## Files
- `index.html` — markup, slider shell and modal player
- `styles.css` — dark, minimal, typographic styling + player modal
- `main.js` — loads `/api/gallery` when available, falls back to the current
  Blob URLs, builds the slider, and wires up the click-to-play player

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
