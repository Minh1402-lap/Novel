/* =========================================================
   Hỏa Ảnh: Những kẻ không có tên — Reader Application
   ========================================================= */

const STORAGE_SETTINGS_KEY = "anbu_reader_settings_v1";
const STORAGE_PROGRESS_KEY = "anbu_reader_progress_v1";

const THEME_ORDER = ["anbu-dark", "slate-dusk", "paper-light", "antique-paper"];
const THEME_LABELS = {
  "anbu-dark": "Tối Ám Bộ",
  "slate-dusk": "Xám Đêm",
  "paper-light": "Giấy Ngà",
  "antique-paper": "Giấy Cổ",
};

const DEFAULT_SETTINGS = {
  theme: "anbu-dark",
  font: "serif",
  fontSize: 19,
  width: "66ch",
  lineHeight: "1.75",
};

const state = {
  library: null,
  currentStory: null,
  currentChapter: null,
  currentView: "library", // "library" | "toc" | "reader"
  tocFilter: "all",
  settings: loadSettings(),
  progress: loadProgress(),
  observer: null,
  lastScrollY: 0,
};

// DOM Elements
const els = {
  header: document.getElementById("app-header"),
  progressBar: document.getElementById("reading-progress-bar"),
  progressFill: document.getElementById("reading-progress-fill"),
  brandBtn: document.getElementById("brand-btn"),
  headerReaderMeta: document.getElementById("header-reader-meta"),
  headerChapterTitle: document.getElementById("header-chapter-title"),
  btnBackToc: document.getElementById("btn-back-toc"),
  btnBackLibrary: document.getElementById("btn-back-library"),
  btnQuickTheme: document.getElementById("btn-quick-theme"),
  btnOpenSettings: document.getElementById("btn-open-settings"),
  btnCloseSettings: document.getElementById("btn-close-settings"),
  settingsBackdrop: document.getElementById("settings-backdrop"),
  settingsPanel: document.getElementById("settings-panel"),

  viewLibrary: document.getElementById("view-library"),
  viewToc: document.getElementById("view-toc"),
  viewReader: document.getElementById("view-reader"),

  previewNoticeText: document.getElementById("preview-notice-text"),
  libraryCountMeta: document.getElementById("library-count-meta"),
  libraryGrid: document.getElementById("library-grid"),

  tocStoryCard: document.getElementById("toc-story-card"),
  tocArcsContainer: document.getElementById("toc-arcs-container"),

  sectionJumpSelect: document.getElementById("section-jump-select"),
  readerArcLabel: document.getElementById("reader-arc-label"),
  readerChapterTitle: document.getElementById("reader-chapter-title"),
  readerChapterMeta: document.getElementById("reader-chapter-meta"),
  readerBody: document.getElementById("reader-body"),
  readerEndingBox: document.getElementById("reader-ending-box"),

  btnPrevChapter: document.getElementById("btn-prev-chapter"),
  prevChapterName: document.getElementById("prev-chapter-name"),
  btnTocFooter: document.getElementById("btn-toc-footer"),
  btnNextChapter: document.getElementById("btn-next-chapter"),
  nextChapterName: document.getElementById("next-chapter-name"),

  rangeFontSize: document.getElementById("range-font-size"),
  valFontSize: document.getElementById("val-font-size"),
  btnFontDec: document.getElementById("btn-font-dec"),
  btnFontInc: document.getElementById("btn-font-inc"),
  btnResetSettings: document.getElementById("btn-reset-settings"),
  toast: document.getElementById("toast"),
};

// ---------------- Storage Helpers ----------------
function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(state.settings));
  } catch {
    // Ignore storage quota errors
  }
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRESS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveProgress(storyId, entry) {
  state.progress[storyId] = {
    ...state.progress[storyId],
    ...entry,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORAGE_PROGRESS_KEY, JSON.stringify(state.progress));
  } catch {
    // Ignore
  }
}

// ---------------- Data Loading ----------------
async function loadLibrary() {
  if (location.protocol !== "file:") {
    try {
      const res = await fetch("data/library.json");
      if (res.ok) return await res.json();
    } catch {
      // Fallback to bundle
    }
  }
  if (window.__READER_BUNDLE__?.library) {
    return window.__READER_BUNDLE__.library;
  }
  throw new Error("Không thể tải dữ liệu thư viện.");
}

