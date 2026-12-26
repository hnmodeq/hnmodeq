# gallery-new — Thibaut Foussard clone (study)

A **static recreation** of [thibautfoussard.com](https://thibautfoussard.com/)
(Thibaut Foussard — Creative Developer), placed in this repo at `gallery-new/`,
filled with hnmodeq's real Blob videos (`1.mp4` … `106.mp4` via `/api/gallery`;
clicking a row opens the modal player — the hnmodeq adaptation of the source's
"See project").

Live at **https://hnmodeq.ir/gallery-new/** (linked from the homepage nav and
Works section; `/new-gallery` redirects there). Guarded by
`tests/gallery-new.test.cjs` (`npm test`).

## Fidelity — measured, not guessed

The previous attempt *looked* similar at a glance but diverged in almost every
measurement. This version was rebuilt against the live site's hero screenshot
(CSSDesignAwards capture, 1068×646) measured pixel-by-pixel:

| Element | Source measurement | Here |
| --- | --- | --- |
| Hero inset (title, paragraph, SCROLL DOWN, header meta col 1) | left edge 8.3%W | `--inset: 8.3vw` |
| Header (`/` mark, ABOUT) | `/` at 2.4%W, ABOUT right edge 96.6%W, text top ~5.7%H | `--head-pad: 2.6vw`, top `5vh` |
| Header meta columns | CREATIVE DEVELOPER at 8.3%W, PORTFOLIO at 16.5%W | slash margin pushes col 1 onto `--inset`, `2vw` gap |
| Title | THIBAUT/FOUSSARD left 8.3%W, FOUSSARD right edge 70.7%W, top 27.9%H, line-to-line 17.0%H, medium weight | 500 weight, `min(12.3vw, 22vh)`, `-0.045em`, `line-height: 0.82` (screenshot-verified: 8.3% → 71.4%, 27.5%H → 61.5%H) |
| Paragraph | 4 lines, top 65.3%H, width ≈42%W at capture size | `min(530px, 78vw)`, 11.5px, `1.45` — same 4 lines, near-identical breaks |
| SCROLL DOWN | baseline ~94.4%H at the hero inset | `bottom: 5.2vh` at `--inset` |
| Progress line | x 91.2%W, 63.6%H → 94.4%H (30.8%H tall), dot at bottom | right `inset+6px`, `height: 30.8vh`, dot starts at 100% |
| Background | #232323-ish radial pool → #101010 corners, fine grain | shader-painted pool + CSS grain (was flat `#0a0a0a`) |
| The form | one soft, blurred, monochrome silver twisted ribbon behind the title, tips at ~21%H and ~95%H | WebGL metaball tube along a bent spine, dark liquid-metal shading with silver reflection bands (see below) |
| Works | plain "Works" heading; name left, `YYYY | MM` right; floating preview follows the cursor | exactly that — the old count `(106)`, hint text, row indexes, file sizes, arrows and border rules were invented and are **gone** |
| Cursor | DOM carries a bare `HOLD` label | HOLD state on the form (hold-and-drag twists it), PLAY on works rows |
| Preloader | DOM carries a bare `100` counter | bare counter, bottom-right, time-based (the old per-frame easing could hang for seconds) |

Removed as inventions: the big "Loading experience" preloader, the
`hnmodeq.ir ↗` header link, the huge contact footer with Thibaut's email
(the email lives in About, as in the source), and the rainbow sparkle-ring /
glass-orb WebGL hero.

## The hero form

The source renders a Three.js object we cannot download or inspect (no direct
egress to the site from the build sandbox), so the form is modelled in raw
WebGL as a **metaball tube**: 28 soft kernels along a bent, slowly swaying
spine, radius tapering at the tips and pinching where the ribbon twists
edge-on, plus a thinner forked wisp near the top. Shading is dark liquid
metal — near-black with warped silver reflection bands. Margins: it advances
with the cursor, wobbles with cursor velocity, twists while you hold-drag
(the HOLD cursor), and fades out as you scroll to Works (fixed canvas, one
final faded frame is painted so it never freezes as a ghost behind the list).
On portrait screens the tube's length/radius are aspect-compensated so it
keeps its proportions instead of thinning to a sliver. DPR is capped at 1.25
(the form is blurred; full DPR buys nothing).

Honest remaining differences: the source form is a true 3D twisted object with
marble-like internal detail — ours is a 2.5D ribbon approximation in the same
position, palette and blur, but its internal pattern differs in detail and
changes pose as it slowly rotates. Works rows are titled "Video 01…106"
because the Blob filenames are numeric; `YYYY | MM` comes from each file's
upload date.

## Files

- `index.html` — preloader counter, header, hero, works shell, About panel, player
- `styles.css` — measured typographic/layout system above
- `main.js` — WebGL metaball shader, time-based preloader, HOLD-drag,
  cursor/preview physics, `/api/gallery` loading (with Blob fallback), player
- `portrait.jpg` — Thibaut's portrait from the source site, stored locally
  (previously hot-linked; copy is byte-identical content at display size)

## Run it

```bash
cd gallery-new
python3 -m http.server 8080
# visit http://localhost:8080
```

(or from the repo root, `npm run dev` serves the whole site, including real
`/api/gallery` data when a Blob token is configured.)

> Original design, text and portrait © Thibaut Foussard. Unofficial study clone.
