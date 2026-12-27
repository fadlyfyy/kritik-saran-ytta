"use strict";

// =========================================================
// KONFIGURASI — TEMPEL URL WEB APP APPS SCRIPT DI SINI
// =========================================================
const APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbytAH9jMbO1KXWgDUjiPFlBxxzCcnhCDH4XHZkJJWEO9-kvzUJ5HGw0PHjRVv5ADoAs/exec";
const MAX_NAMA = 40;
const MAX_PESAN = 500;
const COOLDOWN_SECONDS = 30;
const MIN_FILL_MS = 1200;
const REQUEST_TIMEOUT_MS = 15000;

const THEME_STORAGE_KEY = "ytta_theme";
const COOLDOWN_STORAGE_KEY = "ytta_last_submit_at";

// Daftar stiker karakter yang diizinkan (allowlist)
const STICKERS = {
  tahu: {
    src: "assets/logo-tahu.png",
    alt: "Stiker Tahu Kopedes",
  },
  jamur: {
    src: "assets/maskot-jamur.png",
    alt: "Stiker Jamur Api",
  },
  ikan: {
    src: "assets/maskot-ikan.png",
    alt: "Stiker Tongkol Pedas",
  },
};

// Fallback ikon SVG pixel jika file PNG lokal belum tersedia
const FALLBACK_SPRITES = {
  tahu:
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="7" y="1" width="2" height="2" fill="#FF6B1A"/>' +
        '<rect x="6" y="3" width="4" height="2" fill="#FFD93B"/>' +
        '<rect x="2" y="6" width="12" height="8" fill="#5A2A0C"/>' +
        '<rect x="3" y="5" width="10" height="8" fill="#E39B4B"/>' +
        '<rect x="5" y="6" width="6" height="3" fill="#B81D18"/>' +
        '<rect x="6" y="7" width="2" height="1" fill="#32D132"/>' +
        '<rect x="9" y="7" width="1" height="1" fill="#FFD93B"/>' +
        "</svg>",
    ),
  jamur:
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="4" y="1" width="8" height="2" fill="#FF6B1A"/>' +
        '<rect x="2" y="3" width="12" height="5" fill="#D9291C"/>' +
        '<rect x="5" y="4" width="2" height="2" fill="#FFD93B"/>' +
        '<rect x="9" y="3" width="2" height="2" fill="#FFD93B"/>' +
        '<rect x="4" y="8" width="8" height="6" fill="#F5E6D3"/>' +
        '<rect x="5" y="10" width="2" height="2" fill="#2B140C"/>' +
        '<rect x="9" y="10" width="2" height="2" fill="#2B140C"/>' +
        "</svg>",
    ),
  ikan:
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="5" y="2" width="6" height="2" fill="#FF9C42"/>' +
        '<rect x="4" y="4" width="9" height="8" fill="#E85A19"/>' +
        '<rect x="1" y="5" width="3" height="6" fill="#D9291C"/>' +
        '<rect x="7" y="8" width="5" height="3" fill="#E5E9F0"/>' +
        '<rect x="10" y="6" width="2" height="2" fill="#1B1F2E"/>' +
        '<rect x="4" y="6" width="2" height="4" fill="#2FB82E"/>' +
        "</svg>",
    ),
};

// State aplikasi
const pageLoadedAt = Date.now();
let isSubmitting = false;
let cooldownTimerId = null;

// Elemen DOM
const htmlRoot = document.documentElement;
const metaThemeColor = document.getElementById("metaThemeColor");
const themeToggle = document.getElementById("themeToggle");
const themeLabel = document.getElementById("themeLabel");

const feedbackForm = document.getElementById("feedbackForm");
const honeypotInput = document.getElementById("website");
const senderNameInput = document.getElementById("senderName");
const senderMessageInput = document.getElementById("senderMessage");
const charCounter = document.getElementById("charCounter");
const submitBtn = document.getElementById("submitBtn");
const submitBtnText = document.getElementById("submitBtnText");
const formFeedback = document.getElementById("formFeedback");