async function loadChapterData(chMeta) {
  if (location.protocol !== "file:" && chMeta.dataPath) {
    try {
      const res = await fetch(chMeta.dataPath);
      if (res.ok) return await res.json();
    } catch {
      // Fallback to bundle
    }
  }
  if (window.__READER_BUNDLE__?.chapters?.[chMeta.id]) {
    return window.__READER_BUNDLE__.chapters[chMeta.id];
  }
  throw new Error(`Không thể tải dữ liệu chương ${chMeta.number}.`);
}

// ---------------- Apply Settings ----------------
function applySettings() {
  const s = state.settings;
  const root = document.documentElement;
  root.setAttribute("data-theme", s.theme);
  root.setAttribute("data-font", s.font);
  root.style.setProperty("--reader-size", `${s.fontSize}px`);
  root.style.setProperty("--reader-width", s.width);
  root.style.setProperty("--reader-lh", s.lineHeight);

  // Sync UI controls
  els.rangeFontSize.value = String(s.fontSize);
  els.valFontSize.textContent = `${s.fontSize}px`;

  document.querySelectorAll(".theme-chip").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.themeVal === s.theme);
  });
  document.querySelectorAll("[data-font-val]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.fontVal === s.font);
  });
  document.querySelectorAll("[data-width-val]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.widthVal === s.width);
  });
  document.querySelectorAll("[data-lh-val]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.lhVal === s.lineHeight);
  });
}

// ---------------- View Routing ----------------
function switchView(viewName) {
  state.currentView = viewName;
  const storyPath = state.currentStory ? `#/story/${encodeURIComponent(state.currentStory.id)}` : "#/";
  const route = viewName === "library" ? "#/" : viewName === "reader" ? `${storyPath}/chapter/${encodeURIComponent(state.currentChapter.id)}` : storyPath;
  history.replaceState(null, "", route);
  els.viewLibrary.classList.toggle("hidden", viewName !== "library");
  els.viewToc.classList.toggle("hidden", viewName !== "toc");
  els.viewReader.classList.toggle("hidden", viewName !== "reader");

  els.headerReaderMeta.classList.toggle("hidden", viewName !== "reader");
  els.progressBar.classList.toggle("active", viewName === "reader");
  els.header.classList.remove("header-autohide");

  if (viewName !== "reader" && state.observer) {
    state.observer.disconnect();
    state.observer = null;
  }
  window.scrollTo({ top: 0, behavior: "instant" });
}

// ---------------- Render Library ----------------
function renderLibrary() {
  const lib = state.library;
  els.previewNoticeText.textContent = lib.previewNotice;
  els.libraryCountMeta.textContent = `${lib.stories.length} bộ truyện`;
  els.libraryGrid.innerHTML = "";

  lib.stories.forEach((story) => {
    const prog = state.progress[story.id];
    const verifiedChapters = story.chapters.filter((c) => c.availability === "verified_prose");
    const firstVerified = verifiedChapters[0];
    const savedChapter = prog ? story.chapters.find((c) => c.id === prog.chapterId) : null;

    const card = document.createElement("article");
    card.className = "story-card";

    card.innerHTML = `
      <div class="story-card-top">
        <div class="story-emblem" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="28" height="28">
            <path d="M16 3L6 8.5V17.5C6 23.5 10.5 28 16 29.5C21.5 28 26 23.5 26 17.5V8.5L16 3Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
            <path d="M9.5 13.5L13.5 15L11 16.5Z" fill="currentColor"/>
            <path d="M22.5 13.5L18.5 15L21 16.5Z" fill="currentColor"/>
            <path d="M16 7.5V11.5M12 20.5C13.5 22 18.5 22 20 20.5" stroke="#B24141" stroke-width="1.6" stroke-linecap="round"/>
          </svg>
        </div>
        <div>
          <h2 class="story-title">${escapeHtml(story.title)}</h2>
          <p class="story-subtitle">${escapeHtml(story.subtitle)}</p>
        </div>
      </div>

      <div class="story-status-line">
        <span class="status-dot"></span>
        <span>${escapeHtml(story.statusLabel)}</span>
      </div>

      <p class="story-synopsis">${escapeHtml(story.synopsis)}</p>

      <div class="tag-row">
        ${story.tags.map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join("")}
      </div>

      <div class="card-actions">
        ${
          savedChapter
            ? `<button class="primary-btn" data-action="continue" type="button">Đọc tiếp Ch. ${savedChapter.number}${prog.percent ? ` (${prog.percent}%)` : ""}</button>`
            : firstVerified
            ? `<button class="primary-btn" data-action="start-verified" type="button">Đọc từ Ch. ${firstVerified.number}</button>`
            : ""
        }
        <button class="secondary-btn" data-action="open-toc" type="button">Mục lục Arc &amp; Chương</button>
      </div>
    `;

    card.querySelector('[data-action="open-toc"]').addEventListener("click", () => {
      openStoryToc(story.id);
    });

    const btnContinue = card.querySelector('[data-action="continue"]');
    if (btnContinue && savedChapter) {
      btnContinue.addEventListener("click", () => {
        state.currentStory = story;
        openChapter(savedChapter.id, true);
      });
    }

    const btnStart = card.querySelector('[data-action="start-verified"]');
    if (btnStart && firstVerified) {
      btnStart.addEventListener("click", () => {
        state.currentStory = story;
        openChapter(firstVerified.id, false);
      });
    }

    els.libraryGrid.appendChild(card);
  });
}

