// ByronVeronaOS - single-file “kernel”
let zTop = 10;
let snapToGrid = false;

const desktop = document.getElementById("desktop");
const tasks = document.getElementById("tasks");
const clock = document.getElementById("clock");
const taskClock = document.getElementById("taskClock");
const scanlines = document.getElementById("scanlines");
const contextMenu = document.getElementById("contextMenu");
const toasts = document.getElementById("toasts");

// Boot / overlays
const boot = document.getElementById("boot");
const bootBarFill = document.getElementById("bootBarFill");
const bootStatus = document.getElementById("bootStatus");
const sleep = document.getElementById("sleep");

// Splash
const appSplash = document.getElementById("appSplash");
const splashTitle = document.getElementById("splashTitle");

// Selection box
const selectBox = document.getElementById("selectBox");

// Sounds
const snd = {
  click: document.getElementById("sndClick"),
  open: document.getElementById("sndOpen"),
  hover: document.getElementById("sndHover"),
  boot: document.getElementById("sndBoot"),
  notify: document.getElementById("sndNotify"),
};

// Explorer
const explorerPath = document.getElementById("explorerPath");
const explorerGrid = document.getElementById("explorerGrid");

// Settings UI
const setSound = document.getElementById("setSound");
const setCRT = document.getElementById("setCRT");
const setScanlines = document.getElementById("setScanlines");
const setGrid = document.getElementById("setGrid");
const setWallpaper = document.getElementById("setWallpaper");
const sysInfo = document.getElementById("sysInfo");

// Power button
const powerBtn = document.getElementById("power");

// --------- State (persisted) ---------
const STATE_KEY = "bv_os_state_v1";
const ICON_KEY = "bv_os_icons_v1";

const state = {
  sound: true,
  crt: true,
  scanlines: true,
  wallpaper: "teal",
  gridSnap: false,
};

function loadState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    Object.assign(state, parsed);
  } catch {}
}
function saveState() {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}
function applyState() {
  document.body.dataset.wallpaper = state.wallpaper;
  document.body.dataset.crt = state.crt ? "on" : "off";
  scanlines.classList.toggle("on", !!state.scanlines);
  snapToGrid = !!state.gridSnap;

  // sync settings UI if present
  if (setSound) setSound.checked = !!state.sound;
  if (setCRT) setCRT.checked = !!state.crt;
  if (setScanlines) setScanlines.checked = !!state.scanlines;
  if (setGrid) setGrid.checked = !!state.gridSnap;
  if (setWallpaper) setWallpaper.value = state.wallpaper;
}

function playSound(aud, vol = 0.5) {
  if (!state.sound) return;
  try {
    if (!aud) return;
    aud.volume = vol;
    aud.currentTime = 0;
    aud.play().catch(() => {});
  } catch {}
}

