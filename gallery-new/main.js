/* =========================================================
   Thibaut Foussard — thibautfoussard.com recreation (study)

   Awwwards-style interaction layer, dependency-free:
   - Curtain preloader counting 0 -> 100 (tied to the real
     /api/gallery fetch), then a letter-split hero intro.
   - Raw WebGL hero background: FBM noise field warped by the
     cursor (swirl + velocity), chromatic fringe, film grain,
     vignette. Paused when the hero is off-screen.
   - Hero letters react to cursor proximity (per-letter wave).
   - Works as a typographic list (name left, "YYYY | MM" right)
     with a floating video preview that lerps after the cursor
     and tilts with velocity. Click opens the modal player
     (prev/next, keyboard, counter).
   - About full-screen panel, custom cursor with PLAY state,
     magnetic header links, staggered scroll reveals.

   Videos: hnmodeq's real Vercel Blob files
   (1.mp4 .. 106.mp4) via /api/gallery, with a built-in
   fallback list for static previews.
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
    if (!iso) return "Video";
    const d = new Date(iso);
    if (isNaN(d)) return "Video";
    return `${d.getUTCFullYear()} | ${pad(d.getUTCMonth() + 1)}`;
  }
  function fmtSize(bytes) {
    if (!bytes) return "";
    return `${(bytes / 1048576).toFixed(1)} MB`;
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
        size: v.size || 0,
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
    const base = el.closest(".hero-title") ? idx * 0.3 : 1.05;
    heroWraps.push(...splitLetters(el, base));
  });
  // screen-reader label for the split title
  const h1 = $(".hero-title");
  if (h1) h1.setAttribute("aria-label", "Thibaut Foussard");

  /* ================= preloader ================= */
  const preloader = $("#preloader");
  const preNum = $("#preloader-number");
  const preBar = $("#preloader-bar-fill");
  let progress = 0;
  let progressTarget = reduced ? 100 : 12;
  let preDone = false;
  let introAt = 0;

  function finishPreload() {
    if (preDone) return;
    preDone = true;
    progress = 100;
    preNum.textContent = "100";
    preBar.style.width = "100%";
    document.body.classList.add("is-loaded");
    introAt = performance.now();
    if (preloader) {
      preloader.classList.add("done");
      setTimeout(() => { preloader.style.display = "none"; }, 1500);
    }
  }

  (function preTick() {
    if (preDone) return;
    progress += (progressTarget - progress) * 0.065;
    if (progressTarget === 100 && progress > 99.4) { finishPreload(); return; }
    const v = Math.floor(progress);
    preNum.textContent = String(v);
    preBar.style.width = `${v}%`;
    requestAnimationFrame(preTick);
  })();

  const bootStart = performance.now();
  const minWait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ================= works list ================= */
  const listEl = $("#work-list");
  const emptyEl = $("#works-empty");
  const countEl = $("#works-count");
  const floatBox = $("#float-preview");
  const floatVideo = $("#float-video");
  let videos = [];
  let currentIndex = -1;
  let introDone = false;

  function buildRows(list) {
    videos = list;
    countEl.textContent = `(${list.length})`;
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
      li.className = "work-row-wrap";
      li.innerHTML = `
        <button class="work-row" type="button" data-index="${i}" aria-label="Play ${v.title}">
          <span class="work-index">${pad(i + 1)}</span>
          ${v.poster ? `<img class="work-thumb" src="${v.poster}" alt="" loading="lazy" />` : `<span class="work-thumb"></span>`}
          <span class="work-name">${v.title}</span>
          <span class="work-meta">
            <span>${v.date}</span>
            <span class="work-size">${fmtSize(v.size)}</span>
            <span class="work-arrow" aria-hidden="true">&#8599;</span>
          </span>
        </button>`;
      listEl.appendChild(li);
      const row = li.querySelector(".work-row");
      row.style.setProperty("--d", `${(i % 8) * 0.05}s`);
      const thumb = li.querySelector(".work-thumb");
      if (thumb && thumb.tagName === "IMG") {
        thumb.addEventListener("error", () => { thumb.style.visibility = "hidden"; }, { once: true });
      }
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
    document.body.dataset.cursor = "play";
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
    if (document.body.dataset.cursor === "play") delete document.body.dataset.cursor;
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

  /* ================= WebGL hero background ================= */
  const glCanvas = $("#gl");
  let gl = null, glUniforms = null, glProgram = null;
  let glMouse = { x: 0, y: 0 }, glMouseTarget = { x: 0, y: 0 }, glVel = 0;
  let heroVisible = true;

  function initGL() {
    try { gl = glCanvas.getContext("webgl", { antialias: false, alpha: false }); } catch (e) { gl = null; }
    if (!gl) return;
    const vs = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
    const fs = `
      precision highp float;
      uniform vec2 u_res; uniform float u_time; uniform vec2 u_mouse; uniform float u_vel;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x),
                   mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
      }
      float fbm(vec2 p){
        float v = 0.0, a = 0.5;
        mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
        for (int i = 0; i < 4; i++){ v += a * noise(p); p = m * p; a *= 0.5; }
        return v;
      }
      // Twisted particle ribbon: a distorted ring band (right of centre),
      // like the blurred form in the original hero. Mouse bends the field
      // toward the cursor; velocity spreads the chromatic fringe.
      void main(){
        vec2 uv = (gl_FragCoord.xy * 2.0 - u_res) / min(u_res.x, u_res.y);
        vec2 m = u_mouse;
        float t = u_time;
        vec2 C = vec2(0.30, 0.03) + m * 0.07 + vec2(sin(t * 0.15) * 0.05, cos(t * 0.12) * 0.04);
        vec2 p = uv - C;
        // bend field toward the cursor
        vec2 dm = uv - m;
        p += dm * exp(-length(dm) * 2.2) * (0.10 + u_vel * 0.22);
        float r = length(p);
        float ang = atan(p.y, p.x) + 0.55 * exp(-r * 1.3) + u_vel * 1.1 * exp(-r * 1.8) + t * 0.025;
        vec2 tp = vec2(cos(ang), sin(ang)) * r;
        float f = fbm(tp * 2.1 + vec2(t * 0.045, -t * 0.03));
        float wob = (f - 0.5) * 0.5;
        float bandR = 0.50 + wob;
        float band = smoothstep(0.34, 0.0, abs(r - bandR));
        float band2 = smoothstep(0.22, 0.0, abs(r - bandR * 0.55 - wob * 0.6));
        // sparkle particles inside the ribbon (3 samples for RGB fringe)
        vec2 dir = length(p) > 0.0001 ? p / r : vec2(1.0, 0.0);
        float ca = 0.012 + u_vel * 0.055;
        float sp = noise(p * 26.0 + f * 9.0 - vec2(t * 0.35));
        float spR = noise((p + dir * ca) * 26.0 + f * 9.0 - vec2(t * 0.35));
        float spB = noise((p - dir * ca) * 26.0 + f * 9.0 - vec2(t * 0.35));
        float spark = smoothstep(0.60, 0.92, sp);
        float sparkR = smoothstep(0.60, 0.92, spR);
        float sparkB = smoothstep(0.60, 0.92, spB);
        vec3 col = vec3(0.032, 0.032, 0.034);
        // soft silver cloud of the ribbon
        col += vec3(0.42, 0.44, 0.47) * band * smoothstep(0.25, 0.85, f) * 0.34;
        col += vec3(0.30, 0.31, 0.34) * band2 * smoothstep(0.3, 0.9, f) * 0.20;
        // particles with chromatic split (teal/blue fringe like original)
        col += vec3(sparkR, spark, sparkB) * band * 0.85;
        col.b += sparkB * band2 * 0.35;
        // glass orb on the right: dark disc, rainbow rim, specular dot
        vec2 O = vec2(0.70, 0.02) + m * 0.055;
        float dO = length(uv - O);
        float disc = smoothstep(0.175, 0.155, dO);
        float rim = smoothstep(0.185, 0.160, dO) - disc;
        vec3 orbCol = vec3(0.05, 0.05, 0.055);
        orbCol += vec3(0.10, 0.12, 0.14) * smoothstep(0.16, 0.0, length(uv - O - vec2(-0.05, 0.06)));
        float spec = smoothstep(0.035, 0.0, length(uv - O - vec2(-0.045, 0.055)));
        orbCol += vec3(0.55) * spec;
        float rimShift = sin(atan(uv.y - O.y, uv.x - O.x) * 2.0 + t * 0.2) * 0.5 + 0.5;
        vec3 rimCol = mix(vec3(0.15, 0.55, 0.75), vec3(0.85, 0.45, 0.15), rimShift);
        rimCol = mix(rimCol, vec3(0.4, 0.9, 0.6), smoothstep(0.6, 1.0, rimShift) * 0.4);
        col = mix(col, orbCol, disc * 0.92);
        col += rimCol * rim * 0.9;
        // vignette + grain
        float vig = smoothstep(2.3, 0.55, length(uv * vec2(0.85, 1.0)));
        col *= mix(0.55, 1.0, vig);
        col += (hash(gl_FragCoord.xy + fract(t) * 100.0) - 0.5) * 0.04;
        gl_FragColor = vec4(col, 1.0);
      }`;
    function shader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    }
    glProgram = gl.createProgram();
    gl.attachShader(glProgram, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(glProgram, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(glProgram);
    if (!gl.getProgramParameter(glProgram, gl.LINK_STATUS)) { gl = null; return; }
    gl.useProgram(glProgram);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(glProgram, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    glUniforms = {
      res: gl.getUniformLocation(glProgram, "u_res"),
      time: gl.getUniformLocation(glProgram, "u_time"),
      mouse: gl.getUniformLocation(glProgram, "u_mouse"),
      vel: gl.getUniformLocation(glProgram, "u_vel"),
    };
    resizeGL();
  }
  function resizeGL() {
    if (!gl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(2, Math.floor(glCanvas.clientWidth * dpr));
    const h = Math.max(2, Math.floor(glCanvas.clientHeight * dpr));
    if (glCanvas.width !== w || glCanvas.height !== h) {
      glCanvas.width = w; glCanvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }
  function drawGL(now) {
    if (!gl || !heroVisible || document.hidden) return;
    resizeGL();
    glMouse.x = lerp(glMouse.x, glMouseTarget.x, 0.06);
    glMouse.y = lerp(glMouse.y, glMouseTarget.y, 0.06);
    glVel = lerp(glVel, 0, 0.92);
    gl.uniform2f(glUniforms.res, glCanvas.width, glCanvas.height);
    gl.uniform1f(glUniforms.time, now * 0.001);
    gl.uniform2f(glUniforms.mouse, glMouse.x, glMouse.y);
    gl.uniform1f(glUniforms.vel, glVel);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  if (!reduced) {
    initGL();
    new IntersectionObserver((es) => {
      heroVisible = es[0].isIntersecting;
    }).observe($("#hero"));
  } else {
    glCanvas.style.display = "none";
  }

  /* ================= pointer: cursor, magnetic, preview ================= */
  const dot = $("#cursor-dot");
  const ring = $("#cursor-ring");
  const ringPos = { x: mouse.x, y: mouse.y };
  let lastMouse = { x: mouse.x, y: mouse.y };

  window.addEventListener("pointermove", (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (dot) dot.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    glMouseTarget.x = (e.clientX / innerWidth) * 2 - 1;
    glMouseTarget.y = 1 - (e.clientY / innerHeight) * 2;
    const dx = e.clientX - lastMouse.x, dy = e.clientY - lastMouse.y;
    glVel = clamp(Math.hypot(dx, dy) / 220, 0, 1.4);
    lastMouse.x = e.clientX; lastMouse.y = e.clientY;
  }, { passive: true });

  // cursor states via delegation
  document.addEventListener("mouseover", (e) => {
    if (!fine || reduced) return;
    if (e.target.closest(".work-row")) {
      document.body.dataset.cursor = "play";
    } else if (e.target.closest("a, button")) {
      if (document.body.dataset.cursor !== "play") document.body.dataset.cursor = "link";
    } else if (document.body.dataset.cursor === "link") {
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
  const waveState = heroLetters.map(() => ({ y: 0, r: 0 }));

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
      const scale = (previewOn ? 1 : 0.82) + speed * (previewOn ? 1 : 0);
      floatBox.style.transform =
        `translate(${previewPos.x}px, ${previewPos.y}px) translate(-50%, -55%) rotate(${rot}deg) scale(${scale})`;
    }

    // hero parallax + fade on scroll
    const sy = window.scrollY;
    if (heroInner && sy < innerHeight * 1.2) {
      heroInner.style.transform = `translateY(${sy * 0.22}px)`;
      heroInner.style.opacity = String(clamp(1 - sy / (innerHeight * 0.95), 0, 1));
    }
    if (progressDot) {
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? clamp(sy / max, 0, 1) : 0;
      progressDot.style.top = `${(1 - p) * 100}%`;
      progressDot.style.transform = "translate(-50%, -50%)";
    }

    // hero letter wave (after intro finished)
    if (!reduced && fine && introAt && now - introAt > 1600 && heroVisible) {
      heroLetters.forEach((wrap, i) => {
        const st = waveState[i];
        const r = wrap.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2 - st.y; // undo current lift
        const dx = mouse.x - cx, dy = mouse.y - cy;
        const dist = Math.hypot(dx, dy);
        const fall = clamp(1 - dist / 170, 0, 1);
        st.y = lerp(st.y, -5 * fall * fall, 0.12);
        st.r = lerp(st.r, -2.5 * fall * (dx >= 0 ? -1 : 1), 0.12);
        wrap.style.transform = `translateY(${st.y}px) rotate(${st.r}deg)`;
      });
    }

    drawGL(now);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resizeGL, 180);
  });

  /* ================= boot ================= */
  progressTarget = reduced ? 100 : 88;
  Promise.all([
    loadVideos(),
    minWait(reduced ? 0 : Math.max(0, 1250 - (performance.now() - bootStart))),
  ])
    .then(([list]) => {
      buildRows(list);
      progressTarget = 100;
      if (reduced) setTimeout(finishPreload, 60);
    })
    .catch(() => {
      buildRows(FALLBACK_VIDEOS);
      progressTarget = 100;
    });

  // intro is "done" for the letter wave once the preloader lifts
  const introWatch = setInterval(() => {
    if (preDone) { introDone = true; clearInterval(introWatch); }
  }, 120);
})();