// ---------------- Render TOC ----------------
function openStoryToc(storyId) {
  const story = state.library.stories.find((s) => s.id === storyId);
  if (!story) return;
  state.currentStory = story;
  renderToc();
  switchView("toc");
}

function renderToc() {
  const story = state.currentStory;
  const prog = state.progress[story.id];
  const verifiedCount = story.chapters.filter((c) => c.availability === "verified_prose").length;

  els.tocStoryCard.innerHTML = `
    <h1>${escapeHtml(story.title)}</h1>
    <p class="story-subtitle">${escapeHtml(story.subtitle)}</p>
    <p class="story-synopsis" style="margin-top: 12px;">${escapeHtml(story.synopsis)}</p>
    <div class="toc-meta-list">
      <div class="toc-meta-item"><span>Trạng thái</span><strong>Đang cập nhật</strong></div>
      <div class="toc-meta-item"><span>Nguyên văn xác minh</span><strong>Ch. ${escapeHtml(story.verifiedFullTextRange)} (${verifiedCount} chương)</strong></div>
      <div class="toc-meta-item"><span>Mới có tóm tắt</span><strong>Ch. ${escapeHtml(story.summaryOnlyRange)}</strong></div>
      <div class="toc-meta-item"><span>Chương tiếp theo</span><strong>Ch. ${story.nextChapter}</strong></div>
    </div>
    ${
      prog?.chapterId
        ? `<button id="toc-resume-btn" class="primary-btn" style="width:100%;margin-top:16px;" type="button">Đọc tiếp Ch. ${prog.chapterNumber || ""}</button>`
        : ""
    }
  `;

  const resumeBtn = document.getElementById("toc-resume-btn");
  if (resumeBtn && prog?.chapterId) {
    resumeBtn.addEventListener("click", () => openChapter(prog.chapterId, true));
  }

  els.tocArcsContainer.innerHTML = "";

  story.arcs.forEach((arc) => {
    const arcChapters = arc.chapterIds
      .map((id) => story.chapters.find((c) => c.id === id))
      .filter(Boolean)
      .filter((c) => state.tocFilter === "all" || c.availability === "verified_prose");

    if (arcChapters.length === 0) return;

    const arcEl = document.createElement("div");
    arcEl.className = "arc-card";
    arcEl.innerHTML = `
      <div class="arc-header">
        <h3 class="arc-title">${escapeHtml(arc.title)}</h3>
        ${arc.note ? `<p class="arc-note">${escapeHtml(arc.note)}</p>` : ""}
      </div>
      <ul class="chapter-list"></ul>
    `;

    const ul = arcEl.querySelector(".chapter-list");
    arcChapters.forEach((ch) => {
      const isVerified = ch.availability === "verified_prose";
      const isCurrentSaved = prog?.chapterId === ch.id;
      const readMinutes = ch.wordCount ? Math.max(1, Math.round(ch.wordCount / 220)) : 0;

      const li = document.createElement("li");
      li.className = "chapter-row";
      li.innerHTML = `
        <button class="chapter-btn" type="button" ${isVerified ? "" : "disabled"}>
          <div class="chapter-btn-left">
            <span class="ch-num">CH.${String(ch.number).padStart(2, "0")}</span>
            <span class="ch-name">${escapeHtml(ch.title)}</span>
          </div>
          <div class="chapter-btn-right">
            ${isCurrentSaved ? `<span class="badge-reading">Đang đọc ${prog.percent || 0}%</span>` : ""}
            ${
              isVerified
                ? `<span class="ch-meta hide-sm">${ch.wordCount.toLocaleString("vi-VN")} từ • ~${readMinutes}p</span><span class="badge-verified">Nguyên văn</span>`
                : `<span class="badge-summary">Chưa có nguyên văn</span>`
            }
          </div>
        </button>
      `;

      if (isVerified) {
        li.querySelector(".chapter-btn").addEventListener("click", () => {
          openChapter(ch.id, isCurrentSaved);
        });
      }

      ul.appendChild(li);
    });

    els.tocArcsContainer.appendChild(arcEl);
  });
}