// --------- Toasts ---------
function toast(title, message, ms = 2400) {
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<div class="t">${title}</div><div class="m">${message}</div>`;
  toasts.appendChild(el);

  requestAnimationFrame(() => el.classList.add("show"));
  playSound(snd.notify, 0.35);

  setTimeout(() => el.classList.remove("show"), ms);
  setTimeout(() => el.remove(), ms + 220);
}

// --------- Clocks (menu + taskbar) ---------
function setClocks() {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2,"0");
  const mm = String(d.getMinutes()).padStart(2,"0");
  const mon = d.toLocaleString(undefined,{month:"short"});
  const day = String(d.getDate()).padStart(2,"0");

  if (clock) clock.textContent = `${hh}:${mm}`;
  if (taskClock) taskClock.textContent = `${hh}:${mm}  ${mon} ${day}`;
}
setClocks();
setInterval(setClocks, 1000);

// --------- Menus ---------
function closeAllMenus() {
  document.querySelectorAll(".menu.open").forEach(m => m.classList.remove("open"));
}
document.querySelectorAll(".menu").forEach(menu => {
  menu.addEventListener("mousedown", (e) => {
    e.stopPropagation();
    playSound(snd.click, 0.2);
    const isOpen = menu.classList.contains("open");
    closeAllMenus();
    if (!isOpen) menu.classList.add("open");
  });

  menu.querySelectorAll("button[data-cmd]").forEach(btn => {
    btn.addEventListener("mouseenter", () => playSound(snd.hover, 0.10));
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      playSound(snd.click, 0.2);
      runCommand(btn.dataset.cmd);
      closeAllMenus();
    });
  });
});
window.addEventListener("mousedown", () => closeAllMenus());

// --------- Window manager ---------
function bringToFront(win) {
  zTop += 1;
  win.style.zIndex = String(zTop);
  document.querySelectorAll(".window").forEach(w => w.classList.remove("active"));
  win.classList.add("active");

  const task = tasks.querySelector(`[data-task="${win.id}"]`);
  tasks.querySelectorAll(".task").forEach(t => t.classList.remove("active"));
  if (task) task.classList.add("active");
}

function ensureTaskButton(win) {
  let btn = tasks.querySelector(`[data-task="${win.id}"]`);
  if (btn) return btn;

  btn = document.createElement("button");
  btn.className = "task";
  btn.dataset.task = win.id;
  btn.textContent = win.dataset.title || win.id;

  btn.addEventListener("mouseenter", () => playSound(snd.hover, 0.10));
  btn.addEventListener("click", () => {
    playSound(snd.click, 0.2);
    if (win.style.display === "none") win.style.display = "block";
    bringToFront(win);
  });

  tasks.appendChild(btn);
  return btn;
}

function openWindow(id) {
  const win = document.getElementById(id);
  if (!win) return;
  win.style.display = "block";
  ensureTaskButton(win);
  bringToFront(win);
}

function openWindowWithSplash(id, label) {
  splashTitle.textContent = `Launching ${label || id}…`;
  appSplash.classList.add("show");
  playSound(snd.open, 0.25);

  const delay = 300 + Math.floor(Math.random() * 360); // 300–660ms
  setTimeout(() => {
    appSplash.classList.remove("show");
    openWindow(id);
    playSound(snd.open, 0.32);
  }, delay);
}

function closeWindow(win) {
  win.style.display = "none";
  const btn = tasks.querySelector(`[data-task="${win.id}"]`);
  if (btn) btn.remove();
}

function minimizeWindow(win) {
  const btn = ensureTaskButton(win);
  const winRect = win.getBoundingClientRect();
  const btnRect = btn.getBoundingClientRect();

  const dx = (btnRect.left + btnRect.width / 2) - (winRect.left + 40);
  const dy = (btnRect.top + btnRect.height / 2) - (winRect.top + 40);

  win.style.setProperty("--minX", `${dx}px`);
  win.style.setProperty("--minY", `${dy}px`);
  win.classList.add("minimizing");

  setTimeout(() => {
    win.classList.remove("minimizing");
    win.style.display = "none";
    tasks.querySelectorAll(".task").forEach(t => t.classList.remove("active"));
  }, 170);
}

function toggleMaximize(win) {
  const isMax = win.dataset.maximized === "1";
  if (!isMax) {
    win.dataset.prevLeft = win.style.left;
    win.dataset.prevTop = win.style.top;
    win.dataset.prevWidth = win.style.width;
    win.dataset.prevHeight = win.style.height;

    win.style.left = "0px";
    win.style.top = "0px";
    win.style.width = `${desktop.clientWidth}px`;
    win.style.height = `${desktop.clientHeight}px`;
    win.dataset.maximized = "1";
  } else {
    win.style.left = win.dataset.prevLeft || "120px";
    win.style.top = win.dataset.prevTop || "120px";
    win.style.width = win.dataset.prevWidth || "520px";
    win.style.height = win.dataset.prevHeight || "320px";
    win.dataset.maximized = "0";
  }
  bringToFront(win);
}

function activeWindow() {
  return document.querySelector(".window.active");
}

// --------- Icons: selection, drag, persistence ---------
function clearIconSelection() {
  document.querySelectorAll(".icon.selected").forEach(i => i.classList.remove("selected"));
}
function selectIcon(icon, additive = false) {
  if (!additive) clearIconSelection();
  icon.classList.add("selected");
}
function snap(v) {
  if (!snapToGrid) return v;
  const grid = 16;
  return Math.round(v / grid) * grid;
}

function saveIconPositions() {
  const data = {};
  document.querySelectorAll(".icon").forEach(icon => {
    const id = icon.dataset.id;
    if (!id) return;
    data[id] = { left: icon.style.left, top: icon.style.top };
  });
  localStorage.setItem(ICON_KEY, JSON.stringify(data));
}

function loadIconPositions() {
  try {
    const raw = localStorage.getItem(ICON_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    document.querySelectorAll(".icon").forEach(icon => {
      const id = icon.dataset.id;
      if (id && data[id]) {
        icon.style.left = data[id].left;
        icon.style.top = data[id].top;
      }
    });
  } catch {}
}

function resetIconPositions() {
  localStorage.removeItem(ICON_KEY);
  arrangeIcons();
  toast("Layout reset", "Icons returned to default positions.");
}

function arrangeIcons() {
  const icons = Array.from(document.querySelectorAll(".icon"));
  const startX = 22;
  const startY = 70;
  const colW = 120;
  const rowH = 80;

  let x = startX, y = startY;
  const maxY = desktop.clientHeight - 80;

  icons.forEach((icon) => {
    icon.style.left = `${x}px`;
    icon.style.top = `${y}px`;
    y += rowH;
    if (y > maxY) {
      y = startY;
      x += colW;
    }
  });
}

// icon mouse behavior
document.querySelectorAll(".icon").forEach(icon => {
  icon.addEventListener("mouseenter", () => playSound(snd.hover, 0.10));

  icon.addEventListener("mousedown", (e) => {
    e.stopPropagation();
    const additive = e.shiftKey;
    selectIcon(icon, additive);
    playSound(snd.click, 0.16);

    // drag
    const startX = e.clientX;
    const startY = e.clientY;
    const rect = icon.getBoundingClientRect();
    const deskRect = desktop.getBoundingClientRect();
    const startLeft = rect.left - deskRect.left;
    const startTop = rect.top - deskRect.top;

    let dragging = false;

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!dragging && (Math.abs(dx) + Math.abs(dy) > 3)) dragging = true;
      if (!dragging) return;

      let newLeft = snap(startLeft + dx);
      let newTop = snap(startTop + dy);

      newLeft = Math.max(0, Math.min(newLeft, desktop.clientWidth - 90));
      newTop = Math.max(0, Math.min(newTop, desktop.clientHeight - 70));

      icon.style.left = `${newLeft}px`;
      icon.style.top = `${newTop}px`;
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      if (dragging) saveIconPositions();
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  icon.addEventListener("dblclick", () => {
    const label = icon.querySelector(".icon-label")?.textContent || "app";
    
    if (icon.dataset.open === "comicsWin") {
      openComicsApp();
      return;
}


    openWindowWithSplash(icon.dataset.open, label);
    toast("Launching", `${label}…`, 1200);
  });
});

// Desktop click clears icon selection + hides context menu
desktop.addEventListener("mousedown", (e) => {
  // only clear if clicking blank desktop (not windows/icons)
  if (e.target === desktop) clearIconSelection();
  hideContextMenu();
});

// --------- Desktop selection box (drag to select icons) ---------
let selecting = false;
let selStartX = 0, selStartY = 0;

function rectFrom(aX, aY, bX, bY) {
  const x = Math.min(aX, bX);
  const y = Math.min(aY, bY);
  const w = Math.abs(aX - bX);
  const h = Math.abs(aY - bY);
  return { x, y, w, h };
}
function intersects(r1, r2) {
  return !(r2.x > r1.x + r1.w ||
           r2.x + r2.w < r1.x ||
           r2.y > r1.y + r1.h ||
           r2.y + r2.h < r1.y);
}

desktop.addEventListener("mousedown", (e) => {
  // start selection only if clicking blank desktop background
  if (e.target !== desktop) return;
  selecting = true;

  const deskRect = desktop.getBoundingClientRect();
  selStartX = e.clientX - deskRect.left;
  selStartY = e.clientY - deskRect.top;

  selectBox.style.left = `${selStartX}px`;
  selectBox.style.top = `${selStartY}px`;
  selectBox.style.width = `0px`;
  selectBox.style.height = `0px`;
  selectBox.style.display = "block";
});

window.addEventListener("mousemove", (e) => {
  if (!selecting) return;
  const deskRect = desktop.getBoundingClientRect();
  const x2 = e.clientX - deskRect.left;
  const y2 = e.clientY - deskRect.top;
  const r = rectFrom(selStartX, selStartY, x2, y2);

  selectBox.style.left = `${r.x}px`;
  selectBox.style.top = `${r.y}px`;
  selectBox.style.width = `${r.w}px`;
  selectBox.style.height = `${r.h}px`;

  // live selection
  clearIconSelection();
  document.querySelectorAll(".icon").forEach(icon => {
    const ir = icon.getBoundingClientRect();
    const r2 = {
      x: ir.left - deskRect.left,
      y: ir.top - deskRect.top,
      w: ir.width,
      h: ir.height
    };
    if (intersects(r, r2)) icon.classList.add("selected");
  });
});

window.addEventListener("mouseup", () => {
  if (!selecting) return;
  selecting = false;
  selectBox.style.display = "none";
});

// --------- Context menu ---------
function showContextMenu(x, y) {
  contextMenu.style.display = "block";
  contextMenu.style.left = `${x}px`;
  contextMenu.style.top = `${y}px`;
  contextMenu.setAttribute("aria-hidden", "false");
}
function hideContextMenu() {
  contextMenu.style.display = "none";
  contextMenu.setAttribute("aria-hidden", "true");
}

desktop.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  closeAllMenus();
  playSound(snd.click, 0.16);

  const deskRect = desktop.getBoundingClientRect();
  const x = Math.min(e.clientX - deskRect.left, desktop.clientWidth - 240);
  const y = Math.min(e.clientY - deskRect.top, desktop.clientHeight - 260);
  showContextMenu(x, y);
});

window.addEventListener("mousedown", (e) => {
  if (!e.target.closest("#contextMenu")) hideContextMenu();
});

contextMenu.querySelectorAll("button[data-ctx]").forEach(btn => {
  btn.addEventListener("mouseenter", () => playSound(snd.hover, 0.10));
  btn.addEventListener("click", () => {
    playSound(snd.click, 0.2);
    runCommand(btn.dataset.ctx);
    hideContextMenu();
  });
});

// --------- Windows: drag, focus, controls, resize ---------
document.querySelectorAll(".window").forEach(win => {
  win.addEventListener("mousedown", () => bringToFront(win));

  // controls
  win.querySelectorAll("[data-action]").forEach(btn => {
    btn.addEventListener("mouseenter", () => playSound(snd.hover, 0.10));
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      playSound(snd.click, 0.2);
      const action = btn.dataset.action;
      if (action === "close") closeWindow(win);
      if (action === "minimize") minimizeWindow(win);
      if (action === "maximize") toggleMaximize(win);
    });
  });

  // titlebar drag
  const bar = win.querySelector(".titlebar");
  let dragging = false;
  let startX = 0, startY = 0;
  let startLeft = 0, startTop = 0;

  bar.addEventListener("mousedown", (e) => {
    if (win.dataset.maximized === "1") return;
    dragging = true;
    bringToFront(win);

    startX = e.clientX;
    startY = e.clientY;

    const rect = win.getBoundingClientRect();
    const deskRect = desktop.getBoundingClientRect();
    startLeft = rect.left - deskRect.left;
    startTop = rect.top - deskRect.top;

    e.preventDefault();
  });

  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    let newLeft = startLeft + dx;
    let newTop = startTop + dy;

    newLeft = Math.max(0, Math.min(newLeft, desktop.clientWidth - 80));
    newTop = Math.max(0, Math.min(newTop, desktop.clientHeight - 80));

    win.style.left = `${newLeft}px`;
    win.style.top = `${newTop}px`;
  });

  window.addEventListener("mouseup", () => dragging = false);

  // resize
  const handles = win.querySelectorAll(".resize-handle");
  let resizing = false;
  let dir = "";
  let rStartX = 0, rStartY = 0;
  let rStartLeft = 0, rStartTop = 0;
  let rStartW = 0, rStartH = 0;

  handles.forEach(h => {
    h.addEventListener("mousedown", (e) => {
      if (win.dataset.maximized === "1") return;
      resizing = true;
      dir = h.dataset.dir;
      bringToFront(win);

      const rect = win.getBoundingClientRect();
      const deskRect = desktop.getBoundingClientRect();

      rStartX = e.clientX;
      rStartY = e.clientY;
      rStartLeft = rect.left - deskRect.left;
      rStartTop = rect.top - deskRect.top;
      rStartW = rect.width;
      rStartH = rect.height;

      e.preventDefault();
      e.stopPropagation();
    });
  });

  window.addEventListener("mousemove", (e) => {
    if (!resizing) return;

    const dx = e.clientX - rStartX;
    const dy = e.clientY - rStartY;

    const minW = 280;
    const minH = 170;

    let left = rStartLeft;
    let top = rStartTop;
    let w = rStartW;
    let h = rStartH;

    const hasN = dir.includes("n");
    const hasS = dir.includes("s");
    const hasE = dir.includes("e");
    const hasW = dir.includes("w");

    if (hasE) w = Math.max(minW, rStartW + dx);
    if (hasS) h = Math.max(minH, rStartH + dy);

    if (hasW) {
      const newW = Math.max(minW, rStartW - dx);
      left = rStartLeft + (rStartW - newW);
      w = newW;
    }
    if (hasN) {
      const newH = Math.max(minH, rStartH - dy);
      top = rStartTop + (rStartH - newH);
      h = newH;
    }

    left = Math.max(0, Math.min(left, desktop.clientWidth - 60));
    top = Math.max(0, Math.min(top, desktop.clientHeight - 60));
    w = Math.min(w, desktop.clientWidth - left);
    h = Math.min(h, desktop.clientHeight - top);

    win.style.left = `${left}px`;
    win.style.top = `${top}px`;
    win.style.width = `${w}px`;
    win.style.height = `${h}px`;
  });

  window.addEventListener("mouseup", () => { resizing = false; dir = ""; });
});

// --------- File Explorer (fake FS) ---------
const FS = {
  Home: [
    { type: "folder", name: "Projects", emoji: "📁", open: "Projects" },
    { type: "folder", name: "Games", emoji: "🎮", open: "Games" },
    { type: "file", name: "README.txt", emoji: "📄", action: () => toast("README.txt", "Single-click selects. Double-click opens apps.") },
  ],
  Projects: [
    { type: "file", name: "Portfolio.link", emoji: "🔗", action: () => toast("Portfolio.link", "Wire this to your real portfolio route.") },
    { type: "file", name: "ByronVeronaOS.spec", emoji: "🧩", action: () => toast("Spec", "A fake OS that feels oddly real.") },
  ],
  Games: [
    { type: "file", name: "Doom.launch", emoji: "🕹️", action: () => openWindowWithSplash("doomWin", "Doom") },
  ],
  Secrets: [
    { type: "file", name: "hidden.txt", emoji: "🗝️", action: () => toast("You discovered a hidden file", "Curiosity detected.", 3200) },
  ],
};

let currentPath = "Home";

function renderExplorer(path) {
  currentPath = path;
  if (explorerPath) explorerPath.textContent = path;
  if (!explorerGrid) return;

  explorerGrid.innerHTML = "";
  const items = FS[path] || [];

  items.forEach(item => {
    const el = document.createElement("div");
    el.className = "file";
    el.innerHTML = `<div class="emoji">${item.emoji}</div><div class="name">${item.name}</div>`;
    el.addEventListener("mouseenter", () => playSound(snd.hover, 0.10));
    el.addEventListener("dblclick", () => {
      playSound(snd.open, 0.25);
      if (item.type === "folder" && item.open) renderExplorer(item.open);
      else if (item.action) item.action();
    });
    explorerGrid.appendChild(el);
  });
}

document.querySelectorAll(".explorer-item").forEach(btn => {
  btn.addEventListener("mouseenter", () => playSound(snd.hover, 0.10));
  btn.addEventListener("click", () => {
    playSound(snd.click, 0.18);
    document.querySelectorAll(".explorer-item").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderExplorer(btn.dataset.path);
  });
});

// --------- Settings wiring ---------
function updateSystemInfo() {
  if (!sysInfo) return;
  const ua = navigator.userAgent;
  const w = window.innerWidth;
  const h = window.innerHeight;
  sysInfo.textContent = `Version: 0.9.3 | Display: ${w}×${h} | Agent: ${ua.slice(0, 48)}…`;
}

function wireSettings() {
  if (setSound) setSound.addEventListener("change", () => { state.sound = setSound.checked; saveState(); toast("Settings", `Sound ${state.sound ? "on" : "off"}.`); });
  if (setCRT) setCRT.addEventListener("change", () => { state.crt = setCRT.checked; saveState(); applyState(); toast("Display", `CRT ${state.crt ? "on" : "off"}.`); });
  if (setScanlines) setScanlines.addEventListener("change", () => { state.scanlines = setScanlines.checked; saveState(); applyState(); toast("Display", `Scanlines ${state.scanlines ? "on" : "off"}.`); });
  if (setGrid) setGrid.addEventListener("change", () => { state.gridSnap = setGrid.checked; saveState(); applyState(); toast("Icons", `Grid snap ${state.gridSnap ? "on" : "off"}.`); });
  if (setWallpaper) setWallpaper.addEventListener("change", () => { state.wallpaper = setWallpaper.value; saveState(); applyState(); toast("Wallpaper", `Set to ${state.wallpaper}.`); });

  updateSystemInfo();
  window.addEventListener("resize", updateSystemInfo);
}

// --------- Commands ---------
function runCommand(cmd) {
  // Wallpapers
  if (cmd.startsWith("wallpaper_")) {
    state.wallpaper = cmd.replace("wallpaper_", "");
    saveState();
    applyState();
    toast("Wallpaper", `Set to ${state.wallpaper}.`);
    return;
  }

  if (cmd === "toggle_scanlines") {
    state.scanlines = !state.scanlines;
    saveState();
    applyState();
    toast("Display", state.scanlines ? "Scanlines enabled." : "Scanlines disabled.");
    return;
  }

  if (cmd === "toggle_crt") {
    state.crt = !state.crt;
    saveState();
    applyState();
    toast("Display", state.crt ? "CRT enabled." : "CRT disabled.");
    return;
  }

  if (cmd === "toggle_grid") {
    state.gridSnap = !state.gridSnap;
    saveState();
    applyState();
    toast("Icons", state.gridSnap ? "Grid snap enabled." : "Grid snap disabled.");
    return;
  }

  if (cmd === "tip_dblclick") {
    toast("Tip", "Single-click selects. Double-click opens apps.");
    return;
  }

  if (cmd === "about") {
    openWindowWithSplash("aboutWin", "My Showcase");
    return;
  }

  if (cmd === "open_files") {
    openWindowWithSplash("filesWin", "Files");
    renderExplorer(currentPath);
    return;
  }

  if (cmd === "open_settings") {
    openWindowWithSplash("settingsWin", "Settings");
    updateSystemInfo();
    return;
  }

  if (cmd === "close_active") {
    const w = activeWindow();
    if (w) closeWindow(w);
    return;
  }

  if (cmd === "arrange_icons") {
    arrangeIcons();
    saveIconPositions();
    toast("Desktop", "Icons arranged.");
    return;
  }

  if (cmd === "reset_icons") {
    resetIconPositions();
    return;
  }
}

// --------- Power / Sleep ---------
let sleeping = false;

function goSleep() {
  sleeping = true;
  sleep.classList.add("on");
  sleep.setAttribute("aria-hidden", "false");
  toast("Sleep", "Screen off. Click to wake.", 1600);
}

function wakeUp() {
  sleeping = false;
  sleep.classList.remove("on");
  sleep.setAttribute("aria-hidden", "true");
  toast("Wake", "Resuming ByronVeronaOS…", 1400);
}

powerBtn.addEventListener("click", () => {
  playSound(snd.click, 0.2);
  if (!sleeping) goSleep();
  else wakeUp();
});

sleep.addEventListener("click", () => {
  if (sleeping) wakeUp();
});

// --------- Boot sequence ---------
let booted = false;

function startBoot() {
  if (booted) return;
  booted = true;

  playSound(snd.boot, 0.35);

  let p = 0;
  const steps = [
    "Starting ByronVeronaOS…",
    "Mounting virtual disk…",
    "Loading window manager…",
    "Spawning desktop…",
    "Ready."
  ];

  const timer = setInterval(() => {
    p = Math.min(100, p + Math.floor(Math.random() * 12) + 4);
    bootBarFill.style.width = `${p}%`;

    const idx = Math.min(steps.length - 1, Math.floor((p / 100) * steps.length));
    bootStatus.textContent = steps[idx];

    if (p >= 100) {
      clearInterval(timer);
      setTimeout(() => {
        boot.classList.remove("show");
        boot.setAttribute("aria-hidden", "true");
        toast("Welcome", "Double-click icons to open apps.");
        // optional: open settings once to sell “system depth”
        // openWindowWithSplash("settingsWin", "Settings");
      }, 220);
    }
  }, 160);
}

window.addEventListener("keydown", startBoot, { once: true });
window.addEventListener("mousedown", startBoot, { once: true });

// ---------------- Comics App (Smooth + Unified, Level 2: comics.json) ----------------
let COMICS = [];
let comicsLoaded = false;
let comicIndex = 0;

let transitioning = false;
let imgSlot = 0; // 0 => A is visible, 1 => B is visible

const comicTitleEl = document.getElementById("comicTitle");
const comicDateEl  = document.getElementById("comicDate");
const comicDescEl  = document.getElementById("comicDesc");
const comicCountEl = document.getElementById("comicCount");

const imgA = document.getElementById("comicImgA");
const imgB = document.getElementById("comicImgB");

const comicFirstBtn  = document.getElementById("comicFirst");
const comicPrevBtn   = document.getElementById("comicPrev");
const comicRandomBtn = document.getElementById("comicRandom");
const comicNextBtn   = document.getElementById("comicNext");
const comicLastBtn   = document.getElementById("comicLast");

const COMIC_INDEX_KEY = "bv_comic_index_v1";

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString(undefined, { year:"numeric", month:"short", day:"2-digit" });
}

function setButtonsEnabled(on) {
  [comicFirstBtn, comicPrevBtn, comicRandomBtn, comicNextBtn, comicLastBtn].forEach(b => {
    if (!b) return;
    b.disabled = !on;
    b.style.opacity = on ? "1" : "0.6";
    b.style.pointerEvents = on ? "auto" : "none";
  });
}

function normalizeComic(c) {
  return {
    date: c.date || "",
    title: c.title || "(Untitled)",
    desc: c.desc || "",
    img: c.img?.startsWith("http") ? c.img : `comics/${c.img}`,
  };
}

async function loadComicsOnce() {
  if (comicsLoaded) return;
  comicsLoaded = true;

  try {
    const res = await fetch("comics/comics.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    COMICS = (Array.isArray(data) ? data : [])
      .filter(x => x && x.img)
      .map(normalizeComic);

    // newest-first if date present; if you already insert newest at top, still fine
    COMICS.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));

    const saved = localStorage.getItem(COMIC_INDEX_KEY);
    if (saved) {
      const n = parseInt(saved, 10);
      if (!Number.isNaN(n)) comicIndex = Math.max(0, Math.min(n, COMICS.length - 1));
    }
  } catch (e) {
    console.warn("Comics load failed:", e);
    COMICS = [];
  }
}

function clampIndex() {
  if (COMICS.length === 0) comicIndex = 0;
  comicIndex = Math.max(0, Math.min(comicIndex, COMICS.length - 1));
  localStorage.setItem(COMIC_INDEX_KEY, String(comicIndex));
}

function getVisibleImg() {
  return imgSlot === 0 ? imgA : imgB;
}
function getHiddenImg() {
  return imgSlot === 0 ? imgB : imgA;
}

function preloadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(true);
    im.onerror = () => reject(new Error("Image failed to load"));
    im.src = src;
  });
}

function setTextFade(on) {
  const head = document.querySelector(".comics-headtext");
  const meta = document.querySelector(".comics-meta");
  [head, meta].forEach(el => {
    if (!el) return;
    el.classList.toggle("comics-fade", on);
  });
}

function renderEmpty() {
  if (comicTitleEl) comicTitleEl.textContent = "No comics yet";
  if (comicDateEl) comicDateEl.textContent = "";
  if (comicDescEl) comicDescEl.textContent = "Add items to comics/comics.json and drop images into /comics.";
  if (comicCountEl) comicCountEl.textContent = "0 / 0";

  if (imgA) { imgA.removeAttribute("src"); imgA.classList.add("show"); }
  if (imgB) { imgB.removeAttribute("src"); imgB.classList.remove("show"); }
  imgSlot = 0;
}

async function transitionTo(index) {
  if (transitioning) return;
  transitioning = true;
  setButtonsEnabled(false);

  if (COMICS.length === 0) {
    renderEmpty();
    setButtonsEnabled(true);
    transitioning = false;
    return;
  }

  comicIndex = index;
  clampIndex();
  const c = COMICS[comicIndex];

  // Fade text slightly during swap
  setTextFade(true);

  // Preload next image first (prevents blank flash)
  try {
    await preloadImage(c.img);
  } catch {
    // If an image fails, still update text so you see what's wrong
    if (comicTitleEl) comicTitleEl.textContent = c.title;
    if (comicDateEl) comicDateEl.textContent = formatDate(c.date);
    if (comicDescEl) comicDescEl.textContent = c.desc + " (Image failed to load)";
    if (comicCountEl) comicCountEl.textContent = `${comicIndex + 1} / ${COMICS.length}`;
    setTextFade(false);
    setButtonsEnabled(true);
    transitioning = false;
    return;
  }

  // Update ALL metadata together (atomic)
  if (comicTitleEl) comicTitleEl.textContent = c.title;
  if (comicDateEl) comicDateEl.textContent = formatDate(c.date);
  if (comicDescEl) comicDescEl.textContent = c.desc;
  if (comicCountEl) comicCountEl.textContent = `${comicIndex + 1} / ${COMICS.length}`;

  // Crossfade images: put new src on hidden, then swap classes
  const visible = getVisibleImg();
  const hidden = getHiddenImg();

  hidden.src = c.img;
  hidden.alt = c.title;

  // Force paint so transitions reliably fire
  hidden.getBoundingClientRect();

  hidden.classList.add("show");
  visible.classList.remove("show");

  // Swap slot after transition completes
  setTimeout(() => {
    imgSlot = imgSlot === 0 ? 1 : 0;

    setTextFade(false);
    setButtonsEnabled(true);
    transitioning = false;
  }, 240); // match CSS duration (~220ms) + a tiny cushion
}

function nav(delta) {
  if (COMICS.length === 0) return;
  const next = (comicIndex + delta + COMICS.length) % COMICS.length;
  transitionTo(next);
}

function navFirst() {
  transitionTo(0);
}

function navLast() {
  transitionTo(Math.max(0, COMICS.length - 1));
}

function navRandom() {
  if (COMICS.length <= 1) return;
  let j = comicIndex;
  while (j === comicIndex) j = Math.floor(Math.random() * COMICS.length);
  transitionTo(j);
}

async function openComicsApp() {
  await loadComicsOnce();
  openWindowWithSplash("comicsWin", "Comics");
  await transitionTo(comicIndex);
}

// Buttons
[comicFirstBtn, comicPrevBtn, comicRandomBtn, comicNextBtn, comicLastBtn].forEach(btn => {
  if (!btn) return;
  btn.addEventListener("mouseenter", () => playSound(snd.hover, 0.10));
});

comicFirstBtn?.addEventListener("click", () => { playSound(snd.click, 0.18); navFirst(); });
comicPrevBtn?.addEventListener("click",  () => { playSound(snd.click, 0.18); nav(-1); });
comicRandomBtn?.addEventListener("click",() => { playSound(snd.click, 0.18); navRandom(); });
comicNextBtn?.addEventListener("click",  () => { playSound(snd.click, 0.18); nav(+1); });
comicLastBtn?.addEventListener("click",  () => { playSound(snd.click, 0.18); navLast(); });

// Keyboard when Comics window is active
window.addEventListener("keydown", (e) => {
  const w = document.getElementById("comicsWin");
  if (!w || w.style.display === "none" || !w.classList.contains("active")) return;
  if (transitioning) return;

  if (e.key === "ArrowLeft") nav(-1);
  if (e.key === "ArrowRight") nav(+1);
  if (e.key.toLowerCase() === "r") navRandom();
});


// --------- Init ---------
loadState();
applyState();
wireSettings();

loadIconPositions();
renderExplorer("Home");

// Default layout if no saved positions
if (!localStorage.getItem(ICON_KEY)) arrangeIcons();
