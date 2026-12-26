/* =========================================================
   Thibaut Foussard — portfolio clone (study)
   Self-contained, dependency-free.

   The Works slider shows hnmodeq's real videos from
   Vercel Blob. The list is fetched live from /api/gallery
   (same origin when deployed on hnmodeq.ir). If that fetch
   fails (e.g. cross-origin preview), a built-in fallback
   list of the current Blob URLs is used.

   - Cards contain real <video> elements (lazy-loaded).
   - Hovering a card plays a muted preview.
   - Clicking a card opens a simple modal video player.
   ========================================================= */

(function () {
  "use strict";

  const pad = (n) => (n == null ? "" : String(n).padStart(2, "0"));

  /* ---------- video source ---------- */
  // Fallback: current Vercel Blob videos (verified via /api/gallery).
  // Used only when the live fetch is unavailable.
  const BLOB_BASE = "https://sh2qmilzywu6ahqf.public.blob.vercel-storage.com/";
  const FALLBACK_VIDEOS = Array.from({ length: 106 }, (_, i) => {
    const name = `${i + 1}.mp4`;
    return {
      title: `Video ${pad(i + 1)}`,
      url: `${BLOB_BASE}${name}`,
      // The live gallery API redirects this to the stored Blob poster,
      // so fallback cards still show a thumbnail before the video loads.
      poster: `https://hnmodeq.ir/api/gallery?poster=${encodeURIComponent(name)}`,
    };
  });

  async function fetchVideoList(url, options) {
    const res = await fetch(url, options);
    if (!res.ok) throw new Error("bad status");
    const data = await res.json();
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
      }));
    if (!list.length) throw new Error("empty");
    return list;
  }

  async function loadVideos() {
    // 1) Same-origin API when this folder is deployed on hnmodeq.ir.
    // 2) Absolute API when previewed from another origin (needs the
    //    CORS headers now added to api/gallery.js).
    // 3) Built-in Blob fallback for static previews before redeploy.
    const attempts = [
      ["/api/gallery", { credentials: "same-origin" }],
      ["https://hnmodeq.ir/api/gallery", {}],
    ];
    for (const [url, options] of attempts) {
      try {
        return await fetchVideoList(url, options);
      } catch (e) {
        /* try the next source */
      }
    }
    return FALLBACK_VIDEOS;
  }

  /* ---------- build slider ---------- */
  const track = document.getElementById("works-track");
  const viewport = document.getElementById("viewport");
  const prevBtn = document.getElementById("prev");
  const nextBtn = document.getElementById("next");
  const indexLabel = document.getElementById("slider-index");

  let videos = [];
  let slides = [];

  function buildSlides(list) {
    track.innerHTML = "";
    slides = list.map((v, i) => {
      const li = document.createElement("li");
      li.className = "slide";
      li.innerHTML = `
        <button class="slide-media" type="button" data-index="${i}" aria-label="Play ${v.title}">
          <video preload="none" muted loop playsinline></video>
          <span class="slide-num">${pad(i + 1)}</span>
          <span class="slide-play" aria-hidden="true">&#9654;</span>
        </button>
        <div class="slide-meta">
          <span class="slide-name">${v.title}</span>
          <span class="slide-date">Video</span>
        </div>
      `;
      track.appendChild(li);
      const video = li.querySelector("video");
      video.dataset.src = v.url;
      video.dataset.poster = v.poster || "";
      return { li, video, btn: li.querySelector(".slide-media"), data: v };
    });

    // Lazy-load video metadata only when a card nears the viewport.
    const lazy = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const vid = e.target;
            if (!vid.src) {
              if (vid.dataset.poster) vid.poster = vid.dataset.poster;
              vid.preload = "metadata";
              vid.src = vid.dataset.src;
            }
            lazy.unobserve(vid);
          }
        });
      },
      { root: viewport, rootMargin: "400px 0px" }
    );
    slides.forEach((s) => lazy.observe(s.video));

    // Hover = muted preview; leave = pause & rewind.
    slides.forEach((s) => {
      s.btn.addEventListener("mouseenter", () => {
        if (!s.video.src) {
          if (s.video.dataset.poster) s.video.poster = s.video.dataset.poster;
          s.video.preload = "metadata";
          s.video.src = s.video.dataset.src;
        }
        s.video.play().catch(() => {});
      });
      s.btn.addEventListener("mouseleave", () => {
        s.video.pause();
        try { s.video.currentTime = 0; } catch (e) {}
      });
      s.btn.addEventListener("click", () => openPlayer(s.data));
    });

    updateUI();
  }

  /* ---------- slider controls ---------- */
  function stepSize() {
    if (!slides.length) return 0;
    const gap = parseFloat(getComputedStyle(track).gap) || 0;
    return slides[0].li.offsetWidth + gap;
  }

  function updateUI() {
    const step = stepSize() || 1;
    const idx = Math.round(viewport.scrollLeft / step);
    indexLabel.textContent = `${pad(idx + 1)} / ${pad(slides.length)}`;
    prevBtn.disabled = viewport.scrollLeft <= 4;
    nextBtn.disabled =
      viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 4;
  }

  prevBtn.addEventListener("click", () =>
    viewport.scrollBy({ left: -stepSize(), behavior: "smooth" })
  );
  nextBtn.addEventListener("click", () =>
    viewport.scrollBy({ left: stepSize(), behavior: "smooth" })
  );
  viewport.addEventListener("scroll", () => requestAnimationFrame(updateUI), { passive: true });
  window.addEventListener("resize", updateUI);

  /* ---------- drag to scroll ---------- */
  let isDown = false, startX = 0, startScroll = 0, moved = false;
  viewport.addEventListener("pointerdown", (e) => {
    isDown = true;
    moved = false;
    startX = e.clientX;
    startScroll = viewport.scrollLeft;
    viewport.classList.add("dragging");
    viewport.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener("pointermove", (e) => {
    if (!isDown) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 4) moved = true;
    viewport.scrollLeft = startScroll - dx;
  });
  const endDrag = () => {
    isDown = false;
    viewport.classList.remove("dragging");
  };
  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);
  viewport.addEventListener("click", (e) => {
    if (moved) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  /* ---------- modal video player ---------- */
  const player = document.getElementById("player");
  const playerVideo = document.getElementById("player-video");
  const playerTitle = document.getElementById("player-title");

  function openPlayer(data) {
    playerTitle.textContent = data.title;
    playerVideo.src = data.url;
    if (data.poster) playerVideo.poster = data.poster;
    player.hidden = false;
    document.body.classList.add("no-scroll");
    playerVideo.play().catch(() => {});
  }

  function closePlayer() {
    playerVideo.pause();
    playerVideo.removeAttribute("src");
    playerVideo.load();
    player.hidden = true;
    document.body.classList.remove("no-scroll");
  }

  player.querySelectorAll("[data-close]").forEach((el) =>
    el.addEventListener("click", closePlayer)
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !player.hidden) closePlayer();
  });

  /* ---------- scroll reveal ---------- */
  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible");
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.15 }
    );
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  /* ---------- animated background (particle network) ---------- */
  const canvas = document.getElementById("bg-canvas");
  const ctx = canvas.getContext("2d");
  let w, h, dpr, particles, raf;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth = window.innerWidth;
    h = canvas.clientHeight = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initParticles();
  }

  function initParticles() {
    const count = Math.max(28, Math.min(90, Math.round((w * h) / 22000)));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.25,
      vy: (Math.random() - 0.5) * 0.25,
      r: Math.random() * 1.6 + 0.6,
    }));
  }

  function step() {
    ctx.clearRect(0, 0, w, h);
    const maxDist = 150;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > w) p.vx *= -1;
      if (p.y < 0 || p.y > h) p.vy *= -1;

      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j];
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        const dist = Math.hypot(dx, dy);
        if (dist < maxDist) {
          const a = (1 - dist / maxDist) * 0.18;
          ctx.strokeStyle = `rgba(244,241,234,${a})`;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      }
    }

    for (const p of particles) {
      ctx.fillStyle = "rgba(244,241,234,0.5)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    raf = requestAnimationFrame(step);
  }

  function start() {
    resize();
    cancelAnimationFrame(raf);
    step();
  }

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 200);
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else start();
  });

  start();

  /* ---------- boot ---------- */
  loadVideos().then((list) => {
    videos = list;
    buildSlides(list);
  });
})();