// ---------------- Render Reader ----------------
async function openChapter(chapterId, restorePosition = false) {
  const story = state.currentStory;
  const chMeta = story.chapters.find((c) => c.id === chapterId);
  if (!chMeta || chMeta.availability !== "verified_prose") {
    showToast("Chương này chưa có nguyên văn.");
    return;
  }

  try {
    const chData = await loadChapterData(chMeta);
    state.currentChapter = chData;
    renderReader(chData, story);
    switchView("reader");

    if (restorePosition && state.progress[story.id]?.chapterId === chapterId) {
      restoreReadingPosition(state.progress[story.id]);
    } else {
      saveProgress(story.id, {
        chapterId: chData.id,
        chapterNumber: chData.number,
        blockKey: "0-0",
        percent: 0,
      });
      updateProgressFill(0);
    }

    setupBlockObserver(story.id, chData);
  } catch (err) {
    showToast(err.message || "Lỗi tải chương.");
  }
}

function renderReader(chData, story) {
  const arc = story.arcs.find((a) => a.id === chData.arcId);
  const readMinutes = Math.max(1, Math.round((chData.wordCount || 0) / 220));

  els.headerChapterTitle.textContent = `Ch. ${chData.number}: ${chData.title}`;
  els.readerArcLabel.textContent = arc ? arc.title : "";
  els.readerChapterTitle.textContent = `Chương ${chData.number} — ${chData.title}`;
  els.readerChapterMeta.textContent = `${(chData.wordCount || 0).toLocaleString("vi-VN")} từ • ~${readMinutes} phút đọc • ${chData.sections.length} phân đoạn`;

  // Section Jump Dropdown
  const namedSections = chData.sections.filter((s) => s.heading);
  if (namedSections.length > 1) {
    els.sectionJumpSelect.innerHTML = namedSections
      .map((s) => `<option value="${s.id}">${escapeHtml(s.heading)}</option>`)
      .join("");
    els.sectionJumpSelect.classList.remove("hidden");
  } else {
    els.sectionJumpSelect.classList.add("hidden");
  }

  // Render Sections & Blocks
  els.readerBody.innerHTML = "";
  chData.sections.forEach((sec, secIdx) => {
    const secEl = document.createElement("section");
    secEl.className = "reader-section";
    secEl.id = sec.id;

    if (sec.heading) {
      const h2 = document.createElement("h2");
      h2.className = "reader-section-heading";
      h2.textContent = sec.heading;
      secEl.appendChild(h2);
    }

    sec.blocks.forEach((block, blkIdx) => {
      if (block.type === "scene_break") {
        const div = document.createElement("div");
        div.className = "scene-break";
        div.setAttribute("aria-hidden", "true");
        div.textContent = "• • •";
        secEl.appendChild(div);
      } else if (block.type === "image" && block.src) {
        const fig = document.createElement("figure");
        fig.className = "reader-figure";
        fig.dataset.blockKey = `${secIdx}-${blkIdx}`;

        const img = document.createElement("img");
        img.src = block.src;
        img.alt = block.alt || "";
        img.loading = "lazy";
        fig.appendChild(img);

        if (block.caption) {
          const cap = document.createElement("figcaption");
          cap.textContent = block.caption;
          fig.appendChild(cap);
        }
        secEl.appendChild(fig);
      } else {
        const p = document.createElement("p");
        p.className = "reader-paragraph";
        if (block.text.startsWith("—")) {
          p.classList.add("is-dialogue");
        }
        p.dataset.blockKey = `${secIdx}-${blkIdx}`;
        p.textContent = block.text;
        secEl.appendChild(p);
      }
    });

    els.readerBody.appendChild(secEl);
  });

  // Ending Line
  if (chData.endingLine) {
    els.readerEndingBox.textContent = chData.endingLine;
    els.readerEndingBox.classList.remove("hidden");
  } else {
    els.readerEndingBox.classList.add("hidden");
  }

  // Prev / Next Chapter Navigation
  const idx = story.chapters.findIndex((c) => c.id === chData.id);
  const prevCh = idx > 0 ? story.chapters[idx - 1] : null;
  const nextCh = idx < story.chapters.length - 1 ? story.chapters[idx + 1] : null;

  if (prevCh && prevCh.availability === "verified_prose") {
    els.btnPrevChapter.disabled = false;
    els.prevChapterName.textContent = `Ch. ${prevCh.number}: ${prevCh.title}`;
    els.btnPrevChapter.onclick = () => openChapter(prevCh.id, false);
  } else if (prevCh) {
    els.btnPrevChapter.disabled = true;
    els.prevChapterName.textContent = `Ch. ${prevCh.number} (Chưa có nguyên văn)`;
    els.btnPrevChapter.onclick = null;
  } else {
    els.btnPrevChapter.disabled = true;
    els.prevChapterName.textContent = "Đầu danh sách";
    els.btnPrevChapter.onclick = null;
  }

  if (nextCh && nextCh.availability === "verified_prose") {
    els.btnNextChapter.disabled = false;
    els.nextChapterName.textContent = `Ch. ${nextCh.number}: ${nextCh.title}`;
    els.btnNextChapter.onclick = () => openChapter(nextCh.id, false);
  } else {
    els.btnNextChapter.disabled = true;
    els.nextChapterName.textContent = `Ch. ${story.nextChapter} (Chưa phát hành)`;
    els.btnNextChapter.onclick = null;
  }
}