const wallState = document.getElementById("wallState");
const messageList = document.getElementById("messageList");
const messageCount = document.getElementById("messageCount");
const refreshBtn = document.getElementById("refreshBtn");

// Helper penyimpanan aman (tidak error jika private mode memblokir storage)
function safeStorageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (err) {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch (err) {
    // Abaikan jika storage diblokir browser
  }
}

function normalizeStickerKey(value) {
  const key = String(value || "")
    .trim()
    .toLowerCase();
  return Object.prototype.hasOwnProperty.call(STICKERS, key) ? key : "tahu";
}

function isUrlConfigured() {
  return (
    typeof APPS_SCRIPT_URL === "string" &&
    APPS_SCRIPT_URL.startsWith("https://script.google.com/") &&
    APPS_SCRIPT_URL.includes("/exec") &&
    !APPS_SCRIPT_URL.includes("TEMPEL_URL")
  );
}

function applyFallbackSprite(imgEl, stickerKey) {
  if (imgEl.dataset.fallbackApplied === "1") return;
  const key = normalizeStickerKey(stickerKey);
  imgEl.dataset.fallbackApplied = "1";
  imgEl.src = FALLBACK_SPRITES[key];
}

function bindImageFallbacks() {
  const imgs = document.querySelectorAll("img[data-sticker]");
  imgs.forEach((img) => {
    const key = normalizeStickerKey(img.dataset.sticker);
    img.addEventListener("error", () => applyFallbackSprite(img, key));
    if (img.complete && img.naturalWidth === 0) {
      applyFallbackSprite(img, key);
    }
  });
}

// =========================================================
// TEMA SIANG / MALAM
// =========================================================
function applyTheme(theme) {
  const normalized = theme === "malam" ? "malam" : "siang";
  htmlRoot.setAttribute("data-theme", normalized);
  themeLabel.textContent = normalized === "siang" ? "MALAM" : "SIANG";
  themeToggle.setAttribute(
    "aria-pressed",
    normalized === "malam" ? "true" : "false",
  );
  if (metaThemeColor) {
    metaThemeColor.setAttribute(
      "content",
      normalized === "siang" ? "#4FA8F5" : "#080A16",
    );
  }
  safeStorageSet(THEME_STORAGE_KEY, normalized);
}

function initTheme() {
  const saved = safeStorageGet(THEME_STORAGE_KEY);
  applyTheme(saved === "malam" ? "malam" : "siang");
  themeToggle.addEventListener("click", () => {
    const current = htmlRoot.getAttribute("data-theme");
    applyTheme(current === "siang" ? "malam" : "siang");
  });
}

// =========================================================
// PENGHITUNG KARAKTER & BANNER STATUS
// =========================================================
function updateCharCounter() {
  const len = senderMessageInput.value.length;
  charCounter.textContent = len + " / " + MAX_PESAN;
  charCounter.classList.toggle("is-warn", len >= 440 && len < MAX_PESAN);
  charCounter.classList.toggle("is-limit", len >= MAX_PESAN);
}

function showFormFeedback(message, type) {
  formFeedback.textContent = message;
  formFeedback.className =
    "status-banner " + (type === "ok" ? "is-ok" : "is-error");
  formFeedback.hidden = false;
}

function hideFormFeedback() {
  formFeedback.hidden = true;
  formFeedback.textContent = "";
}

// =========================================================
// RATE-LIMIT COOLDOWN
// =========================================================
function getRemainingCooldown() {
  const raw = safeStorageGet(COOLDOWN_STORAGE_KEY);
  if (!raw) return 0;
  const lastMs = Number(raw);
  if (!Number.isFinite(lastMs)) return 0;
  const elapsedSec = Math.floor((Date.now() - lastMs) / 1000);
  return Math.max(0, COOLDOWN_SECONDS - elapsedSec);
}

