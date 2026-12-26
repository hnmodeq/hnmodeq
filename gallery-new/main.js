/* =========================================================
   Thibaut Foussard — thibautfoussard.com recreation (study)

   Dependency-free interaction layer rebuilt to match the
   source's measured layout (see styles.css header):
   - Bare-counter preloader, time-based (the old version eased
     per-rAF toward 88% and could hang for seconds on slow
     frames / hidden tabs). Finishes in ~1.1s, hard cap 3.4s.
   - Raw WebGL hero background: ONE soft, blurred, monochrome
     twisted ribbon behind the title (the previous shader drew
     a rainbow sparkle ring + a glass orb — neither exists in
     the source). The form sways with the cursor, gains wobble
     from cursor velocity, can be twisted by hold-and-drag
     (the source cursor reads HOLD), and fades out on scroll.
     Paused once the hero has scrolled away.
   - Hero letters react to cursor proximity (per-letter wave).
   - Works as a typographic list (name left, "YYYY | MM" right)
     with a floating preview that lerps after the cursor and
     tilts with velocity. Click opens the modal player
     (prev/next, keyboard, counter) — the hnmodeq adaptation
     of the source's "See project".
   - About full-screen panel, custom cursor (HOLD / PLAY states),
     magnetic header links, staggered scroll reveals.

   Videos: hnmodeq's real Vercel Blob files (1.mp4 .. 106.mp4
   via /api/gallery), with a built-in fallback list.
   ========================================================= */