// ---------------- Progress Tracking ----------------
function setupBlockObserver(storyId, chData) {
  if (state.observer) state.observer.disconnect();

  const paragraphs = Array.from(els.readerBody.querySelectorAll("[data-block-key]"));
  if (paragraphs.length === 0) return;

  state.observer = new IntersectionObserver(
    (entries) => {
      const visible = entries.find((e) => e.isIntersecting);
      if (!visible) return;
      const key = visible.target.dataset.blockKey;
      const idx = paragraphs.indexOf(visible.target);
      const percent = Math.min(100, Math.max(0, Math.round(((idx + 1) / paragraphs.length) * 100)));

      saveProgress(storyId, {
        chapterId: chData.id,
        chapterNumber: chData.number,
        blockKey: key,
        percent,
      });
    },
    { rootMargin: "-20% 0px -65% 0px", threshold: 0 }
  );

  paragraphs.forEach((p) => state.observer.observe(p));
}

function restoreReadingPosition(prog) {
  if (!prog?.blockKey) return;
  requestAnimationFrame(() => {
    const target = els.readerBody.querySelector(`[data-block-key="${prog.blockKey}"]`);
    if (target) {
      target.scrollIntoView({ behavior: "instant", block: "center" });
      showToast(`Đã khôi phục vị trí đọc (${prog.percent || 0}%)`);
    }
  });
}

function updateProgressFill(percent) {
  els.progressFill.style.width = `${percent}%`;
}

// ---------------- Settings UI ----------------
function toggleSettings(forceOpen) {
  const shouldOpen =
    typeof forceOpen === "boolean" ? forceOpen : els.settingsPanel.classList.contains("hidden");
  els.settingsPanel.classList.toggle("hidden", !shouldOpen);
  els.settingsBackdrop.classList.toggle("hidden", !shouldOpen);
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    els.toast.classList.add("hidden");
  }, 2400);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ---------------- Event Bindings ----------------