function updateSubmitButtonState() {
  if (isSubmitting) {
    submitBtn.disabled = true;
    submitBtnText.textContent = "MENGIRIM...";
    return;
  }

  const remaining = getRemainingCooldown();
  if (remaining > 0) {
    submitBtn.disabled = true;
    submitBtnText.textContent = "TUNGGU " + remaining + " DETIK";
    return;
  }

  submitBtn.disabled = false;
  submitBtnText.textContent = "KIRIM PESAN";
}

function startCooldownTicker() {
  if (cooldownTimerId !== null) {
    window.clearInterval(cooldownTimerId);
    cooldownTimerId = null;
  }

  updateSubmitButtonState();
  if (getRemainingCooldown() <= 0) return;

  cooldownTimerId = window.setInterval(() => {
    const remaining = getRemainingCooldown();
    updateSubmitButtonState();
    if (remaining <= 0 && cooldownTimerId !== null) {
      window.clearInterval(cooldownTimerId);
      cooldownTimerId = null;
    }
  }, 1000);
}

// =========================================================
// KIRIM PESAN KE GOOGLE APPS SCRIPT
// =========================================================
function getSelectedSticker() {
  const checked = feedbackForm.querySelector('input[name="stiker"]:checked');
  return normalizeStickerKey(checked ? checked.value : "tahu");
}

async function handleFormSubmit(event) {
  event.preventDefault();
  if (isSubmitting) return;

  // 1. Cek honeypot anti-bot: balas sukses diam-diam agar bot tidak curiga
  if (honeypotInput.value.trim() !== "") {
    feedbackForm.reset();
    updateCharCounter();
    showFormFeedback("Pesan berhasil masuk ke kotak surat YTTA.", "ok");
    return;
  }

  // 2. Pastikan URL Web App sudah diisi
  if (!isUrlConfigured()) {
    showFormFeedback(
      "Web App URL belum dipasang di file assets/app.js.",
      "error",
    );
    return;
  }

  // 3. Cek cooldown anti-spam
  const remaining = getRemainingCooldown();
  if (remaining > 0) {
    showFormFeedback(
      "Tunggu " + remaining + " detik lagi sebelum mengirim pesan baru.",
      "error",
    );
    startCooldownTicker();
    return;
  }

  // 4. Validasi isi pesan & nama
  const nama = senderNameInput.value.trim().slice(0, MAX_NAMA);
  const pesan = senderMessageInput.value.trim();
  const stiker = getSelectedSticker();

  if (pesan.length < 2) {
    showFormFeedback("Pesan minimal 2 karakter dulu ya.", "error");
    senderMessageInput.focus();
    return;
  }

  if (pesan.length > MAX_PESAN) {
    showFormFeedback("Pesan maksimal " + MAX_PESAN + " karakter.", "error");
    return;
  }

  // 5. Cek kecepatan pengisian tidak wajar (bot)
  if (Date.now() - pageLoadedAt < MIN_FILL_MS) {
    showFormFeedback("Tunggu sebentar lalu coba klik kirim lagi.", "error");
    return;
  }

  hideFormFeedback();
  isSubmitting = true;
  updateSubmitButtonState();

  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS,
  );

  try {
    // Gunakan text/plain agar Google Apps Script tidak terblokir CORS preflight
    const response = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      redirect: "follow",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify({
        nama: nama,
        pesan: pesan.slice(0, MAX_PESAN),
        stiker: stiker,
        website: "",
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error("HTTP " + response.status);
    }

    const result = await response.json();
    if (!result || result.status !== "ok") {
      const serverMsg =
        result && result.message
          ? String(result.message)
          : "Pesan gagal disimpan.";
      showFormFeedback(serverMsg, "error");
      return;
    }

    safeStorageSet(COOLDOWN_STORAGE_KEY, String(Date.now()));
    feedbackForm.reset();
    updateCharCounter();
    showFormFeedback(
      "Pesan masuk ke kotak surat YTTA! Pesan akan tampil di Papan Ucapan.",
      "ok",
    );
    loadMessages();
  } catch (err) {
    if (err && err.name === "AbortError") {
      showFormFeedback(
        "Koneksi terlalu lama. Coba kirim ulang beberapa saat lagi.",
        "error",
      );
    } else {
      showFormFeedback(
        "Gagal mengirim pesan. Cek koneksi internet kamu lalu coba lagi.",
        "error",
      );
    }
  } finally {
    window.clearTimeout(timeoutId);
    isSubmitting = false;
    startCooldownTicker();
  }
}

