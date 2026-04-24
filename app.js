(function () {
  const INIT_KEYS = ["systemd", "sysv", "upstart"];
  let currentInit = "systemd";
  let timingMode = "simulated";
  let stepIndex = 0;
  let playTimer = null;

  const els = {
    segBtns: document.querySelectorAll(".seg-btn"),
    timeline: document.getElementById("timeline"),
    phaseBadge: document.getElementById("phase-badge"),
    stepTitle: document.getElementById("step-title"),
    stepSummary: document.getElementById("step-summary"),
    metaComponent: document.getElementById("meta-component"),
    metaPid: document.getElementById("meta-pid"),
    metaTime: document.getElementById("meta-time"),
    miniLegend: document.getElementById("mini-legend"),
    progressBar: document.getElementById("progress-bar"),
    timingBar: document.getElementById("timing-bar"),
    timingDetail: document.getElementById("timing-detail"),
    graphHost: document.getElementById("graph-svg-host"),
    graphCaption: document.getElementById("graph-caption"),
    graphTitle: document.getElementById("graph-title"),
    btnReset: document.getElementById("btn-reset"),
    btnPrev: document.getElementById("btn-prev"),
    btnNext: document.getElementById("btn-next"),
    btnPlay: document.getElementById("btn-play"),
    speed: document.getElementById("speed"),
    timingModeBtns: document.querySelectorAll("[data-timing-mode]"),
    btnExportSvg: document.getElementById("btn-export-svg"),
    btnExportPng: document.getElementById("btn-export-png"),
    analyzePre: document.getElementById("analyze-pre"),
    analyzeTitle: document.getElementById("analyze-title"),
    analyzeNote: document.getElementById("analyze-note"),
  };

  function getStepDuration(step) {
    if (
      timingMode === "real" &&
      typeof REAL_BOOT_TIMINGS_MS !== "undefined" &&
      REAL_BOOT_TIMINGS_MS[currentInit] &&
      typeof REAL_BOOT_TIMINGS_MS[currentInit][step.id] === "number"
    ) {
      const ms = REAL_BOOT_TIMINGS_MS[currentInit][step.id];
      return ms > 0 ? ms : 1000;
    }
    const n = step && typeof step.durationMs === "number" ? step.durationMs : 1000;
    return n > 0 ? n : 1000;
  }

  function formatSec(ms) {
    return (ms / 1000).toFixed(1) + "s";
  }

  function sequenceTotalMs(seq) {
    return seq.reduce((acc, s) => acc + getStepDuration(s), 0);
  }

  function cumulativeThrough(seq, indexInclusive) {
    let t = 0;
    for (let i = 0; i <= indexInclusive && i < seq.length; i++) t += getStepDuration(seq[i]);
    return t;
  }

  function phaseToTimingClass(phase) {
    return "timing-seg--" + phaseToLegendClass(phase);
  }

  function renderTimingBar() {
    if (!els.timingBar) return;
    const seq = getSequence();
    const total = sequenceTotalMs(seq);
    els.timingBar.innerHTML = "";
    els.timingBar.setAttribute(
      "aria-label",
      "Boot time segments (" +
        (timingMode === "real" ? "real sample" : "simulated") +
        "): total ~" +
        formatSec(total)
    );
    seq.forEach((step, i) => {
      const dur = getStepDuration(step);
      const pct = total > 0 ? (dur / total) * 100 : 0;
      const seg = document.createElement("div");
      seg.className = "timing-seg " + phaseToTimingClass(step.phase);
      seg.style.width = pct + "%";
      seg.title = step.title + ": ~" + formatSec(dur);
      if (i === stepIndex) seg.classList.add("is-active");
      els.timingBar.appendChild(seg);
    });
  }

  function renderTimingDetail() {
    if (!els.timingDetail) return;
    const seq = getSequence();
    const step = seq[stepIndex];
    if (!step) {
      els.timingDetail.textContent = "";
      return;
    }
    const total = sequenceTotalMs(seq);
    const cum = cumulativeThrough(seq, stepIndex);
    const dur = getStepDuration(step);
    els.timingDetail.textContent =
      "This step ~" +
      formatSec(dur) +
      " · cumulative ~" +
      formatSec(cum) +
      " · total ~" +
      formatSec(total);
  }

  function renderDependencyGraph() {
    if (!els.graphHost || typeof DEPENDENCY_GRAPHS === "undefined") return;
    const g = DEPENDENCY_GRAPHS[currentInit];
    if (!g) return;
    if (els.graphTitle) els.graphTitle.textContent = g.title;
    if (els.graphCaption) els.graphCaption.textContent = g.caption;
    els.graphHost.innerHTML = "";

    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", g.viewBox);
    svg.setAttribute("class", "dep-svg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", g.title);

    const defs = document.createElementNS(ns, "defs");
    const marker = document.createElementNS(ns, "marker");
    marker.setAttribute("id", "dep-arrow");
    marker.setAttribute("markerWidth", "10");
    marker.setAttribute("markerHeight", "7");
    marker.setAttribute("refX", "9");
    marker.setAttribute("refY", "3.5");
    marker.setAttribute("orient", "auto");
    const poly = document.createElementNS(ns, "polygon");
    poly.setAttribute("points", "0 0, 10 3.5, 0 7");
    poly.setAttribute("fill", "rgba(232, 236, 244, 0.45)");
    marker.appendChild(poly);
    defs.appendChild(marker);
    svg.appendChild(defs);

    const nodeMap = {};
    g.nodes.forEach((n) => {
      nodeMap[n.id] = n;
    });

    g.edges.forEach((e) => {
      const A = nodeMap[e.from];
      const B = nodeMap[e.to];
      if (!A || !B) return;
      const x1 = A.x + A.w;
      const y1 = A.y + A.h / 2;
      const x2 = B.x;
      const y2 = B.y + B.h / 2;
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", x1);
      line.setAttribute("y1", y1);
      line.setAttribute("x2", x2);
      line.setAttribute("y2", y2);
      line.setAttribute("stroke", "rgba(255, 255, 255, 0.28)");
      line.setAttribute("stroke-width", "1.5");
      if (e.dashed) line.setAttribute("stroke-dasharray", "4 4");
      line.setAttribute("marker-end", "url(#dep-arrow)");
      svg.appendChild(line);
    });

    g.nodes.forEach((n) => {
      const rect = document.createElementNS(ns, "rect");
      rect.setAttribute("x", n.x);
      rect.setAttribute("y", n.y);
      rect.setAttribute("width", n.w);
      rect.setAttribute("height", n.h);
      rect.setAttribute("rx", "6");
      rect.setAttribute("fill", "rgba(19, 24, 32, 0.98)");
      rect.setAttribute("stroke", "rgba(255, 255, 255, 0.18)");
      svg.appendChild(rect);
    });

    g.nodes.forEach((n) => {
      const text = document.createElementNS(ns, "text");
      text.setAttribute("x", n.x + n.w / 2);
      text.setAttribute("y", n.y + n.h / 2 + 4);
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("fill", "#e8ecf4");
      text.setAttribute("font-family", "IBM Plex Mono, ui-monospace, monospace");
      text.setAttribute("font-size", "10");
      text.textContent = n.label;
      svg.appendChild(text);
    });

    els.graphHost.appendChild(svg);
  }

  function updateTimingPanelCopy() {
    const h = document.getElementById("timing-heading");
    const n = document.getElementById("timing-note");
    if (timingMode === "simulated") {
      if (h) h.textContent = "Boot timing (simulated)";
      if (n)
        n.innerHTML =
          'Uses each step’s <code>durationMs</code> in the project — illustrative, not measured here.';
    } else {
      if (h) h.textContent = "Boot timing (real sample)";
      if (n)
        n.innerHTML =
          'Uses <code>REAL_BOOT_TIMINGS_MS</code> (sample shaped like a real Linux boot). Not from this browser. Run <code>systemd-analyze</code> on Linux for your machine.';
    }
  }

  function setTimingMode(mode) {
    if (mode !== "simulated" && mode !== "real") return;
    timingMode = mode;
    els.timingModeBtns.forEach(function (b) {
      const on = b.getAttribute("data-timing-mode") === mode;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    updateTimingPanelCopy();
    renderTimeline();
    updateUI();
  }

  function renderAnalyzePanel() {
    if (!els.analyzePre) return;
    if (currentInit === "systemd" && typeof SYSTEMD_ANALYZE_SAMPLE !== "undefined") {
      els.analyzePre.textContent = SYSTEMD_ANALYZE_SAMPLE;
      els.analyzePre.classList.remove("is-muted");
      if (els.analyzeTitle) els.analyzeTitle.textContent = "systemd-analyze (sample)";
      if (els.analyzeNote)
        els.analyzeNote.textContent =
          "Example output from a Fedora-style install. Not live — paste your own `systemd-analyze` results from Linux to compare.";
    } else {
      els.analyzePre.textContent =
        "systemd-analyze only applies to systems using systemd(1) as PID 1.\n\n" +
        "Select “systemd” above to see sample output for systemd-analyze, systemd-analyze blame, and systemd-analyze critical-chain.\n\n" +
        "On SysV init, inspect /var/log/boot.log or dmesg. On Upstart, use initctl(8) and logs under /var/log/upstart/.";
      els.analyzePre.classList.add("is-muted");
      if (els.analyzeTitle) els.analyzeTitle.textContent = "systemd-analyze";
      if (els.analyzeNote)
        els.analyzeNote.textContent =
          "Not applicable while SysV or Upstart is selected — sample text is systemd-specific.";
    }
  }

  function exportGraphAsSvg() {
    const svgEl = els.graphHost && els.graphHost.querySelector("svg");
    if (!svgEl) return;
    const clone = svgEl.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    if (!clone.getAttribute("xmlns:xlink")) {
      clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    }
    const svgStr = new XMLSerializer().serializeToString(clone);
    const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "linux-boot-graph-" + currentInit + ".svg";
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportGraphAsPng() {
    const svgEl = els.graphHost && els.graphHost.querySelector("svg");
    if (!svgEl) {
      return;
    }
    const vb = (svgEl.getAttribute("viewBox") || "0 0 560 132").trim().split(/[\s,]+/).map(parseFloat);
    const w = vb[2] || 560;
    const h = vb[3] || 132;
    const scale = 3;
    const clone = svgEl.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(w));
    clone.setAttribute("height", String(h));
    const svgStr = new XMLSerializer().serializeToString(clone);
    const dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgStr);
    const img = new Image();
    img.onload = function () {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = w * scale;
        canvas.height = h * scale;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          exportGraphAsSvg();
          return;
        }
        ctx.scale(scale, scale);
        ctx.fillStyle = "#0c0e12";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(function (blob) {
          if (!blob) {
            exportGraphAsSvg();
            return;
          }
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "linux-boot-graph-" + currentInit + ".png";
          a.click();
          URL.revokeObjectURL(a.href);
        }, "image/png");
      } catch (err) {
        exportGraphAsSvg();
      }
    };
    img.onerror = function () {
      exportGraphAsSvg();
    };
    img.src = dataUrl;
  }

  function getSequence() {
    return BOOT_SEQUENCES[currentInit] || [];
  }

  function phaseToLegendClass(phase) {
    const p = (phase || "").toLowerCase();
    if (p.includes("firmware")) return "fw";
    if (p.includes("bootloader")) return "bl";
    if (p.includes("handoff")) return "init";
    if (p.includes("kernel")) return "kern";
    if (p.includes("systemd") || p.includes("sysv") || p.includes("upstart")) return "init";
    return "init";
  }

  function renderLegend() {
    els.miniLegend.innerHTML = LEGEND_ITEMS.map(
      (item) =>
        `<span class="legend-dot ${item.key}"><span></span>${item.label}</span>`
    ).join("");
  }

  function renderTimeline() {
    const seq = getSequence();
    els.timeline.innerHTML = "";
    seq.forEach((step, i) => {
      const li = document.createElement("li");
      if (i === stepIndex) li.classList.add("active");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.setAttribute("aria-current", i === stepIndex ? "step" : "false");
      const num = document.createElement("span");
      num.className = "tl-num";
      num.textContent = String(i + 1).padStart(2, "0");
      const body = document.createElement("div");
      body.className = "tl-body";
      const strong = document.createElement("strong");
      strong.textContent = step.title;
      const span = document.createElement("span");
      span.textContent = step.phase + " · " + step.component;
      const time = document.createElement("span");
      time.className = "tl-time";
      const cum = cumulativeThrough(seq, i);
      time.textContent = "~" + formatSec(getStepDuration(step)) + " · ∑ " + formatSec(cum);
      body.appendChild(strong);
      body.appendChild(span);
      body.appendChild(time);
      btn.appendChild(num);
      btn.appendChild(body);
      btn.addEventListener("click", () => {
        stepIndex = i;
        stopPlay();
        updateUI();
      });
      li.appendChild(btn);
      els.timeline.appendChild(li);
    });
  }

  function updateDetail() {
    const seq = getSequence();
    const step = seq[stepIndex];
    if (!step) return;

    els.phaseBadge.textContent = step.phase;
    els.stepTitle.textContent = step.title;
    els.stepSummary.textContent = step.summary;
    els.metaComponent.textContent = step.component;
    els.metaPid.textContent = "PID " + step.pidHint;
    if (els.metaTime) {
      const seq = getSequence();
      const total = sequenceTotalMs(seq);
      const cum = cumulativeThrough(seq, stepIndex);
      els.metaTime.textContent =
        "Δ " + formatSec(getStepDuration(step)) + " · ∑ " + formatSec(cum) + " / " + formatSec(total);
    }

    const card = document.getElementById("diagram-card");
    const cls = phaseToLegendClass(step.phase);
    card.dataset.phase = cls;
  }

  function updateProgress() {
    const seq = getSequence();
    const pct = seq.length ? ((stepIndex + 1) / seq.length) * 100 : 0;
    els.progressBar.style.width = pct + "%";
    els.progressBar.setAttribute("aria-valuenow", Math.round(pct));
    els.progressBar.setAttribute("aria-valuemax", "100");
  }

  function updateButtons() {
    const seq = getSequence();
    const last = seq.length - 1;
    els.btnPrev.disabled = stepIndex <= 0;
    els.btnNext.disabled = stepIndex >= last;
  }

  function updateTimelineActive() {
    const items = els.timeline.querySelectorAll("li");
    items.forEach((li, i) => {
      li.classList.toggle("active", i === stepIndex);
      const btn = li.querySelector("button");
      if (btn) btn.setAttribute("aria-current", i === stepIndex ? "step" : "false");
    });
  }

  function updateUI() {
    updateDetail();
    updateProgress();
    updateButtons();
    updateTimelineActive();
    renderTimingBar();
    renderTimingDetail();
  }

  function setInit(init) {
    if (!INIT_KEYS.includes(init)) return;
    currentInit = init;
    stepIndex = 0;
    els.segBtns.forEach((b) => {
      const on = b.dataset.init === init;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    renderTimeline();
    renderDependencyGraph();
    renderAnalyzePanel();
    updateUI();
  }

  function stopPlay() {
    if (playTimer) {
      clearInterval(playTimer);
      playTimer = null;
    }
    els.btnPlay.setAttribute("aria-pressed", "false");
    els.btnPlay.textContent = "Play";
  }

  function startPlay() {
    const seq = getSequence();
    if (!seq.length) return;
    stopPlay();
    els.btnPlay.setAttribute("aria-pressed", "true");
    els.btnPlay.textContent = "Pause";
    const ms = parseFloat(els.speed.value) * 1000;
    playTimer = window.setInterval(() => {
      if (stepIndex >= seq.length - 1) {
        stopPlay();
        return;
      }
      stepIndex += 1;
      updateUI();
    }, ms);
  }

  function togglePlay() {
    if (els.btnPlay.getAttribute("aria-pressed") === "true") {
      stopPlay();
    } else {
      if (stepIndex >= getSequence().length - 1) stepIndex = 0;
      startPlay();
    }
  }

  els.segBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      stopPlay();
      setInit(btn.dataset.init);
    });
  });

  els.btnReset.addEventListener("click", () => {
    stopPlay();
    stepIndex = 0;
    updateUI();
  });

  els.btnPrev.addEventListener("click", () => {
    stopPlay();
    if (stepIndex > 0) {
      stepIndex -= 1;
      updateUI();
    }
  });

  els.btnNext.addEventListener("click", () => {
    stopPlay();
    const seq = getSequence();
    if (stepIndex < seq.length - 1) {
      stepIndex += 1;
      updateUI();
    }
  });

  els.btnPlay.addEventListener("click", togglePlay);

  els.speed.addEventListener("change", () => {
    if (els.btnPlay.getAttribute("aria-pressed") === "true") {
      startPlay();
    }
  });

  els.timingModeBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      stopPlay();
      setTimingMode(btn.getAttribute("data-timing-mode"));
    });
  });

  if (els.btnExportSvg) {
    els.btnExportSvg.addEventListener("click", exportGraphAsSvg);
  }
  if (els.btnExportPng) {
    els.btnExportPng.addEventListener("click", exportGraphAsPng);
  }

  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select")) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      els.btnNext.click();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      els.btnPrev.click();
    } else if (e.key === " ") {
      e.preventDefault();
      togglePlay();
    } else if (e.key === "1") {
      stopPlay();
      setInit("systemd");
    } else if (e.key === "2") {
      stopPlay();
      setInit("sysv");
    } else if (e.key === "3") {
      stopPlay();
      setInit("upstart");
    }
  });

  renderLegend();
  updateTimingPanelCopy();
  setInit("systemd");
})();