(function () {
  "use strict";

  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const pad = (n) => (n == null ? "" : String(n).padStart(2, "0"));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (fine && !reduced) document.documentElement.classList.add("has-cursor");

  /* ================= video data ================= */
  const BLOB_BASE = "https://sh2qmilzywu6ahqf.public.blob.vercel-storage.com/";
  const FALLBACK_VIDEOS = Array.from({ length: 106 }, (_, i) => {
    const name = `${i + 1}.mp4`;
    return {
      title: `Video ${pad(i + 1)}`,
      url: `${BLOB_BASE}${name}`,
      poster: `https://hnmodeq.ir/api/gallery?poster=${encodeURIComponent(name)}`,
      date: "",
      size: 0,
    };
  });

  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return `${d.getUTCFullYear()} | ${pad(d.getUTCMonth() + 1)}`;
  }

  async function fetchVideoList(url, options) {
    const res = await fetch(url, options);
    if (!res.ok) throw new Error("bad status");
    const data = await res.json(); // throws on HTML (preview server)
    const list = (data.videos || [])
      .filter((v) => v && v.url && /\.mp4$/i.test(v.pathname || v.url))
      .slice()
      .sort((a, b) => {
        const an = parseInt(String(a.pathname || a.url).match(/^(\d+)/)?.[1] || "", 10);
        const bn = parseInt(String(b.pathname || b.url).match(/^(\d+)/)?.[1] || "", 10);
        if (Number.isFinite(an) && Number.isFinite(bn)) return an - bn;
        return String(a.pathname || a.url).localeCompare(String(b.pathname || b.url));
      })
      .map((v, i) => ({
        title: `Video ${pad(i + 1)}`,
        url: v.url,
        poster: (data.posters && data.posters[v.pathname]) || "",
        date: fmtDate(v.uploadedAt),
      }));
    if (!list.length) throw new Error("empty");
    return list;
  }

  async function loadVideos() {
    const attempts = [
      ["/api/gallery", { credentials: "same-origin" }],
      ["https://hnmodeq.ir/api/gallery", {}],
    ];
    for (const [url, options] of attempts) {
      try {
        return await fetchVideoList(url, options);
      } catch (e) { /* next source */ }
    }
    return FALLBACK_VIDEOS;
  }

  /* ================= split letters ================= */
  function splitLetters(el, baseDelay) {
    const text = el.textContent;
    el.textContent = "";
    el.setAttribute("aria-hidden", "true");
    const wraps = [];
    text.split("").forEach((ch, i) => {
      const wrap = document.createElement("span");
      wrap.className = "ch-wrap";
      const inner = document.createElement("span");
      inner.className = "ch";
      inner.style.setProperty("--d", `${baseDelay + i * 0.045}s`);
      inner.textContent = ch === " " ? "\u00A0" : ch;
      wrap.appendChild(inner);
      el.appendChild(wrap);
      wraps.push(wrap);
    });
    return wraps;
  }

  const heroWraps = [];
  $$("[data-split]").forEach((el, idx) => {
    const base = el.closest(".hero-title") ? idx * 0.3 : 1.0;
    heroWraps.push(...splitLetters(el, base));
  });
  const h1 = $(".hero-title");
  if (h1) h1.setAttribute("aria-label", "Thibaut Foussard");

  /* ================= preloader (time-based) ================= */
  const preloader = $("#preloader");
  const preNum = $("#preloader-number");
  let preDone = false;
  let dataReady = false;
  const bootStart = performance.now();

  function finishPreload() {
    if (preDone) return;
    preDone = true;
    if (preNum) preNum.textContent = "100";
    document.body.classList.add("is-loaded");
    if (preloader) {
      preloader.classList.add("done");
      setTimeout(() => { preloader.style.display = "none"; }, 1200);
    }
  }

  function preTick(now) {
    if (preDone) return;
    const e = now - bootStart;
    let p = e / 1150; // reaches 100 in ~1.15s once data is in
    if (!dataReady && e < 2400) p = Math.min(p, 0.88);
    p = clamp(p, 0, 1);
    if (preNum) {
      const v = Math.floor(p * 100);
      preNum.textContent = v >= 100 ? "100" : pad(v);
    }
    if (p >= 1) { finishPreload(); return; }
    requestAnimationFrame(preTick);
  }
  if (reduced) {
    setTimeout(finishPreload, 60);
  } else {
    requestAnimationFrame(preTick);
    // hard fail-safe: never trap the visitor behind the loader
    setTimeout(finishPreload, 3400);
  }

  /* ================= works list ================= */
  const listEl = $("#work-list");
  const emptyEl = $("#works-empty");
  const floatBox = $("#float-preview");
  const floatVideo = $("#float-video");
  let videos = [];
  let currentIndex = -1;

  function buildRows(list) {
    videos = list;
    $("#player-total").textContent = pad(list.length);
    emptyEl.hidden = true;
    listEl.innerHTML = "";

    const rowObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("inview");
            rowObserver.unobserve(e.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );

    list.forEach((v, i) => {
      const li = document.createElement("li");
      li.innerHTML = `
        <button class="work-row" type="button" data-index="${i}" aria-label="Play ${v.title}">
          <span class="work-name">${v.title}</span>
          ${v.date ? `<span class="work-meta">${v.date}</span>` : ""}
        </button>`;
      listEl.appendChild(li);
      const row = li.querySelector(".work-row");
      row.style.setProperty("--d", `${(i % 8) * 0.05}s`);
      rowObserver.observe(row);

      row.addEventListener("click", () => openPlayer(i));
      if (fine && !reduced) {
        row.addEventListener("mouseenter", () => showPreview(i));
      }
    });

    if (fine && !reduced && listEl) {
      listEl.addEventListener("mouseleave", hidePreview);
    }
  }

  /* ================= floating preview ================= */
  const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  const previewPos = { x: mouse.x, y: mouse.y };
  let previewOn = false;
  let previewShownFor = -1;

  function showPreview(i) {
    if (!videos[i]) return;
    previewOn = true;
    floatBox.classList.add("is-on");
    setCursor("play", "PLAY");
    if (previewShownFor === i) return;
    previewShownFor = i;
    const v = videos[i];
    floatVideo.pause();
    if (v.poster) floatVideo.poster = v.poster;
    if (floatVideo.dataset.for !== v.url) {
      floatVideo.dataset.for = v.url;
      floatVideo.src = v.url;
      floatVideo.load();
    }
    floatVideo.play().catch(() => {});
  }
  function hidePreview() {
    previewOn = false;
    previewShownFor = -1;
    floatBox.classList.remove("is-on");
    floatVideo.pause();
    if (document.body.dataset.cursor === "play") setCursorFromMouse();
  }

  /* ================= modal player ================= */
  const player = $("#player");
  const playerVideo = $("#player-video");
  const playerTitle = $("#player-title");
  const playerDate = $("#player-date");
  const playerIndexEl = $("#player-index");
  let lastFocus = null;

  function renderPlayer(i) {
    const v = videos[i];
    if (!v) return;
    currentIndex = i;
    playerIndexEl.textContent = pad(i + 1);
    playerTitle.textContent = v.title;
    playerDate.textContent = v.date;
    playerVideo.poster = v.poster || "";
    if (playerVideo.dataset.for !== v.url) {
      playerVideo.dataset.for = v.url;
      playerVideo.src = v.url;
    }
    playerVideo.play().catch(() => {});
  }
  function openPlayer(i) {
    if (!videos[i]) return;
    lastFocus = document.activeElement;
    hidePreview();
    player.hidden = false;
    document.body.classList.add("no-scroll");
    renderPlayer(i);
    const closeBtn = $(".player-close", player);
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }
  function closePlayer() {
    playerVideo.pause();
    playerVideo.removeAttribute("src");
    delete playerVideo.dataset.for;
    playerVideo.load();
    player.hidden = true;
    document.body.classList.remove("no-scroll");
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function stepPlayer(dir) {
    if (!videos.length) return;
    const next = (currentIndex + dir + videos.length) % videos.length;
    renderPlayer(next);
  }
  $("#player-prev").addEventListener("click", () => stepPlayer(-1));
  $("#player-next").addEventListener("click", () => stepPlayer(1));
  $$("[data-close]", player).forEach((el) =>
    el.addEventListener("click", closePlayer)
  );

  /* ================= about panel ================= */
  const aboutPanel = $("#about-panel");
  const aboutOpen = $("#about-open");
  function openAbout() {
    aboutPanel.classList.add("open");
    aboutPanel.setAttribute("aria-hidden", "false");
    document.body.classList.add("no-scroll");
    $("#about-close").focus({ preventScroll: true });
  }
  function closeAbout() {
    aboutPanel.classList.remove("open");
    aboutPanel.setAttribute("aria-hidden", "true");
    document.body.classList.remove("no-scroll");
    aboutOpen.focus({ preventScroll: true });
  }
  aboutOpen.addEventListener("click", openAbout);
  $("#about-close").addEventListener("click", closeAbout);

  document.addEventListener("keydown", (e) => {
    if (!player.hidden) {
      if (e.key === "Escape") closePlayer();
      else if (e.key === "ArrowRight") stepPlayer(1);
      else if (e.key === "ArrowLeft") stepPlayer(-1);
      return;
    }
    if (aboutPanel.classList.contains("open") && e.key === "Escape") closeAbout();
  });

  /* ================= scroll cue ================= */
  $("#scroll-cue").addEventListener("click", () => {
    $("#works").scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  });

  /* ================= reveals ================= */
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("is-visible");
          revealObserver.unobserve(e.target);
        }
      });
    },
    { threshold: 0.18 }
  );
  $$(".reveal, .reveal-line").forEach((el) => revealObserver.observe(el));

  /* ================= WebGL: blurred twisted ribbon ================= */
  const glCanvas = $("#gl");
  let gl = null, glUniforms = null;
  let glMouse = { x: 0, y: 0 }, glMouseTarget = { x: 0, y: 0 }, glVel = 0;
  let dragAngle = 0, dragCur = 0;
  let holdCur = 0, holdTarget = 0;

  function initGL() {
    try { gl = glCanvas.getContext("webgl", { antialias: false, alpha: false }); } catch (e) { gl = null; }
    if (!gl) return;
    const vs = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
    const fs = `
      precision highp float;
      uniform vec2 u_res;
      uniform float u_time;
      uniform vec2 u_mouse;
      uniform float u_vel;
      uniform float u_drag;
      uniform float u_hold;
      uniform float u_scroll;

      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x),
                   mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
      }
      float fbm(vec2 p){
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++){ v += a * noise(p); p = p * 2.03 + vec2(11.7, 7.3); a *= 0.5; }
        return v;
      }

      // Spine of the form, as a function of the vertical parameter s
      // (0 = bottom tip, ~0.82 = top tip). Gentle S-curve, ends stay
      // slightly off-centre like the source form.
      float spineX(float s, float t){
        float u01 = clamp((s - 0.13) / 0.57, 0.0, 1.0);
        float env = pow(max(sin(u01 * 3.14159), 0.0), 0.7);
        float cx = 0.488
          + 0.032 * sin(s * 4.6 - 1.1) * (0.35 + 0.65 * env)
          + 0.013 * sin(s * 6.2 - t * 0.16) * env
          + 0.020 * u_mouse.x * env
          + 0.010 * u_vel * sin(s * 13.0 - t * 1.7) * env;
        return cx;
      }

      // The form itself: a metaball tube along the spine. Overlapping
      // soft kernels with a radius that tapers at the tips, pinches
      // where the ribbon twists edge-on, and wobbles irregularly.
      // That gives the organic, concave-waisted silhouette of the
      // source's blurred liquid form — unlike the hard diamond the
      // direct spine-distance version produced. A second, thinner
      // branch of blobs forks off near the top.
      void main(){
        vec2 suv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / u_res.y;
        float t = u_time;

        // background: soft radial pool, dark corners (source ~#232323)
        vec2 bgc = (suv - vec2(0.5, 0.54)) * vec2(aspect, 1.0);
        float pool = smoothstep(1.25, 0.12, length(bgc));
        vec3 col = mix(vec3(0.058), vec3(0.145), pool);
        float fade = 1.0 - u_scroll;

        // metaball field in aspect-corrected coordinates. On portrait
        // screens the q-space radius must not shrink with aspect (the
        // blobs would stop overlapping and the tube thins to a sliver)
        // and the form's length shortens, keeping its proportions.
        float aspF = clamp(aspect, 0.75, 1.78);
        float lenF = clamp(aspect / 1.4, 0.62, 1.0);
        float sBot = 0.415 - 0.285 * lenF;
        float sTop = sBot + 0.57 * lenF;
        vec2 q = vec2(suv.x * aspect, suv.y + u_scroll * 0.14);
        float field = 0.0;
        for (int i = 0; i < 28; i++){
          float u = float(i) / 27.0;
          float si = mix(sBot, sTop, u);
          float phiI = si * 24.0 - t * 0.30 + u_drag * 2.4;
          float taper = pow(max(sin(u * 3.14159), 0.0), 0.5);
          float r = 0.066 * aspF
            * (0.25 + 0.75 * taper)
            * (0.62 + 0.38 * abs(cos(phiI)))
            * (0.80 + 0.35 * noise(vec2(1.7, u * 5.0 - t * 0.02)))
            * (1.0 + u_hold * 0.10);
          vec2 pi = vec2(spineX(si, t) * aspect, si);
          vec2 dv = q - pi;
          float d2 = dot(dv, dv);
          float rr = r * r;
          if (d2 < rr * 9.0) field += rr / (d2 + rr * 0.45);
          // forked wisp near the top
          if (u > 0.52) {
            float fu = (u - 0.52) / 0.48;
            vec2 p2 = vec2((spineX(si, t) + 0.02 + 0.05 * fu) * aspect, si + 0.015);
            vec2 dv2 = q - p2;
            float d22 = dot(dv2, dv2);
            float r2 = r * 0.38 * (1.0 - fu * 0.50);
            float rr2 = r2 * r2;
            if (d22 < rr2 * 9.0) field += 0.65 * rr2 / (d22 + rr2 * 0.45);
          }
        }
        float alpha = smoothstep(2.0, 3.4, field) * fade;

        // shading by approximate spine parameter of this pixel
        float s = clamp(suv.y + u_scroll * 0.14, sBot, sTop);
        float u01 = clamp((s - sBot) / (0.57 * lenF), 0.0, 1.0);
        float halfW = 0.066 * (0.25 + 0.75 * pow(max(sin(u01 * 3.14159), 0.0), 0.5));
        float uCoord = clamp((suv.x - spineX(s, t)) / max(halfW, 0.0001), -1.6, 1.6);
        float phi = s * 24.0 - t * 0.30 + u_drag * 2.4
          + u_mouse.x * 0.9 * sin(u01 * 3.14159)
          + u_vel * 0.7 * sin(s * 9.0 - t * 0.8)
          + u_hold * 0.9 * sin(s * 7.0);

        // dark liquid metal: silver reflection bands, warped by a
        // large-scale blotch field so they flow irregularly
        float warp = fbm(vec2(suv.x * 3.0, suv.y * 3.0 - t * 0.02));
        float band = cos(phi + uCoord * 1.15 + (warp - 0.5) * 3.4);
        float refl = pow(clamp(band * 0.5 + 0.5, 0.0, 1.0), 1.4);
        float streak = fbm(vec2(suv.x * 22.0, suv.y * 6.0 - t * 0.03));
        vec3 formCol = mix(vec3(0.040), vec3(0.60), refl * (0.45 + 0.55 * streak));
        formCol *= 0.70 + 0.45 * warp;
        formCol += vec3(0.05) * pow(clamp(abs(uCoord), 0.0, 1.0), 2.0) * (0.4 + 0.6 * streak);
        formCol += vec3(0.10) * smoothstep(0.68, 0.92, streak) * pow(refl, 2.0);
        formCol = clamp(formCol, 0.035, 0.60);

        // faint halo spread (out-of-focus), then the form itself
        col += vec3(0.012) * smoothstep(0.4, 2.2, field) * (1.0 - alpha) * fade;
        col = mix(col, formCol, alpha * 0.92);

        // vignette + fine grain
        col *= 1.0 - 0.22 * smoothstep(0.55, 1.45, length(bgc));
        col += (hash(gl_FragCoord.xy + fract(t) * 17.0) - 0.5) * 0.018;
        gl_FragColor = vec4(col, 1.0);
      }`;
    function shader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    }
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn("WebGL program failed to link:", gl.getProgramInfoLog(program));
      gl = null;
      return;
    }
    gl.useProgram(program);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    glUniforms = {
      res: gl.getUniformLocation(program, "u_res"),
      time: gl.getUniformLocation(program, "u_time"),
      mouse: gl.getUniformLocation(program, "u_mouse"),
      vel: gl.getUniformLocation(program, "u_vel"),
      drag: gl.getUniformLocation(program, "u_drag"),
      hold: gl.getUniformLocation(program, "u_hold"),
      scroll: gl.getUniformLocation(program, "u_scroll"),
    };
    resizeGL();
  }
  function resizeGL() {
    if (!gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25); // form is blurred; full DPR buys nothing
    const w = Math.max(2, Math.floor(glCanvas.clientWidth * dpr));
    const h = Math.max(2, Math.floor(glCanvas.clientHeight * dpr));
    if (glCanvas.width !== w || glCanvas.height !== h) {
      glCanvas.width = w; glCanvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }
  let glCleared = false;
  function drawGL(now) {
    if (!gl || document.hidden) return;
    if (window.scrollY > innerHeight * 1.05) {
      if (glCleared) return; // already painted the plain faded frame
      glCleared = true;
      // fall through once with u_scroll forced to 1 below, so the
      // fixed canvas does not freeze a ghost of the form behind
      // the Works list (scroll jump can skip the fade frames)
      drawGLFrame(now, 1);
      return;
    }
    glCleared = false;
    drawGLFrame(now, clamp(window.scrollY / (innerHeight * 0.85), 0, 1));
  }
  function drawGLFrame(now, scrollFade) {
    resizeGL();
    glMouse.x = lerp(glMouse.x, glMouseTarget.x, 0.06);
    glMouse.y = lerp(glMouse.y, glMouseTarget.y, 0.06);
    glVel = lerp(glVel, 0, 0.92);
    dragCur = lerp(dragCur, dragAngle, 0.10);
    holdCur = lerp(holdCur, holdTarget, 0.10);
    gl.uniform2f(glUniforms.res, glCanvas.width, glCanvas.height);
    gl.uniform1f(glUniforms.time, now * 0.001);
    gl.uniform2f(glUniforms.mouse, glMouse.x, glMouse.y);
    gl.uniform1f(glUniforms.vel, glVel);
    gl.uniform1f(glUniforms.drag, dragCur);
    gl.uniform1f(glUniforms.hold, holdCur);
    gl.uniform1f(glUniforms.scroll, scrollFade);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  if (!reduced) {
    initGL();
  } else {
    glCanvas.style.display = "none";
  }

  /* ================= hold-and-drag to twist the form ================= */
  const heroSection = $("#hero");
  let dragging = false;
  let lastDragX = 0;
  if (fine && !reduced) {
    heroSection.addEventListener("pointerdown", (e) => {
      if (e.target.closest("a, button")) return;
      dragging = true;
      lastDragX = e.clientX;
      holdTarget = 1;
    });
    window.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      dragAngle += (e.clientX - lastDragX) * 0.006;
      lastDragX = e.clientX;
    }, { passive: true });
    const endDrag = () => { dragging = false; holdTarget = 0; };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
  }

  /* ================= pointer: cursor, magnetic, preview ================= */
  const dot = $("#cursor-dot");
  const ring = $("#cursor-ring");
  const ringLabel = $("#cursor-label");
  const ringPos = { x: mouse.x, y: mouse.y };
  let lastMouse = { x: mouse.x, y: mouse.y };

  function setCursor(state, label) {
    if (label) ringLabel.textContent = label;
    if (state) document.body.dataset.cursor = state;
    else delete document.body.dataset.cursor;
  }
  function setCursorFromMouse() {
    const el = document.elementFromPoint(mouse.x, mouse.y);
    if (!el) { setCursor(null); return; }
    if (el.closest(".work-row")) setCursor("play", "PLAY");
    else if (el.closest("a, button")) setCursor("link", ringLabel.textContent);
    else if (el.closest(".hero")) setCursor("hold", "HOLD");
    else setCursor(null);
  }

  window.addEventListener("pointermove", (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (dot) dot.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    glMouseTarget.x = (e.clientX / innerWidth) * 2 - 1;
    glMouseTarget.y = 1 - (e.clientY / innerHeight) * 2;
    const dx = e.clientX - lastMouse.x, dy = e.clientY - lastMouse.y;
    glVel = clamp(Math.hypot(dx, dy) / 220, 0, 1.4);
    lastMouse.x = e.clientX; lastMouse.y = e.clientY;
  }, { passive: true });

  // cursor states via delegation (source cursor reads HOLD on the form)
  document.addEventListener("mouseover", (e) => {
    if (!fine || reduced) return;
    if (e.target.closest(".work-row")) {
      setCursor("play", "PLAY");
    } else if (e.target.closest("a, button")) {
      if (document.body.dataset.cursor !== "play") setCursor("link");
    } else if (e.target.closest(".hero")) {
      setCursor("hold", "HOLD");
    } else if (document.body.dataset.cursor === "link" || document.body.dataset.cursor === "hold") {
      delete document.body.dataset.cursor;
    }
  });

  // magnetic header elements
  if (fine && !reduced) {
    $$(".magnetic").forEach((el) => {
      el.addEventListener("mousemove", (e) => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - (r.left + r.width / 2);
        const y = e.clientY - (r.top + r.height / 2);
        el.style.transform = `translate(${x * 0.28}px, ${y * 0.28}px)`;
      });
      el.addEventListener("mouseleave", () => {
        el.style.transform = "";
      });
    });
  }

  /* ================= shared rAF tick ================= */
  const heroInner = $("#hero-inner");
  const progressDot = $("#scroll-progress-dot");
  const heroLetters = h1 ? $$(".ch-wrap", h1) : [];

  function tick(now) {
    // custom cursor ring
    if (fine && !reduced && ring) {
      ringPos.x = lerp(ringPos.x, mouse.x, 0.16);
      ringPos.y = lerp(ringPos.y, mouse.y, 0.16);
      ring.style.transform = `translate(${ringPos.x}px, ${ringPos.y}px) translate(-50%, -50%)`;
    }

    // floating preview follows cursor with velocity tilt
    if (fine && !reduced && floatBox) {
      const vx = mouse.x - previewPos.x;
      previewPos.x = lerp(previewPos.x, mouse.x, 0.11);
      previewPos.y = lerp(previewPos.y, mouse.y, 0.11);
      const rot = clamp(vx * 0.045, -9, 9);
      const speed = clamp(Math.abs(vx) / 380, 0, 0.12);
      const scale = (previewOn ? 1 : 0.85) + speed * (previewOn ? 1 : 0);
      floatBox.style.transform =
        `translate(${previewPos.x}px, ${previewPos.y}px) translate(-50%, -55%) rotate(${rot}deg) scale(${scale})`;
    }

    // hero parallax + fade on scroll (gentler than before)
    const sy = window.scrollY;
    if (heroInner && sy < innerHeight * 1.2) {
      heroInner.style.transform = `translateY(${sy * 0.14}px)`;
      heroInner.style.opacity = String(clamp(1 - sy / (innerHeight * 0.9), 0, 1));
    }
    if (progressDot) {
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? clamp(sy / max, 0, 1) : 0;
      progressDot.style.top = `${(1 - p) * 100}%`;
      progressDot.style.transform = "translate(-50%, -50%)";
    }

    // hero letter wave (after intro finished)
    if (!reduced && fine && preDone && now - bootStart > 1800 && sy < innerHeight) {
      heroLetters.forEach((wrap, i) => {
        const st = waveState[i];
        const r = wrap.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2 - st.y;
        const dx = mouse.x - cx, dy = mouse.y - cy;
        const dist = Math.hypot(dx, dy);
        const fall = clamp(1 - dist / 170, 0, 1);
        st.y = lerp(st.y, -4 * fall * fall, 0.12);
        st.r = lerp(st.r, -2 * fall * (dx >= 0 ? -1 : 1), 0.12);
        wrap.style.transform = `translateY(${st.y}px) rotate(${st.r}deg)`;
      });
    }

    drawGL(now);
    requestAnimationFrame(tick);
  }
  const waveState = heroLetters.map(() => ({ y: 0, r: 0 }));
  requestAnimationFrame(tick);

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeGL, 180);
  });

  /* ================= boot ================= */
  const minWait = (ms) => new Promise((r) => setTimeout(r, ms));
  Promise.all([
    loadVideos(),
    minWait(reduced ? 0 : 700),
  ])
    .then(([list]) => {
      buildRows(list);
      dataReady = true;
    })
    .catch(() => {
      buildRows(FALLBACK_VIDEOS);
      dataReady = true;
    });
})();