function bindEvents() {
  els.brandBtn.addEventListener("click", () => {
    renderLibrary();
    switchView("library");
  });

  els.btnBackLibrary.addEventListener("click", () => {
    renderLibrary();
    switchView("library");
  });

  els.btnBackToc.addEventListener("click", () => {
    renderToc();
    switchView("toc");
  });

  els.btnTocFooter.addEventListener("click", () => {
    renderToc();
    switchView("toc");
  });

  els.sectionJumpSelect.addEventListener("change", (e) => {
    const target = document.getElementById(e.target.value);
    if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  // TOC filter pills
  document.querySelectorAll(".filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tocFilter = btn.dataset.filter;
      document.querySelectorAll(".filter-pill").forEach((b) => b.classList.toggle("active", b === btn));
      renderToc();
    });
  });

  // Quick theme cycle
  els.btnQuickTheme.addEventListener("click", () => {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(state.settings.theme) + 1) % THEME_ORDER.length];
    state.settings.theme = next;
    applySettings();
    saveSettings();
    showToast(`Nền đọc: ${THEME_LABELS[next] || next}`);
  });

  // Settings Panel
  els.btnOpenSettings.addEventListener("click", () => toggleSettings());
  els.btnCloseSettings.addEventListener("click", () => toggleSettings(false));
  els.settingsBackdrop.addEventListener("click", () => toggleSettings(false));

  document.querySelectorAll(".theme-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.theme = btn.dataset.themeVal;
      applySettings();
      saveSettings();
    });
  });

  document.querySelectorAll("[data-font-val]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.font = btn.dataset.fontVal;
      applySettings();
      saveSettings();
    });
  });

  document.querySelectorAll("[data-width-val]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.width = btn.dataset.widthVal;
      applySettings();
      saveSettings();
    });
  });

  document.querySelectorAll("[data-lh-val]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.lineHeight = btn.dataset.lhVal;
      applySettings();
      saveSettings();
    });
  });

  els.rangeFontSize.addEventListener("input", (e) => {
    state.settings.fontSize = Number(e.target.value);
    applySettings();
    saveSettings();
  });

  els.btnFontDec.addEventListener("click", () => {
    state.settings.fontSize = Math.max(16, state.settings.fontSize - 1);
    applySettings();
    saveSettings();
  });

  els.btnFontInc.addEventListener("click", () => {
    state.settings.fontSize = Math.min(24, state.settings.fontSize + 1);
    applySettings();
    saveSettings();
  });

  els.btnResetSettings.addEventListener("click", () => {
    state.settings = { ...DEFAULT_SETTINGS };
    applySettings();
    saveSettings();
    showToast("Đã đặt lại tùy chỉnh mặc định");
  });

  // Scroll progress & gentle header auto-hide in reader mode
  window.addEventListener(
    "scroll",
    () => {
      if (state.currentView !== "reader") return;
      const y = window.scrollY;
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docH > 0 ? Math.min(100, Math.max(0, (y / docH) * 100)) : 0;
      updateProgressFill(pct);

      if (y > 120 && y > state.lastScrollY + 12) {
        els.header.classList.add("header-autohide");
      } else if (y < state.lastScrollY - 8 || y < 80) {
        els.header.classList.remove("header-autohide");
      }
      state.lastScrollY = y;
    },
    { passive: true }
  );

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      toggleSettings(false);
    }
    if (state.currentView === "reader" && !["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) {
      if (e.key === "ArrowLeft" && !els.btnPrevChapter.disabled) {
        els.btnPrevChapter.click();
      } else if (e.key === "ArrowRight" && !els.btnNextChapter.disabled) {
        els.btnNextChapter.click();
      }
    }
  });
}

async function openRoute(hash) {
  const match = /^#\/story\/([^/]+)(?:\/chapter\/([^/]+))?$/.exec(hash);
  if (!match) return;
  const storyId = decodeURIComponent(match[1]);
  if (!state.library.stories.some((story) => story.id === storyId)) return;
  openStoryToc(storyId);
  if (match[2]) await openChapter(decodeURIComponent(match[2]));
}

// ---------------- Init ----------------
async function init() {
  applySettings();
  bindEvents();
  try {
    const initialHash = location.hash;
    state.library = await loadLibrary();
    renderLibrary();
    switchView("library");
    await openRoute(initialHash);
    window.addEventListener("hashchange", () => {
      if (location.hash === "#/") { renderLibrary(); switchView("library"); }
      else openRoute(location.hash);
    });
  } catch (err) {
    els.libraryGrid.innerHTML = `<p style="color:var(--accent-text)">${escapeHtml(err.message)}</p>`;
  }
}

init();