// =========================================================
// MUAT & RENDER PAPAN UCAPAN (AMAN DARI XSS)
// =========================================================
function setWallState(text, isError) {
  wallState.textContent = text;
  wallState.className = isError ? "wall-state is-error" : "wall-state";
  wallState.hidden = false;
  messageList.hidden = true;
}

function renderMessages(items) {
  messageList.textContent = "";
  messageCount.textContent = items.length + " PESAN";

  if (items.length === 0) {
    setWallState(
      "Belum ada pesan yang ditampilkan. Jadilah yang pertama menulis pesan buat YTTA.",
      false,
    );
    return;
  }

  const fragment = document.createDocumentFragment();

  items.forEach((item) => {
    const stickerKey = normalizeStickerKey(item.stiker);
    const stickerMeta = STICKERS[stickerKey];

    const li = document.createElement("li");
    li.className = "message-card";

    const avatarBox = document.createElement("div");
    avatarBox.className = "msg-avatar-box";

    const avatarImg = document.createElement("img");
    avatarImg.className = "msg-avatar pixel-art";
    avatarImg.src = stickerMeta.src;
    avatarImg.alt = stickerMeta.alt;
    avatarImg.width = 40;
    avatarImg.height = 40;
    avatarImg.loading = "lazy";
    avatarImg.addEventListener("error", () =>
      applyFallbackSprite(avatarImg, stickerKey),
    );
    avatarBox.appendChild(avatarImg);

    const body = document.createElement("div");
    body.className = "msg-body";

    const header = document.createElement("div");
    header.className = "msg-header";

    const author = document.createElement("span");
    author.className = "msg-author";
    author.textContent = String(item.nama || "Anonim").trim() || "Anonim";

    const time = document.createElement("span");
    time.className = "msg-time";
    time.textContent = String(item.waktu || "").trim();

    header.appendChild(author);
    if (time.textContent !== "") {
      header.appendChild(time);
    }

    const text = document.createElement("p");
    text.className = "msg-text";
    text.textContent = String(item.pesan || "");

    body.appendChild(header);
    body.appendChild(text);

    li.appendChild(avatarBox);
    li.appendChild(body);
    fragment.appendChild(li);
  });

  messageList.appendChild(fragment);
  wallState.hidden = true;
  messageList.hidden = false;
}

async function loadMessages() {
  if (!isUrlConfigured()) {
    messageCount.textContent = "0 PESAN";
    setWallState(
      "Tempel Web App URL di assets/app.js untuk memuat Papan Ucapan.",
      true,
    );
    return;
  }

  refreshBtn.disabled = true;
  setWallState("Memuat pesan dari kotak surat YTTA...", false);

  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS,
  );

  try {
    const url = APPS_SCRIPT_URL + "?_t=" + Date.now();
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error("HTTP " + response.status);
    }

    const result = await response.json();
    if (!result || result.status !== "ok" || !Array.isArray(result.data)) {
      throw new Error("Format respons tidak valid");
    }

    renderMessages(result.data);
  } catch (err) {
    messageCount.textContent = "0 PESAN";
    setWallState(
      "Belum bisa memuat pesan. Klik SEGARKAN beberapa saat lagi.",
      true,
    );
  } finally {
    window.clearTimeout(timeoutId);
    refreshBtn.disabled = false;
  }
}

// =========================================================
// INISIALISASI
// =========================================================
document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  bindImageFallbacks();
  updateCharCounter();
  startCooldownTicker();

  senderMessageInput.addEventListener("input", updateCharCounter);
  feedbackForm.addEventListener("submit", handleFormSubmit);
  refreshBtn.addEventListener("click", loadMessages);

  loadMessages();
});
