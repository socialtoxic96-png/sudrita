/* =========================================================================
   LOVE_LETTER.tex v2 — Exact Beat-for-Beat Typographic Portrait Engine
   - Dynamic visible word counter (38 -> 7,188)
   - Animated white arrow pointer + glowing colour spotlight + floating words
   - Radial zoom motion blur & swooshing landmark pan blur
   - Golden ring lens flare & multilingual badge tooltips
   - Exact 22s seamless loop synced with live-typing code terminal
   ========================================================================= */

(() => {
  "use strict";

  const CONFIG = {
    authorTag: "made with love",
    totalDurationSec: 22.0,
    worldSize: 2800,
    rows: 206,
    fontSize: 12.2,
    heroAnchor: { x: 0.50, y: 0.42 },
    // Calibrated directly to the uploaded portrait's exact face, eyes, lips, ring & hair
    landmarks: {
      word:     { x: 0.500, y: 0.420, zoom: 40.5 },
      portrait: { x: 0.500, y: 0.500, zoom: 1.00 },
      entry:    { x: 0.800, y: 0.820 },
      eyeLeft:  { x: 0.455, y: 0.278, zoom: 3.15 },
      eyeRight: { x: 0.618, y: 0.304, zoom: 3.25 },
      lips:     { x: 0.528, y: 0.492, zoom: 3.30 },
      ring:     { x: 0.335, y: 0.568, zoom: 3.65 },
      hairA:    { x: 0.245, y: 0.415, zoom: 2.95 },
      hairB:    { x: 0.465, y: 0.720, zoom: 2.85 }
    },
    spotlightRadiusRatio: 0.255
  };

  // Exact lines & timing synced to the 22s video
  const CODE_SCRIPT = [
    { start: 0.00, end: 0.04, raw: "// I wrote \"I love you\" 7,000 times. 🤍", type: "comment" },
    { start: 0.02, end: 0.07, raw: "const words = loveIn(52) // languages", type: "code" },
    { start: 0.06, end: 0.14, raw: "camera.zoomOut(from: 'I love you')", type: "code" },
    { start: 0.12, end: 0.22, raw: "words.become(myPhoto).blackAndWhite()", type: "code" },
    { start: 0.27, end: 0.36, raw: "cursor.visit(eye, lips, ring, hair)", type: "code" },
    { start: 0.35, end: 0.45, raw: "spot.colour().shine().float()", type: "code" },
    { start: 0.80, end: 0.91, raw: "camera.zoomIn('I love you') // loop", type: "code" }
  ];

  // Rich glowing colors matching frames 00:00–00:02 & 00:20–00:21
  const HERO_PALETTE = [
    "#f5e7b2", "#e879f9", "#fde08d", "#c084fc", "#f9a8d4", "#fcd34d", "#fb7185", "#e9d5ff"
  ];

  // -----------------------------------------------------------------------
  // DOM REFERENCES
  // -----------------------------------------------------------------------
  const canvas = document.getElementById("portraitCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const stageCard = document.getElementById("stageCard");
  const pageShell = document.getElementById("pageShell");
  const loaderOverlay = document.getElementById("loaderOverlay");

  const hudAuthor = document.getElementById("hudAuthor");
  const hudCounts = document.getElementById("hudCounts");
  const hudTime = document.getElementById("hudTime");
  const hudPhaseText = document.getElementById("hudPhaseText");
  const hudZoom = document.getElementById("hudZoom");
  const floatingCaption = document.getElementById("floatingCaption");

  const langTooltip = document.getElementById("langTooltip");
  const tooltipLang = document.getElementById("tooltipLang");
  const tooltipPhrase = document.getElementById("tooltipPhrase");

  const chapterFill = document.getElementById("chapterFill");
  const chapterBtns = Array.from(document.querySelectorAll(".chapter-btn"));

  const codeBody = document.getElementById("codeBody");
  const codeStatusPhase = document.getElementById("codeStatusPhase");
  const codeStatusPct = document.getElementById("codeStatusPct");

  const btnPlayPause = document.getElementById("btnPlayPause");
  const playPauseIcon = document.getElementById("playPauseIcon");
  const btnToggleCode = document.getElementById("btnToggleCode");
  const photoUpload = document.getElementById("photoUpload");
  const btnSnapshot = document.getElementById("btnSnapshot");

  hudAuthor.textContent = CONFIG.authorTag;

  // -----------------------------------------------------------------------
  // ENGINE STATE
  // -----------------------------------------------------------------------
  const LANGUAGES = window.LOVE_LANGUAGES || [{ lang: "ENGLISH", text: "I love you" }];

  const bwCanvas = document.createElement("canvas");
  const bwCtx = bwCanvas.getContext("2d");
  const colorCanvas = document.createElement("canvas");
  const colorCtx = colorCanvas.getContext("2d");

  const sampleSize = 512;
  let sampleRGBA = null;
  let sampleLum = null;
  let wordRows = [];
  let totalWords = 0;

  const state = {
    ready: false,
    autoPlay: true,
    elapsed: 0,
    clock: 0,
    camX: CONFIG.landmarks.word.x,
    camY: CONFIG.landmarks.word.y,
    zoom: CONFIG.landmarks.word.zoom,
    prevCamX: CONFIG.landmarks.word.x,
    prevCamY: CONFIG.landmarks.word.y,
    prevZoom: CONFIG.landmarks.word.zoom,
    velPanX: 0,
    velPanY: 0,
    velZoom: 0,
    targetCamX: CONFIG.landmarks.word.x,
    targetCamY: CONFIG.landmarks.word.y,
    targetZoom: CONFIG.landmarks.word.zoom,
    spotX: CONFIG.landmarks.entry.x,
    spotY: CONFIG.landmarks.entry.y,
    spotStrength: 0,
    ringFlare: 0,
    cursorVisible: 0,
    pointerInside: false,
    pointerScreenX: 0,
    pointerScreenY: 0,
    pointerWorldX: 0.5,
    pointerWorldY: 0.5,
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragCamStartX: 0.5,
    dragCamStartY: 0.5,
    lastCaption: "",
    activeChapter: "word",
    forcedTooltipLang: null
  };

  const sparkles = Array.from({ length: 34 }, (_, i) => ({
    angle: (i / 34) * Math.PI * 2,
    dist: 0.12 + ((i * 37) % 88) / 100,
    speed: 0.55 + ((i * 19) % 100) / 75,
    size: 0.9 + ((i * 13) % 24) / 10,
    phase: i * 1.41
  }));

  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(t) { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); }
  function easeInOutCubic(t) {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  // -----------------------------------------------------------------------
  // IMAGE SAMPLING
  // -----------------------------------------------------------------------
  function extractImageData(img) {
    const tmp = document.createElement("canvas");
    tmp.width = sampleSize;
    tmp.height = sampleSize;
    const tctx = tmp.getContext("2d");

    const minDim = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - minDim) * 0.5;
    const sy = ((img.naturalHeight || img.height) - minDim) * 0.5;
    tctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, sampleSize, sampleSize);

    const imgData = tctx.getImageData(0, 0, sampleSize, sampleSize).data;
    sampleRGBA = new Uint8ClampedArray(sampleSize * sampleSize * 3);
    sampleLum = new Float32Array(sampleSize * sampleSize);

    for (let y = 0; y < sampleSize; y++) {
      for (let x = 0; x < sampleSize; x++) {
        const idx4 = (y * sampleSize + x) * 4;
        const idx3 = (y * sampleSize + x) * 3;
        const idx1 = y * sampleSize + x;

        const r = imgData[idx4];
        const g = imgData[idx4 + 1];
        const b = imgData[idx4 + 2];

        let lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        // High-contrast studio curve so portrait features read razor-sharp in text
        lum = clamp((lum - 0.03) * 1.16, 0, 1);
        lum = Math.pow(lum, 0.90);

        // Rich saturated color for the glowing cursor reveal
        const avg = (r + g + b) / 3;
        const satBoost = 1.48;
        sampleLum[idx1] = lum;
        sampleRGBA[idx3] = clamp(avg + (r - avg) * satBoost + 18, 0, 255);
        sampleRGBA[idx3 + 1] = clamp(avg + (g - avg) * satBoost + 10, 0, 255);
        sampleRGBA[idx3 + 2] = clamp(avg + (b - avg) * satBoost + 12, 0, 255);
      }
    }
  }

  function samplePixel(u, v) {
    const px = clamp(Math.floor(u * (sampleSize - 1)), 0, sampleSize - 1);
    const py = clamp(Math.floor(v * (sampleSize - 1)), 0, sampleSize - 1);
    const i1 = py * sampleSize + px;
    const i3 = i1 * 3;
    return {
      lum: sampleLum[i1],
      r: sampleRGBA[i3],
      g: sampleRGBA[i3 + 1],
      b: sampleRGBA[i3 + 2]
    };
  }

  // -----------------------------------------------------------------------
  // BUILD 7,100+ WORD TYPOGRAPHIC PORTRAIT
  // -----------------------------------------------------------------------
  function buildTypographicPortrait() {
    const W = CONFIG.worldSize;
    const H = CONFIG.worldSize;
    const rows = CONFIG.rows;
    const rowH = H / rows;
    const fontStr = `600 ${CONFIG.fontSize}px "Noto Serif", Georgia, "Segoe UI", system-ui, sans-serif`;

    bwCanvas.width = W;
    bwCanvas.height = H;
    colorCanvas.width = W;
    colorCanvas.height = H;

    bwCtx.fillStyle = "#030305";
    bwCtx.fillRect(0, 0, W, H);
    colorCtx.fillStyle = "#030305";
    colorCtx.fillRect(0, 0, W, H);

    bwCtx.font = fontStr;
    bwCtx.textBaseline = "middle";
    bwCtx.textAlign = "left";

    colorCtx.font = fontStr;
    colorCtx.textBaseline = "middle";
    colorCtx.textAlign = "left";

    const langMetrics = LANGUAGES.map((item, idx) => {
      const fullW = bwCtx.measureText(item.text).width;
      const chars = Array.from(item.text);
      const segs = [];
      let accX = 0;
      const step = chars.length > 10 ? 2 : 1;
      for (let i = 0; i < chars.length; i += step) {
        const chunk = chars.slice(i, i + step).join("");
        const cw = bwCtx.measureText(chunk).width;
        segs.push({ text: chunk, offsetX: accX, width: cw });
        accX += cw;
      }
      return {
        idx,
        lang: item.lang,
        text: item.text,
        width: fullW,
        segs,
        accent: HERO_PALETTE[idx % HERO_PALETTE.length]
      };
    });

    const rand = mulberry32(20261219);
    wordRows = [];
    totalWords = 0;

    const heroRowIdx = Math.round(CONFIG.heroAnchor.y * rows);
    const heroTargetX = CONFIG.heroAnchor.x * W;

    // Exact multilingual neighborhood surrounding "I love you" (Gujarati, Telugu, Malayalam, Bengali, Hungarian, Swahili, Tamil, Hindi)
    const heroRing = [3, 6, 4, 35, 2, 1, 5, 41, 15, 23, 20, 21, 27, 29];

    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * rowH;
      const v = y / H;
      const rowList = [];
      let x = -((r * 31) % 66);

      if (r === heroRowIdx) {
        const eng = langMetrics[0];
        const heroStartX = heroTargetX - eng.width * 0.5;

        let lx = heroStartX - 8;
        const leftBuf = [];
        let nIdx = 0;
        while (lx > -40) {
          const m = langMetrics[heroRing[nIdx % heroRing.length]];
          nIdx++;
          const wx = lx - m.width;
          leftBuf.push({ m, x: wx });
          lx = wx - 8;
        }
        leftBuf.reverse().forEach((item) => {
          rowList.push(createWordEntry(item.m, item.x, y, v, W, false, rand));
        });

        rowList.push(createWordEntry(eng, heroStartX, y, v, W, true, rand));

        x = heroStartX + eng.width + 8;
        while (x < W + 24) {
          const m = langMetrics[heroRing[nIdx % heroRing.length]];
          nIdx++;
          rowList.push(createWordEntry(m, x, y, v, W, false, rand));
          x += m.width + 7.5;
        }
      } else {
        let cursorIdx = Math.floor(rand() * langMetrics.length);
        while (x < W + 24) {
          let m;
          if (Math.abs(r - heroRowIdx) <= 4 && Math.abs(x - heroTargetX) < 300) {
            m = langMetrics[heroRing[(r * 5 + cursorIdx) % heroRing.length]];
            cursorIdx++;
          } else {
            m = langMetrics[Math.floor(rand() * langMetrics.length)];
          }
          rowList.push(createWordEntry(m, x, y, v, W, false, rand));
          x += m.width + 6.5 + rand() * 3.2;
        }
      }

      for (let i = 0; i < rowList.length; i++) {
        const wObj = rowList[i];
        const segs = wObj.metric.segs;
        for (let s = 0; s < segs.length; s++) {
          const seg = segs[s];
          const sx = wObj.x + seg.offsetX;
          const u = (sx + seg.width * 0.5) / W;
          if (u < -0.02 || u > 1.02) continue;

          const px = samplePixel(u, v);
          const bwVal = Math.round(14 + px.lum * 241);
          bwCtx.fillStyle = `rgb(${bwVal},${bwVal},${bwVal})`;
          bwCtx.fillText(seg.text, sx, y);

          const boost = 0.60 + px.lum * 0.90;
          const cr = clamp(Math.round(px.r * boost + 28), 32, 255);
          const cg = clamp(Math.round(px.g * boost + 18), 24, 255);
          const cb = clamp(Math.round(px.b * boost + 22), 26, 255);
          colorCtx.fillStyle = `rgb(${cr},${cg},${cb})`;
          colorCtx.fillText(seg.text, sx, y);
        }
      }

      totalWords += rowList.length;
      wordRows.push({ y, v, words: rowList });
    }
  }

  function createWordEntry(metric, x, y, v, W, isHero, rand) {
    const cx = (x + metric.width * 0.5) / W;
    const px = samplePixel(cx, v);
    return {
      metric,
      x,
      y,
      w: metric.width,
      u: cx,
      v,
      lum: px.lum,
      r: px.r,
      g: px.g,
      b: px.b,
      isHero,
      phase: rand() * Math.PI * 2
    };
  }

  // -----------------------------------------------------------------------
  // EXACT 22-SECOND VIDEO TIMELINE CHOREOGRAPHY
  // -----------------------------------------------------------------------
  function evaluateTimeline(t) {
    const D = CONFIG.totalDurationSec;
    const sec = ((t % D) + D) % D; // 0..22 seconds
    const p = sec / D;
    const L = CONFIG.landmarks;

    let camX = 0.5;
    let camY = 0.5;
    let zoom = 1.0;
    let spotX = L.entry.x;
    let spotY = L.entry.y;
    let spotStrength = 0;
    let cursorVisible = 0;
    let ringFlare = 0;
    let phaseLabel = "ZOOM OUT · 1 sentence";
    let statusShort = "zoom out";
    let caption = "";
    let chapter = "word";
    let forcedLang = null;

    if (sec < 1.0) {
      // 00:00 - 00:01: Macro glowing "I love you" (39.0x -> 24.5x)
      const k = smoothstep(sec / 1.0);
      camX = L.word.x;
      camY = L.word.y;
      zoom = Math.exp(lerp(Math.log(39.0), Math.log(24.5), k));
      phaseLabel = sec < 0.55 ? "ZOOM OUT · 1 sentence" : "ZOOM OUT · gathering";
      statusShort = "zoom out";
      chapter = "word";
    } else if (sec < 4.7) {
      // 00:01 - 00:04.7: Fast cinematic zoom-out with radial speed blur into monochrome portrait
      const k = (sec - 1.0) / 3.7;
      zoom = Math.exp(lerp(Math.log(24.5), Math.log(1.0), easeInOutCubic(k)));
      const posK = easeInOutCubic(k);
      camX = lerp(L.word.x, L.portrait.x, posK);
      camY = lerp(L.word.y, L.portrait.y, posK);
      phaseLabel = k < 0.72 ? "ZOOM OUT · gathering" : "PORTRAIT · reveal";
      statusShort = "zoom out";
      caption = sec >= 1.8 && sec <= 4.45 ? "every word, a different language..." : "";
      chapter = k < 0.68 ? "word" : "portrait";
    } else if (sec < 6.4) {
      // 00:04.7 - 00:06.4: Full monochrome portrait + cursor enters from bottom-right
      const k = (sec - 4.7) / 1.7;
      camX = L.portrait.x;
      camY = L.portrait.y;
      zoom = 1.0;
      caption = sec < 5.75 ? "till the letter became you." : "";
      phaseLabel = sec < 5.65 ? "PORTRAIT · 7,000 words" : "CURSOR · colour · shine";
      statusShort = sec < 5.65 ? "portrait" : "cursor";
      chapter = "portrait";

      if (sec >= 5.5) {
        const ck = smoothstep((sec - 5.5) / 0.9);
        spotX = lerp(L.entry.x, 0.72, ck);
        spotY = lerp(L.entry.y, 0.76, ck);
        spotStrength = ck * 0.9;
        cursorVisible = ck;
      }
    } else if (sec < 9.0) {
      // 00:06.4 - 00:09.0: Zoom in & glide arrow cursor across EYES (HINDI)
      const k = (sec - 6.4) / 2.6;
      const enter = easeInOutCubic(clamp(k / 0.34, 0, 1));
      const sweep = easeInOutCubic(clamp((k - 0.20) / 0.80, 0, 1));
      const tx = lerp(L.eyeLeft.x, L.eyeRight.x, sweep);
      const ty = lerp(L.eyeLeft.y, L.eyeRight.y, sweep);
      camX = lerp(L.portrait.x, tx, enter);
      camY = lerp(L.portrait.y, ty, enter);
      zoom = Math.exp(lerp(Math.log(1.0), Math.log(3.15), enter));
      spotX = lerp(0.72, tx, enter);
      spotY = lerp(0.76, ty, enter);
      spotStrength = 1.0;
      cursorVisible = 1.0;
      phaseLabel = "CURSOR · colour · shine";
      statusShort = "cursor";
      chapter = "eye";
      forcedLang = 1; // HINDI
    } else if (sec < 11.2) {
      // 00:09.0 - 00:11.2: Swoosh pan down to LIPS (FRENCH)
      const k = easeInOutCubic((sec - 9.0) / 2.2);
      camX = lerp(L.eyeRight.x, L.lips.x, k);
      camY = lerp(L.eyeRight.y, L.lips.y, k);
      zoom = lerp(3.15, L.lips.zoom, k);
      spotX = camX + Math.sin(k * Math.PI * 2) * 0.02;
      spotY = camY + Math.cos(k * Math.PI * 2) * 0.01;
      spotStrength = 1.0;
      cursorVisible = 1.0;
      phaseLabel = "CURSOR · colour · shine";
      statusShort = "cursor";
      chapter = "lips";
      forcedLang = 15; // FRENCH
    } else if (sec < 13.7) {
      // 00:11.2 - 00:13.7: Swoosh to GOLD RING with warm golden shine flare (BENGALI)
      const k = (sec - 11.2) / 2.5;
      const move = easeInOutCubic(clamp(k / 0.42, 0, 1));
      camX = lerp(L.lips.x, L.ring.x, move);
      camY = lerp(L.lips.y, L.ring.y, move);
      zoom = lerp(L.lips.zoom, L.ring.zoom, move);
      spotX = camX + Math.sin(k * Math.PI * 2) * 0.016;
      spotY = camY - Math.sin(k * Math.PI) * 0.010;
      spotStrength = 1.0;
      cursorVisible = 1.0;
      ringFlare = Math.sin(clamp((k - 0.15) / 0.75, 0, 1) * Math.PI);
      phaseLabel = "CURSOR · colour · shine";
      statusShort = "cursor";
      chapter = "ring";
      forcedLang = 2; // BENGALI
    } else if (sec < 15.8) {
      // 00:13.7 - 00:15.8: Glide along flowing HAIR & pull out toward full portrait (KOREAN)
      const k = (sec - 13.7) / 2.1;
      const move = easeInOutCubic(clamp(k / 0.45, 0, 1));
      const pullOut = easeInOutCubic(clamp((k - 0.56) / 0.44, 0, 1));
      const hx = lerp(L.ring.x, L.hairB.x, move);
      const hy = lerp(L.ring.y, L.hairB.y, move);
      camX = lerp(hx, L.portrait.x, pullOut);
      camY = lerp(hy, L.portrait.y, pullOut);
      zoom = Math.exp(lerp(Math.log(L.ring.zoom), Math.log(1.0), pullOut));
      spotX = hx;
      spotY = hy;
      spotStrength = 1.0 - pullOut;
      cursorVisible = 1.0 - pullOut;
      phaseLabel = pullOut > 0.55 ? "PORTRAIT · reveal" : "CURSOR · colour · shine";
      statusShort = pullOut > 0.55 ? "portrait" : "cursor";
      chapter = "hair";
      forcedLang = 23; // KOREAN
    } else if (sec < 18.2) {
      // 00:15.8 - 00:18.2: Full portrait breath + iconic two-part closing captions
      camX = L.portrait.x;
      camY = L.portrait.y;
      zoom = 1.0;
      spotStrength = 0;
      cursorVisible = 0;
      phaseLabel = "PORTRAIT · 52 langs";
      statusShort = "portrait";
      chapter = "hair";
      caption = sec < 16.95
        ? 'every glow is "I love you" in another\nlanguage.'
        : "send this to the one\nyou'd write it for 🤍";
    } else {
      // 00:18.2 - 00:22.0: Seamless zoom back into glowing "I love you" (1.0x -> 42.5x)
      const k = (sec - 18.2) / 3.8;
      zoom = Math.exp(lerp(Math.log(1.0), Math.log(42.5), easeInOutCubic(k)));
      const posK = easeInOutCubic(k);
      camX = lerp(L.portrait.x, L.word.x, posK);
      camY = lerp(L.portrait.y, L.word.y, posK);
      spotStrength = 0;
      cursorVisible = 0;
      phaseLabel = "ZOOM IN · loop";
      statusShort = "zoom in · loop";
      chapter = "loop";
      caption = sec < 18.95 ? "send this to the one\nyou'd write it for 🤍" : "";
    }

    return {
      p, sec, camX, camY, zoom, spotX, spotY, spotStrength, cursorVisible, ringFlare,
      phaseLabel, statusShort, caption, chapter, forcedLang
    };
  }

  // -----------------------------------------------------------------------
  // CODE TERMINAL WITH ACTIVE LINE HIGHLIGHT
  // -----------------------------------------------------------------------
  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function highlightCode(text, type) {
    if (type === "comment") return `<span class="tok-comment">${escapeHtml(text)}</span>`;
    const out = escapeHtml(text);
    const commentIdx = out.indexOf("//");
    let codePart = commentIdx >= 0 ? out.slice(0, commentIdx) : out;
    const commentPart = commentIdx >= 0 ? `<span class="tok-comment">${out.slice(commentIdx)}</span>` : "";

    codePart = codePart
      .replace(/\b(const|let|var|return)\b/g, '<span class="tok-keyword">$1</span>')
      .replace(/('[^']*')/g, '<span class="tok-string">$1</span>')
      .replace(/\b(\d+)\b/g, '<span class="tok-number">$1</span>')
      .replace(/\.([a-zA-Z_]\w*)(?=\()/g, '.<span class="tok-fn">$1</span>')
      .replace(/\b(loveIn)(?=\()/g, '<span class="tok-fn">$1</span>')
      .replace(/\b(eye|lips|ring|hair|myPhoto|from)\b/g, '<span class="tok-prop">$1</span>');

    return codePart + commentPart;
  }

  let lastCodeKey = "";
  function updateCodeTerminal(progress, statusShort) {
    let html = "";
    let key = "";
    let lastVisibleIdx = -1;
    const linesData = [];

    for (let i = 0; i < CODE_SCRIPT.length; i++) {
      const line = CODE_SCRIPT[i];
      if (progress < line.start) continue;
      const frac = clamp((progress - line.start) / Math.max(0.001, line.end - line.start), 0, 1);
      const chars = Math.floor(frac * line.raw.length);
      linesData.push({ i, line, chars, frac });
      lastVisibleIdx = i;
    }

    for (let idx = 0; idx < linesData.length; idx++) {
      const item = linesData[idx];
      const isLast = item.i === lastVisibleIdx;
      const visibleText = item.line.raw.slice(0, item.chars);
      key += `${item.i}:${item.chars}:${isLast ? 1 : 0}|`;
      html += `<div class="code-line${isLast ? " active-line" : ""}"><span class="line-num">${item.i + 1}</span><span class="line-content">${highlightCode(visibleText, item.line.type)}${isLast ? '<span class="typing-cursor"></span>' : ""}</span></div>`;
    }

    if (key !== lastCodeKey) {
      lastCodeKey = key;
      codeBody.innerHTML = html;
    }

    codeStatusPhase.textContent = statusShort;
    codeStatusPct.textContent = `${Math.round(progress * 100)}%`;
  }

  // -----------------------------------------------------------------------
  // HIT-TEST & COORDINATES
  // -----------------------------------------------------------------------
  function findWordAt(u, v) {
    if (!wordRows.length) return null;
    const rowIdx = clamp(Math.floor(v * wordRows.length), 0, wordRows.length - 1);
    const row = wordRows[rowIdx];
    const worldX = u * CONFIG.worldSize;
    for (let i = 0; i < row.words.length; i++) {
      const w = row.words[i];
      if (worldX >= w.x && worldX <= w.x + w.w) return w;
    }
    return row.words[Math.floor(row.words.length / 2)] || null;
  }

  function worldToScreen(u, v, viewW, viewH) {
    const scale = Math.min(viewW, viewH) * state.zoom;
    return {
      x: viewW * 0.5 + (u - state.camX) * scale,
      y: viewH * 0.5 + (v - state.camY) * scale
    };
  }

  function screenToWorld(sx, sy, viewW, viewH) {
    const scale = Math.min(viewW, viewH) * state.zoom;
    return {
      u: state.camX + (sx - viewW * 0.5) / scale,
      v: state.camY + (sy - viewH * 0.5) / scale
    };
  }

  // -----------------------------------------------------------------------
  // DRAW ANIMATED WHITE ARROW CURSOR (EXACTLY LIKE VIDEO)
  // -----------------------------------------------------------------------
  function drawArrowCursor(sx, sy, alpha) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.globalAlpha = alpha;
    ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 18);
    ctx.lineTo(4.4, 14.0);
    ctx.lineTo(7.8, 20.5);
    ctx.lineTo(10.5, 19.2);
    ctx.lineTo(7.1, 12.8);
    ctx.lineTo(12.8, 12.6);
    ctx.closePath();

    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1.15;
    ctx.strokeStyle = "rgba(15, 15, 22, 0.85)";
    ctx.stroke();
    ctx.restore();
  }

  // -----------------------------------------------------------------------
  // MAIN HYBRID RENDERER WITH MOTION BLUR & GOLDEN RING FLARE
  // -----------------------------------------------------------------------
  function renderFrame() {
    const rect = stageCard.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewW = Math.max(1, Math.round(rect.width));
    const viewH = Math.max(1, Math.round(rect.height));

    if (canvas.width !== Math.round(viewW * dpr) || canvas.height !== Math.round(viewH * dpr)) {
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#030305";
    ctx.fillRect(0, 0, viewW, viewH);

    if (!state.ready) return;

    const minDim = Math.min(viewW, viewH);
    const baseSize = minDim * state.zoom;
    const drawX = viewW * 0.5 - state.camX * baseSize;
    const drawY = viewH * 0.5 - state.camY * baseSize;

    // Crossfade between crisp offscreen high-DPI portrait & live vector LOD typography
    const vectorBlend = smoothstep((state.zoom - 2.0) / 1.3);
    // Warm pink/gold macro color glow active during zoom-out (39x->4x) & zoom-in
    const heroGlowBlend = smoothstep((state.zoom - 3.8) / 12.0);

    // Motion blur metrics derived from camera speed
    const radialBlurAmt = clamp(Math.abs(state.velZoom) * 1.9, 0, 1);
    const panSpeedPx = Math.hypot(state.velPanX, state.velPanY) * baseSize;
    const panBlurAmt = clamp((panSpeedPx - 2.5) / 24, 0, 1);

    // 1. Offscreen Monochrome Portrait + Motion Blur Echoes (radial zoom / pan swoosh)
    if (vectorBlend < 0.99) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      const baseAlpha = 1 - vectorBlend * 0.94;

      if (radialBlurAmt > 0.10) {
        // Multi-tap radial zoom-blur streak matching frames 00:02–00:03 & 00:19
        const taps = 4;
        for (let k = taps; k >= 1; k--) {
          const factor = 1 + (state.velZoom > 0 ? -1 : 1) * k * 0.032 * radialBlurAmt;
          const sz = baseSize * factor;
          const dx = viewW * 0.5 - state.camX * sz;
          const dy = viewH * 0.5 - state.camY * sz;
          ctx.globalAlpha = baseAlpha * (0.14 / k);
          ctx.drawImage(bwCanvas, dx, dy, sz, sz);
        }
      }

      if (panBlurAmt > 0.10) {
        // Directional swoosh blur during fast eye->lips->ring->hair pans (frames 00:09, 00:11, 00:15)
        const taps = 4;
        for (let k = taps; k >= 1; k--) {
          const ox = -state.velPanX * baseSize * k * 0.55;
          const oy = -state.velPanY * baseSize * k * 0.55;
          ctx.globalAlpha = baseAlpha * (0.16 / k);
          ctx.drawImage(bwCanvas, drawX + ox, drawY + oy, baseSize, baseSize);
        }
      }

      ctx.globalAlpha = baseAlpha;
      ctx.drawImage(bwCanvas, drawX, drawY, baseSize, baseSize);
      ctx.restore();
    }

    const spotScreen = worldToScreen(state.spotX, state.spotY, viewW, viewH);
    const spotRadiusPx = minDim * CONFIG.spotlightRadiusRatio * (state.zoom > 1.8 ? 1.18 : 0.90);

    // 2. Colour Spotlight Composite at low/medium zoom
    if (state.spotStrength > 0.01 && vectorBlend < 0.88) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(spotScreen.x, spotScreen.y, spotRadiusPx, 0, Math.PI * 2);
      ctx.clip();

      ctx.globalAlpha = state.spotStrength * (1 - vectorBlend * 0.85);
      ctx.drawImage(colorCanvas, drawX, drawY, baseSize, baseSize);

      const edgeGrad = ctx.createRadialGradient(
        spotScreen.x, spotScreen.y, spotRadiusPx * 0.28,
        spotScreen.x, spotScreen.y, spotRadiusPx
      );
      edgeGrad.addColorStop(0, "rgba(0,0,0,0)");
      edgeGrad.addColorStop(0.72, "rgba(3,3,5,0.38)");
      edgeGrad.addColorStop(1, "rgba(3,3,5,0.97)");
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(spotScreen.x - spotRadiusPx, spotScreen.y - spotRadiusPx, spotRadiusPx * 2, spotRadiusPx * 2);
      ctx.restore();
    }

    // 3. LIVE VECTOR LOD LAYER (Sharp typography at 2x -> 45x with float, scale lift & pan trails)
    if (vectorBlend > 0.01) {
      renderLiveVectorLOD(
        viewW, viewH, baseSize, drawX, drawY, vectorBlend, heroGlowBlend,
        spotScreen, spotRadiusPx, radialBlurAmt, panBlurAmt
      );
    }

    // 4. SPOTLIGHT HALO, SPARKLES & GOLDEN RING LENS FLARE
    if (state.spotStrength > 0.02) {
      renderSpotlightEffects(spotScreen.x, spotScreen.y, spotRadiusPx, state.spotStrength, state.ringFlare);
    }

    // 5. ANIMATED WHITE ARROW CURSOR
    const cursorAlpha = state.pointerInside ? 1.0 : state.cursorVisible;
    if (cursorAlpha > 0.02) {
      drawArrowCursor(spotScreen.x, spotScreen.y, cursorAlpha);
    }

    // 6. LANGUAGE BADGE TOOLTIP
    updateTooltip(spotScreen.x, spotScreen.y, viewW, viewH);
  }

  function renderLiveVectorLOD(
    viewW, viewH, baseSize, drawX, drawY, vectorBlend, heroGlowBlend,
    spotScreen, spotRadiusPx, radialBlurAmt, panBlurAmt
  ) {
    const W = CONFIG.worldSize;
    const scaleFactor = baseSize / W;
    const baseFontSize = CONFIG.fontSize * scaleFactor;

    const topLeft = screenToWorld(-90, -50, viewW, viewH);
    const botRight = screenToWorld(viewW + 90, viewH + 50, viewW, viewH);

    const minRow = clamp(Math.floor(topLeft.v * wordRows.length) - 1, 0, wordRows.length - 1);
    const maxRow = clamp(Math.ceil(botRight.v * wordRows.length) + 1, 0, wordRows.length - 1);
    const minWorldX = topLeft.u * W;
    const maxWorldX = botRight.u * W;

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    const t = state.clock;
    const spotActive = state.spotStrength > 0.02;
    const standardFont = `600 ${baseFontSize.toFixed(2)}px "Noto Serif", Georgia, "Segoe UI", system-ui, sans-serif`;
    ctx.font = standardFont;

    for (let r = minRow; r <= maxRow; r++) {
      const row = wordRows[r];
      const baseSy = drawY + (row.y / W) * baseSize;

      for (let i = 0; i < row.words.length; i++) {
        const w = row.words[i];
        if (w.x + w.w < minWorldX || w.x > maxWorldX) continue;

        let sx = drawX + (w.x / W) * baseSize;
        let sy = baseSy;
        const wordCenterX = sx + (w.w * 0.5 / W) * baseSize;

        let spotInfl = 0;
        if (spotActive) {
          const dx = wordCenterX - spotScreen.x;
          const dy = sy - spotScreen.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < spotRadiusPx) {
            spotInfl = Math.pow(1 - dist / spotRadiusPx, 1.45) * state.spotStrength;
          }
        }

        // Organic floating drift inside spotlight (spot.float())
        if (spotInfl > 0.01) {
          sy += Math.sin(t * 2.8 + w.phase) * (3.4 * spotInfl);
          sx += Math.cos(t * 2.1 + w.phase * 1.3) * (1.8 * spotInfl);
        }

        // Compute base monochrome -> hero neon glow -> spotlight true portrait color
        const bw = 16 + w.lum * 239;
        let cr = bw, cg = bw, cb = bw;

        if (heroGlowBlend > 0.01) {
          const hex = w.isHero ? "#fff4d2" : w.metric.accent;
          const hr = parseInt(hex.slice(1, 3), 16);
          const hg = parseInt(hex.slice(3, 5), 16);
          const hb = parseInt(hex.slice(5, 7), 16);
          const shimmer = w.isHero ? 1.0 : 0.80 + 0.20 * Math.sin(t * 1.6 + w.phase);
          cr = lerp(bw, hr * shimmer, heroGlowBlend);
          cg = lerp(bw, hg * shimmer, heroGlowBlend);
          cb = lerp(bw, hb * shimmer, heroGlowBlend);
        }

        if (spotInfl > 0.01) {
          const boost = 0.72 + w.lum * 0.95;
          const sr = clamp(w.r * boost + 42, 46, 255);
          const sg = clamp(w.g * boost + 26, 34, 255);
          const sb = clamp(w.b * boost + 32, 36, 255);
          cr = lerp(cr, sr, spotInfl);
          cg = lerp(cg, sg, spotInfl);
          cb = lerp(cb, sb, spotInfl);
        }

        // Slight motion-blur ghost trail on fast pans or zoom dives
        if ((panBlurAmt > 0.14 || radialBlurAmt > 0.18) && !w.isHero) {
          const ghostOx = panBlurAmt > 0.14
            ? -state.velPanX * baseSize * 0.65
            : (wordCenterX - viewW * 0.5) * 0.035 * radialBlurAmt;
          const ghostOy = panBlurAmt > 0.14
            ? -state.velPanY * baseSize * 0.65
            : (sy - viewH * 0.5) * 0.035 * radialBlurAmt;
          ctx.shadowBlur = 0;
          ctx.globalAlpha = vectorBlend * 0.26;
          ctx.fillStyle = `rgb(${Math.round(cr)},${Math.round(cg)},${Math.round(cb)})`;
          ctx.fillText(w.metric.text, sx + ghostOx, sy + ghostOy);
        }

        ctx.globalAlpha = vectorBlend;

        // Special two-tone hero word ("I love" in warm cream-gold + "you" in glowing pink!) matching 00:00 & 00:21
        if (w.isHero && heroGlowBlend > 0.20) {
          ctx.font = standardFont;
          ctx.shadowColor = "rgba(255, 224, 150, 0.75)";
          ctx.shadowBlur = 20 * heroGlowBlend;
          ctx.fillStyle = `rgb(${Math.round(lerp(bw, 255, heroGlowBlend))},${Math.round(lerp(bw, 245, heroGlowBlend))},${Math.round(lerp(bw, 212, heroGlowBlend))})`;
          const part1 = "I love ";
          ctx.fillText(part1, sx, sy);

          const p1W = ctx.measureText(part1).width;
          ctx.shadowColor = "rgba(244, 114, 182, 0.85)";
          ctx.fillStyle = `rgb(${Math.round(lerp(bw, 248, heroGlowBlend))},${Math.round(lerp(bw, 132, heroGlowBlend))},${Math.round(lerp(bw, 212, heroGlowBlend))})`;
          ctx.fillText("you", sx + p1W, sy);
          continue;
        }

        // Words inside spotlight pop slightly larger & glow brightly (spot.shine())
        if (spotInfl > 0.30) {
          const popScale = 1 + spotInfl * 0.14;
          ctx.save();
          ctx.translate(wordCenterX, sy);
          ctx.scale(popScale, popScale);
          ctx.shadowColor = `rgba(${Math.round(cr)}, ${Math.round(cg)}, ${Math.round(cb)}, 0.78)`;
          ctx.shadowBlur = 14 * spotInfl;
          ctx.fillStyle = `rgb(${Math.round(cr)},${Math.round(cg)},${Math.round(cb)})`;
          ctx.fillText(w.metric.text, -(w.w * 0.5 / W) * baseSize, 0);
          ctx.restore();
        } else {
          ctx.shadowBlur = heroGlowBlend > 0.35 ? 10 * heroGlowBlend : 0;
          if (heroGlowBlend > 0.35) {
            ctx.shadowColor = `rgba(${Math.round(cr)},${Math.round(cg)},${Math.round(cb)},0.55)`;
          }
          ctx.fillStyle = `rgb(${Math.round(cr)},${Math.round(cg)},${Math.round(cb)})`;
          ctx.fillText(w.metric.text, sx, sy);
        }
      }
    }

    ctx.restore();
  }

  function renderSpotlightEffects(sx, sy, radius, strength, ringFlare) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Soft rose-gold ambient spotlight glow
    const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 1.25);
    grad.addColorStop(0, `rgba(255, 232, 200, ${(0.32 * strength).toFixed(3)})`);
    grad.addColorStop(0.28, `rgba(244, 114, 182, ${(0.18 * strength).toFixed(3)})`);
    grad.addColorStop(0.65, `rgba(192, 132, 252, ${(0.06 * strength).toFixed(3)})`);
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, radius * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // Extra radiant golden bloom & cross-star flare on the RING landmark (matching 00:11–00:12!)
    if (ringFlare > 0.02) {
      const fGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 1.45);
      fGrad.addColorStop(0, `rgba(255, 250, 224, ${(0.72 * ringFlare).toFixed(3)})`);
      fGrad.addColorStop(0.22, `rgba(253, 212, 128, ${(0.46 * ringFlare).toFixed(3)})`);
      fGrad.addColorStop(0.55, `rgba(245, 158, 11, ${(0.14 * ringFlare).toFixed(3)})`);
      fGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.arc(sx, sy, radius * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Delicate 4-point golden lens sparkle ray
      ctx.strokeStyle = `rgba(255, 246, 210, ${(0.45 * ringFlare).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      const rayLen = radius * (0.7 + 0.3 * ringFlare);
      ctx.beginPath();
      ctx.moveTo(sx - rayLen, sy);
      ctx.lineTo(sx + rayLen, sy);
      ctx.moveTo(sx, sy - rayLen * 0.72);
      ctx.lineTo(sx, sy + rayLen * 0.72);
      ctx.stroke();
    }

    // Floating twinkling motes
    const t = state.clock;
    for (let i = 0; i < sparkles.length; i++) {
      const sp = sparkles[i];
      const ang = sp.angle + t * 0.28 * sp.speed;
      const d = radius * sp.dist * (0.72 + 0.24 * Math.sin(t * sp.speed + sp.phase));
      const px = sx + Math.cos(ang) * d;
      const py = sy + Math.sin(ang) * d;
      const alpha = (0.28 + 0.58 * (0.5 + 0.5 * Math.sin(t * 2.5 * sp.speed + sp.phase))) * strength;

      ctx.fillStyle = i % 2 === 0
        ? `rgba(255, 242, 204, ${alpha.toFixed(3)})`
        : `rgba(255, 182, 224, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, sp.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function updateTooltip(sx, sy, viewW, viewH) {
    const show = state.spotStrength > 0.45 && state.zoom > 1.4 && state.zoom < 18;
    if (!show) {
      langTooltip.classList.remove("visible");
      return;
    }

    let langName, phrase;
    if (!state.pointerInside && state.autoPlay && state.forcedTooltipLang !== null) {
      const item = LANGUAGES[state.forcedTooltipLang] || LANGUAGES[0];
      langName = item.lang;
      phrase = item.text;
    } else {
      const hit = findWordAt(state.spotX, state.spotY);
      if (!hit) {
        langTooltip.classList.remove("visible");
        return;
      }
      langName = hit.metric.lang;
      phrase = hit.metric.text;
    }

    tooltipLang.textContent = langName;
    tooltipPhrase.textContent = phrase;

    const tipW = langTooltip.offsetWidth || 160;
    const tipH = langTooltip.offsetHeight || 28;
    let tx = sx + 20;
    let ty = sy + 14;

    if (tx + tipW > viewW - 10) tx = sx - tipW - 16;
    if (tx < 10) tx = 10;
    if (ty + tipH > viewH - 54) ty = sy - tipH - 14;
    if (ty < 46) ty = 46;

    langTooltip.style.transform = `translate(${Math.round(tx)}px, ${Math.round(ty)}px)`;
    langTooltip.classList.add("visible");
  }

  // -----------------------------------------------------------------------
  // ANIMATION LOOP
  // -----------------------------------------------------------------------
  let lastTs = performance.now();

  function tick(ts) {
    const dt = Math.min((ts - lastTs) / 1000, 0.05);
    lastTs = ts;
    state.clock += dt;

    if (state.ready) {
      state.prevCamX = state.camX;
      state.prevCamY = state.camY;
      state.prevZoom = state.zoom;

      if (state.autoPlay) {
        state.elapsed = (state.elapsed + dt) % CONFIG.totalDurationSec;
        const tl = evaluateTimeline(state.elapsed);

        state.camX = lerp(state.camX, tl.camX, 0.18);
        state.camY = lerp(state.camY, tl.camY, 0.18);
        state.zoom = Math.exp(lerp(Math.log(state.zoom), Math.log(tl.zoom), 0.18));
        state.ringFlare = lerp(state.ringFlare, tl.ringFlare, 0.16);
        state.forcedTooltipLang = tl.forcedLang;

        if (state.pointerInside) {
          state.spotX = lerp(state.spotX, state.pointerWorldX, 0.28);
          state.spotY = lerp(state.spotY, state.pointerWorldY, 0.28);
          state.spotStrength = lerp(state.spotStrength, 1.0, 0.20);
          state.cursorVisible = 1.0;
        } else {
          state.spotX = lerp(state.spotX, tl.spotX, 0.18);
          state.spotY = lerp(state.spotY, tl.spotY, 0.18);
          state.spotStrength = lerp(state.spotStrength, tl.spotStrength, 0.15);
          state.cursorVisible = lerp(state.cursorVisible, tl.cursorVisible, 0.16);
        }

        // Dynamic visible word counter matching 38 -> 96 -> 676 -> 5,204 -> 7,188
        const visibleRatio = clamp(1 / (state.zoom * state.zoom), 0.0052, 1.0);
        const visibleWords = Math.max(36, Math.round(totalWords * visibleRatio));
        hudCounts.textContent = `words ${visibleWords.toLocaleString()} · langs ${LANGUAGES.length}`;

        const secInt = String(Math.floor(state.elapsed)).padStart(2, "0");
        hudTime.textContent = `${secInt}:21`;
        hudPhaseText.textContent = state.pointerInside ? "INTERACTIVE · colour · shine" : tl.phaseLabel;
        hudZoom.textContent = `zoom ${state.zoom.toFixed(1)}×`;
        chapterFill.style.width = `${(tl.p * 100).toFixed(2)}%`;

        if (tl.caption !== state.lastCaption) {
          state.lastCaption = tl.caption;
          if (tl.caption) {
            floatingCaption.textContent = tl.caption;
            floatingCaption.classList.add("visible");
          } else {
            floatingCaption.classList.remove("visible");
          }
        }

        if (tl.chapter !== state.activeChapter) {
          state.activeChapter = tl.chapter;
          chapterBtns.forEach((btn) => {
            btn.classList.toggle("active", btn.dataset.chapter === tl.chapter);
          });
        }

        updateCodeTerminal(tl.p, tl.statusShort);
      } else {
        state.camX = lerp(state.camX, state.targetCamX, 0.15);
        state.camY = lerp(state.camY, state.targetCamY, 0.15);
        state.zoom = Math.exp(lerp(Math.log(state.zoom), Math.log(state.targetZoom), 0.15));
        state.ringFlare = lerp(state.ringFlare, 0, 0.12);

        if (state.pointerInside) {
          state.spotX = lerp(state.spotX, state.pointerWorldX, 0.28);
          state.spotY = lerp(state.spotY, state.pointerWorldY, 0.28);
          state.spotStrength = lerp(state.spotStrength, 1.0, 0.20);
          state.cursorVisible = 1.0;
        } else {
          state.spotStrength = lerp(state.spotStrength, state.zoom > 1.8 ? 0.85 : 0.0, 0.08);
          state.cursorVisible = lerp(state.cursorVisible, 0, 0.12);
        }

        const visibleRatio = clamp(1 / (state.zoom * state.zoom), 0.0052, 1.0);
        const visibleWords = Math.max(36, Math.round(totalWords * visibleRatio));
        hudCounts.textContent = `words ${visibleWords.toLocaleString()} · langs ${LANGUAGES.length}`;
        hudPhaseText.textContent = "FREE EXPLORE · colour · shine";
        hudZoom.textContent = `zoom ${state.zoom.toFixed(1)}×`;
        floatingCaption.classList.remove("visible");
      }

      // Compute smooth camera velocities for motion blur
      state.velPanX = lerp(state.velPanX, state.camX - state.prevCamX, 0.45);
      state.velPanY = lerp(state.velPanY, state.camY - state.prevCamY, 0.45);
      state.velZoom = lerp(state.velZoom, Math.log(state.zoom / Math.max(0.01, state.prevZoom)), 0.45);

      renderFrame();
    }

    requestAnimationFrame(tick);
  }

  // -----------------------------------------------------------------------
  // INTERACTION CONTROLS
  // -----------------------------------------------------------------------
  function setAutoPlay(enabled) {
    state.autoPlay = enabled;
    playPauseIcon.textContent = enabled ? "❚❚" : "▶";
    if (!enabled) {
      state.targetCamX = state.camX;
      state.targetCamY = state.camY;
      state.targetZoom = state.zoom;
    }
  }

  btnPlayPause.addEventListener("click", () => setAutoPlay(!state.autoPlay));
  btnToggleCode.addEventListener("click", () => pageShell.classList.toggle("cinema-mode"));

  const CHAPTER_TIMES = {
    word: 0.0,
    portrait: 4.9,
    eye: 6.9,
    lips: 9.7,
    ring: 11.9,
    hair: 14.1,
    loop: 18.6
  };

  chapterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const ch = btn.dataset.chapter;
      if (ch in CHAPTER_TIMES) {
        state.elapsed = CHAPTER_TIMES[ch];
        setAutoPlay(true);
        const tl = evaluateTimeline(state.elapsed);
        state.camX = tl.camX;
        state.camY = tl.camY;
        state.zoom = tl.zoom;
        state.spotX = tl.spotX;
        state.spotY = tl.spotY;
      }
    });
  });

  function updatePointerCoords(clientX, clientY) {
    const rect = stageCard.getBoundingClientRect();
    state.pointerScreenX = clientX - rect.left;
    state.pointerScreenY = clientY - rect.top;
    const wPos = screenToWorld(state.pointerScreenX, state.pointerScreenY, rect.width, rect.height);
    state.pointerWorldX = clamp(wPos.u, 0, 1);
    state.pointerWorldY = clamp(wPos.v, 0, 1);
  }

  stageCard.addEventListener("pointerenter", (e) => {
    state.pointerInside = true;
    updatePointerCoords(e.clientX, e.clientY);
  });

  stageCard.addEventListener("pointerleave", () => {
    state.pointerInside = false;
    state.isDragging = false;
  });

  stageCard.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button") || e.target.closest("label") || e.target.closest(".chapter-bar")) return;
    state.isDragging = true;
    state.dragStartX = e.clientX;
    state.dragStartY = e.clientY;
    state.dragCamStartX = state.camX;
    state.dragCamStartY = state.camY;
    updatePointerCoords(e.clientX, e.clientY);
    if (state.zoom > 1.15) setAutoPlay(false);
  });

  window.addEventListener("pointermove", (e) => {
    if (!state.pointerInside && !state.isDragging) return;
    updatePointerCoords(e.clientX, e.clientY);
    if (state.isDragging && !state.autoPlay) {
      const rect = stageCard.getBoundingClientRect();
      const scale = Math.min(rect.width, rect.height) * state.zoom;
      const dx = (e.clientX - state.dragStartX) / scale;
      const dy = (e.clientY - state.dragStartY) / scale;
      state.targetCamX = clamp(state.dragCamStartX - dx, 0.05, 0.95);
      state.targetCamY = clamp(state.dragCamStartY - dy, 0.05, 0.95);
    }
  });

  window.addEventListener("pointerup", () => { state.isDragging = false; });

  stageCard.addEventListener("wheel", (e) => {
    e.preventDefault();
    setAutoPlay(false);
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    state.targetZoom = clamp(state.targetZoom * factor, 0.95, 45.0);
    if (e.deltaY < 0 && state.pointerInside) {
      state.targetCamX = lerp(state.targetCamX, state.pointerWorldX, 0.14);
      state.targetCamY = lerp(state.targetCamY, state.pointerWorldY, 0.14);
    }
  }, { passive: false });

  stageCard.addEventListener("dblclick", (e) => {
    if (e.target.closest("button") || e.target.closest("label") || e.target.closest(".chapter-bar")) return;
    setAutoPlay(false);
    updatePointerCoords(e.clientX, e.clientY);
    if (state.targetZoom > 1.8) {
      state.targetZoom = 1.0;
      state.targetCamX = 0.5;
      state.targetCamY = 0.5;
    } else {
      state.targetZoom = 3.5;
      state.targetCamX = state.pointerWorldX;
      state.targetCamY = state.pointerWorldY;
    }
  });

  photoUpload.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => loadPortraitFromSrc(ev.target.result);
    reader.readAsDataURL(file);
  });

  btnSnapshot.addEventListener("click", () => {
    const link = document.createElement("a");
    link.download = "love-letter-portrait.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  });

  // -----------------------------------------------------------------------
  // BOOT
  // -----------------------------------------------------------------------
  function loadPortraitFromSrc(src) {
    loaderOverlay.classList.remove("hidden");
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      requestAnimationFrame(() => {
        extractImageData(img);
        buildTypographicPortrait();
        state.ready = true;
        state.elapsed = 0;
        state.camX = CONFIG.landmarks.word.x;
        state.camY = CONFIG.landmarks.word.y;
        state.zoom = CONFIG.landmarks.word.zoom;
        loaderOverlay.classList.add("hidden");
      });
    };
    img.onerror = () => {
      if (src !== "assets/portrait.jpg") loadPortraitFromSrc("assets/portrait.jpg");
    };
    img.src = src;
  }

  const startSrc = window.EMBEDDED_PORTRAIT_DATA_URI || "assets/portrait.jpg";
  if (document.fonts && document.fonts.ready) {
    Promise.race([document.fonts.ready, new Promise((res) => setTimeout(res, 650))]).then(() => {
      loadPortraitFromSrc(startSrc);
    });
  } else {
    loadPortraitFromSrc(startSrc);
  }

  requestAnimationFrame(tick);
})();
