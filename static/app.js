/* LumiShelf front-end — no build step, no external requests. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const STORAGE = {
    theme: "lumishelf.theme.v2",
    density: "lumishelf.density.v1",
    thumbSize: "lumishelf.thumbSize.v1",
    sizeFilter: "lumishelf.sizeFilter.v1",
    typeFilter: "lumishelf.typeFilter.v1",
    extFilter: "lumishelf.extFilter.v1",
    sort: "lumishelf.sort.v1",
    recursive: "lumishelf.recursive.v1",
    recents: "lumishelf.recents.v1",
    favorites: "lumishelf.favorites.v1",
    lastRoot: "lumishelf.lastRoot.v1",
    speed: "lumishelf.speed.v1",
    loop: "lumishelf.loop.v1",
    viewMode: "lumishelf.viewMode.v2",
    seamless: "lumishelf.seamless.v2",
    sharpen: "lumishelf.sharpen.v1",
    style: "lumishelf.style.v1",
    customBg: "lumishelf.customBg.v1",
    backdrop: "lumishelf.backdrop.v1",
    glassStrength: "lumishelf.glassStrength.v1",
    overlayBlur: "lumishelf.overlayBlur.v1",
    thumbConcurrency: "lumishelf.thumbConcurrency.v1",
    keymap: "lumishelf.keymap.v1",
  };
  const PREVIEW_PAGE = 180;
  const PAGE_MORE = 180;
  const SLIDESHOW_MS = 4800;
  const BROWSER_IMAGE_EXTS = new Set([
    "jpg", "jpeg", "jpe", "jfif", "png", "apng", "gif", "webp", "bmp", "dib",
    "ico", "cur", "svg", "svgz", "avif",
  ]);

  const SHORTCUT_DEFS = [
    { id: "prev", label: "上一项（所有资源）", default: "a" },
    { id: "next", label: "下一项（所有资源）", default: "d" },
    { id: "seekBack", label: "视频快退（长按 6×）", default: "ArrowLeft" },
    { id: "seekForward", label: "视频快进（长按 3×）", default: "ArrowRight" },
    { id: "playPause", label: "播放 / 暂停", default: " " },
    { id: "brightnessUp", label: "亮度增加", default: "ArrowUp" },
    { id: "brightnessDown", label: "亮度减小", default: "ArrowDown" },
    { id: "volumeUp", label: "音量增加", default: "w" },
    { id: "volumeDown", label: "音量减小", default: "s" },
    { id: "speedUp", label: "倍速增加", default: "]" },
    { id: "speedDown", label: "倍速减小", default: "[" },
    { id: "fullscreen", label: "全屏", default: "f" },
    { id: "slideshow", label: "幻灯片", default: "p" },
  ];

  const STYLE_PRESETS = [
    { id: "classic", label: "经典", desc: "白色默认 / 可切深色", swatch: "linear-gradient(135deg,#f6f7f8,#3f6f8f)", vars: {} },
    { id: "solid-sand", label: "暖沙纯色", desc: "低饱和米棕纯色", swatch: "linear-gradient(135deg,#d8c7ac,#93621e)", vars: {
      "--bg": "#d8c7ac", "--bg-soft": "#e2d2b8", "--panel": "#eadcc4", "--panel-2": "#f1e5d1", "--panel-3": "#cbb898",
      "--border": "rgba(77,56,30,.16)", "--border-strong": "rgba(77,56,30,.28)", "--text": "#30261a", "--text-soft": "#554431",
      "--muted": "#7d6a50", "--faint": "#9a876b", "--accent": "#93621e", "--accent-bright": "#7f4f10",
      "--accent-soft": "rgba(147,98,30,.13)", "--accent-line": "rgba(147,98,30,.35)", "--viewer-bg": "#17130d",
    } },
    { id: "solid-ink", label: "青瓷纯色", desc: "深青绿纯色", swatch: "linear-gradient(135deg,#0c2020,#7bd6c3)", vars: {
      "--bg": "#0c2020", "--bg-soft": "#102a29", "--panel": "#143331", "--panel-2": "#19403b", "--panel-3": "#1f4b45",
      "--border": "rgba(180,230,214,.12)", "--border-strong": "rgba(180,230,214,.23)", "--text": "#e5f3ec", "--text-soft": "#b9d8cd",
      "--muted": "#7fa99c", "--faint": "#5a8176", "--accent": "#7bd6c3", "--accent-bright": "#a8eedf",
      "--accent-soft": "rgba(123,214,195,.13)", "--accent-line": "rgba(123,214,195,.32)", "--viewer-bg": "#061110",
    } },
    { id: "glass", label: "半透明", desc: "整体磨砂透明，不淡化内容", swatch: "linear-gradient(135deg,#172233,#9bb7ff)", vars: {
      "--bg": "#172233", "--bg-soft": "#1b283b", "--panel": "rgba(29,43,61,.62)", "--panel-2": "rgba(41,60,83,.62)",
      "--panel-3": "rgba(54,77,104,.55)", "--border": "rgba(210,230,255,.15)", "--border-strong": "rgba(210,230,255,.28)",
      "--text": "#f2f7ff", "--text-soft": "#cbd9ed", "--muted": "#91a9c4", "--faint": "#69839f",
      "--accent": "#9bb7ff", "--accent-bright": "#c2d2ff", "--accent-soft": "rgba(155,183,255,.15)",
      "--accent-line": "rgba(155,183,255,.36)", "--viewer-bg": "#0b111a",
    } },
    { id: "ink", label: "国风水墨", desc: "宣纸、墨色与留白", swatch: "linear-gradient(135deg,#e9e4d8,#4f5a50)", vars: {
      "--bg": "#e9e4d8", "--bg-soft": "#e1dbcd", "--panel": "#f3eee3", "--panel-2": "#eae4d7", "--panel-3": "#d7cebd",
      "--border": "rgba(53,49,40,.16)", "--border-strong": "rgba(53,49,40,.3)", "--text": "#2c2a24", "--text-soft": "#514c41",
      "--muted": "#7a7264", "--faint": "#9a9182", "--accent": "#4f5a50", "--accent-bright": "#333b34",
      "--accent-soft": "rgba(79,90,80,.1)", "--accent-line": "rgba(79,90,80,.3)", "--viewer-bg": "#171713",
    } },
    { id: "starry", label: "星空", desc: "深蓝星野与光点", swatch: "linear-gradient(135deg,#070b1a,#9bb7ff)", vars: {
      "--bg": "#070b1a", "--bg-soft": "#0b1124", "--panel": "#101a33", "--panel-2": "#152142", "--panel-3": "#1c2b52",
      "--border": "rgba(181,202,255,.14)", "--border-strong": "rgba(181,202,255,.26)", "--text": "#eef3ff", "--text-soft": "#c3d1f2",
      "--muted": "#8498c4", "--faint": "#5c7099", "--accent": "#9bb7ff", "--accent-bright": "#d0dcff",
      "--accent-soft": "rgba(155,183,255,.15)", "--accent-line": "rgba(155,183,255,.36)", "--viewer-bg": "#03050e",
    } },
    { id: "fresh", label: "小清新", desc: "浅绿、留白、轻盈", swatch: "linear-gradient(135deg,#eaf5ef,#4f9b7c)", vars: {
      "--bg": "#eaf5ef", "--bg-soft": "#e2f1e9", "--panel": "#f7fffb", "--panel-2": "#edf9f2", "--panel-3": "#d7ebe0",
      "--border": "rgba(31,77,59,.12)", "--border-strong": "rgba(31,77,59,.24)", "--text": "#1f4035", "--text-soft": "#37594c",
      "--muted": "#668477", "--faint": "#8da79a", "--accent": "#4f9b7c", "--accent-bright": "#36785c",
      "--accent-soft": "rgba(79,155,124,.12)", "--accent-line": "rgba(79,155,124,.3)", "--viewer-bg": "#0b1511",
    } },
    { id: "sweet", label: "甜心", desc: "奶油粉与莓果色", swatch: "linear-gradient(135deg,#fff0f4,#d9799b)", vars: {
      "--bg": "#fff0f4", "--bg-soft": "#ffe7ee", "--panel": "#fff9fb", "--panel-2": "#ffedf3", "--panel-3": "#f6d9e4",
      "--border": "rgba(100,40,63,.12)", "--border-strong": "rgba(100,40,63,.24)", "--text": "#542638", "--text-soft": "#744357",
      "--muted": "#a27487", "--faint": "#bf98a8", "--accent": "#d9799b", "--accent-bright": "#b85c7d",
      "--accent-soft": "rgba(217,121,155,.12)", "--accent-line": "rgba(217,121,155,.3)", "--viewer-bg": "#1a0b12",
    } },
    { id: "custom", label: "自定义图片", desc: "使用自己的背景图", swatch: "linear-gradient(135deg,#263142,#d4a46e)", vars: {} },
  ];

  const els = {
    body: document.body,
    sidebar: $("sidebar"),
    sidebarScrim: $("sidebarScrim"),
    sidebarClose: $("sidebarClose"),
    menuBtn: $("menuBtn"),
    chooseFolder: $("chooseFolder"),
    welcomeChoose: $("welcomeChoose"),
    welcomePath: $("welcomePath"),
    welcomeSamples: $("welcomeSamples"),
    welcomeState: $("welcomeState"),
    quickPaths: $("quickPaths"),
    pathButton: $("pathButton"),
    currentName: $("currentName"),
    fullPath: $("fullPath"),
    searchBox: $("searchBox"),
    searchInput: $("searchInput"),
    searchClear: $("searchClear"),
    searchToggleBtn: $("searchToggleBtn"),
    densityBtn: $("densityBtn"),
    recursiveBtn: $("recursiveBtn"),
    sortSelect: $("sortSelect"),
    sizeFilter: $("sizeFilter"),
    typeFilter: $("typeFilter"),
    extFilter: $("extFilter"),
    thumbSizeRange: $("thumbSizeRange"),
    thumbSizeValue: $("thumbSizeValue"),
    refreshBtn: $("refreshBtn"),
    refreshTopBtn: $("refreshTopBtn"),
    uploadBtn: $("uploadBtn"),
    uploadInput: $("uploadInput"),
    controlBtn: $("controlBtn"),
    viewerDownload: $("viewerDownload"),
    viewerDelete: $("viewerDelete"),
    controlDialog: $("controlDialog"),
    remoteNotice: $("remoteNotice"),
    remoteNoticeTitle: $("remoteNoticeTitle"),
    remoteNoticeText: $("remoteNoticeText"),
    remoteNoticeClose: $("remoteNoticeClose"),
    controlPasswordLogin: $("controlPasswordLogin"),
    controlLoginBtn: $("controlLoginBtn"),
    controlError: $("controlError"),
    controlPasswordInput: $("controlPasswordInput"),
    controlPasswordSave: $("controlPasswordSave"),
    controlPasswordState: $("controlPasswordState"),
    cacheStats: $("cacheStats"),
    settingsCacheBtn: $("settingsCacheBtn"),
    syncToggle: $("syncToggle"),
    syncStatus: $("syncStatus"),
    yearList: $("yearList"),
    navCountScreenshot: $("navCountScreenshot"),
    navCountCamera: $("navCountCamera"),
    navCountLarge: $("navCountLarge"),
    navCountRecent7: $("navCountRecent7"),
    navCountRecent30: $("navCountRecent30"),
    viewSwitch: $("viewSwitch"),
    seamlessBtn: $("seamlessBtn"),
    hideOverlaysBtn: $("hideOverlaysBtn"),
    scopeBar: $("scopeBar"),
    scopeBack: $("scopeBack"),
    scopePath: $("scopePath"),
    scopeCount: $("scopeCount"),
    rescanBtn: $("rescanBtn"),
    cacheBtn: $("cacheBtn"),
    helpBtn: $("helpBtn"),
    clearRecent: $("clearRecent"),
    recentList: $("recentList"),
    navItems: [...document.querySelectorAll(".nav-item[data-filter]")],
    navFolders: $("navFolders"),
    navCountAll: $("navCountAll"),
    navCountFolders: $("navCountFolders"),
    navCountImage: $("navCountImage"),
    navCountVideo: $("navCountVideo"),
    navCountGif: $("navCountGif"),
    navCountFav: $("navCountFav"),
    scanStrip: $("scanStrip"),
    scanTitle: $("scanTitle"),
    scanProgressBar: $("scanProgressBar"),
    scanCount: $("scanCount"),
    cancelScanBtn: $("cancelScanBtn"),
    content: $("content"),
    gallery: $("gallery"),
    folderBrowserView: $("folderBrowserView"),
    subfolderSection: $("subfolderSection"),
    folderGrid: $("folderGrid"),
    subfolderCount: $("subfolderCount"),
    currentFilesSection: $("currentFilesSection"),
    currentFilesGrid: $("currentFilesGrid"),
    currentFilesCount: $("currentFilesCount"),
    spaceView: $("spaceView"),
    spaceCanvas: $("spaceCanvas"),
    spaceSurface: $("spaceSurface"),
    spaceSummary: $("spaceSummary"),
    spaceZoomOut: $("spaceZoomOut"),
    spaceZoomIn: $("spaceZoomIn"),
    spaceZoomReset: $("spaceZoomReset"),
    spaceZoomLevel: $("spaceZoomLevel"),
    treemapTooltip: $("treemapTooltip"),
    skeletonGrid: $("skeletonGrid"),
    noResults: $("noResults"),
    noResultsTitle: $("noResultsTitle"),
    noResultsDesc: $("noResultsDesc"),
    clearFiltersBtn: $("clearFiltersBtn"),
    loadSentinel: $("loadSentinel"),
    statusText: $("statusText"),
    scanMeta: $("scanMeta"),
    ffmpegStatus: $("ffmpegStatus"),
    toastStack: $("toastStack"),

    viewer: $("viewer"),
    viewerName: $("viewerName"),
    viewerSub: $("viewerSub"),
    viewerType: $("viewerType"),
    viewerPosition: $("viewerPosition"),
    viewerDimensions: $("viewerDimensions"),
    viewerSize: $("viewerSize"),
    viewerDate: $("viewerDate"),
    gifLive: $("gifLive"),
    viewerFav: $("viewerFav"),
    viewerReveal: $("viewerReveal"),
    viewerExternal: $("viewerExternal"),
    viewerFullscreen: $("viewerFullscreen"),
    viewerHideUi: $("viewerHideUi"),
    remoteChooseDirBtn: $("remoteChooseDirBtn"),
    remoteDirBar: $("remoteDirBar"),
    remoteDirPath: $("remoteDirPath"),
    remoteDirChooseBtn: $("remoteDirChooseBtn"),
    viewerClose: $("viewerClose"),
    viewerPrev: $("viewerPrev"),
    viewerNext: $("viewerNext"),
    viewerStage: $("viewerStage"),
    viewerImage: $("viewerImage"),
    viewerVideo: $("viewerVideo"),
    viewerAudio: $("viewerAudio"),
    audioPanel: $("audioPanel"),
    audioCover: $("audioCover"),
    audioTitle: $("audioTitle"),
    audioArtist: $("audioArtist"),
    navCountAudio: $("navCountAudio"),
    viewerActionHint: $("viewerActionHint"),
    stageLoading: $("stageLoading"),
    transcodePanel: $("transcodePanel"),
    transcodeDesc: $("transcodeDesc"),
    transcodeBar: $("transcodeBar"),
    transcodePercent: $("transcodePercent"),
    cancelTranscode: $("cancelTranscode"),
    stageFallback: $("stageFallback"),
    fallbackTitle: $("fallbackTitle"),
    fallbackDesc: $("fallbackDesc"),
    fallbackOpen: $("fallbackOpen"),
    fallbackReveal: $("fallbackReveal"),
    zoomHud: $("zoomHud"),
    imageControls: $("imageControls"),
    videoControls: $("videoControls"),
    selectModeBtn: $("selectModeBtn"),
    selectionBar: $("selectionBar"),
    selectionCount: $("selectionCount"),
    selectAllBtn: $("selectAllBtn"),
    moveSelectedBtn: $("moveSelectedBtn"),
    collectSelectedBtn: $("collectSelectedBtn"),
    clearSelectionBtn: $("clearSelectionBtn"),
    selectionMarquee: $("selectionMarquee"),
    adminNoticeDialog: $("adminNoticeDialog"),
    adminNoticeOk: $("adminNoticeOk"),
    videoPlayBtn: $("videoPlayBtn"),
    videoSeek: $("videoSeek"),
    videoCurrent: $("videoCurrent"),
    videoDuration: $("videoDuration"),
    videoMuteBtn: $("videoMuteBtn"),
    videoVolume: $("videoVolume"),
    videoFullscreenBtn: $("videoFullscreenBtn"),
    zoomOut: $("zoomOut"),
    zoomReset: $("zoomReset"),
    zoomIn: $("zoomIn"),
    sharpenBtn: $("sharpenBtn"),
    rotateBtn: $("rotateBtn"),
    slideshowBtn: $("slideshowBtn"),
    speedChips: $("speedChips"),
    speedMore: $("speedMore"),
    speedInput: $("speedInput"),
    loopBtn: $("loopBtn"),
    screenshotBtn: $("screenshotBtn"),
    viewerHint: $("viewerHint"),

    pathDialog: $("pathDialog"),
    pathForm: $("pathForm"),
    pathInput: $("pathInput"),
    browseBtn: $("browseBtn"),
    folderBrowser: $("folderBrowser"),
    browseUp: $("browseUp"),
    browsePath: $("browsePath"),
    browseRefresh: $("browseRefresh"),
    browseList: $("browseList"),
    browseHint: $("browseHint"),
    browseUse: $("browseUse"),
    dialogQuickPaths: $("dialogQuickPaths"),
    dialogRecents: $("dialogRecents"),
    settingsBtn: $("settingsBtn"),
    settingsSideBtn: $("settingsSideBtn"),
    settingsDialog: $("settingsDialog"),
    lanBtn: $("lanBtn"),
    lanStartBtn: $("lanStartBtn"),
    lanStopBtn: $("lanStopBtn"),
    lanHotspotBtn: $("lanHotspotBtn"),
    lanFirewallBtn: $("lanFirewallBtn"),
    lanCaBtn: $("lanCaBtn"),
    lanCaStatus: $("lanCaStatus"),
    lanRevokeBtn: $("lanRevokeBtn"),
    lanStatus: $("lanStatus"),
    lanUrls: $("lanUrls"),
    lanQr: $("lanQr"),
    lanQrWrap: $("lanQrWrap"),
    lanCopyBtn: $("lanCopyBtn"),
    lanPasswordInput: $("lanPasswordInput"),
    lanPasswordState: $("lanPasswordState"),
    lanPasswordSave: $("lanPasswordSave"),
    styleGrid: $("styleGrid"),
    customBgInput: $("customBgInput"),
    clearCustomBg: $("clearCustomBg"),
    customBgHint: $("customBgHint"),
    sampleBgGrid: $("sampleBgGrid"),
    backdropSelect: $("backdropSelect"),
    windowOpacity: $("windowOpacity"),
    windowOpacityVal: $("windowOpacityVal"),
    overlayBlur: $("overlayBlur"),
    overlayBlurVal: $("overlayBlurVal"),
    thumbConcurrency: $("thumbConcurrency"),
    thumbConcurrencyVal: $("thumbConcurrencyVal"),
    shortcutEditor: $("shortcutEditor"),
    resetKeysBtn: $("resetKeysBtn"),
    contextMenu: $("contextMenu"),
    viewerPicture: $("viewerPicture"),
    viewerZoomOut: $("viewerZoomOut"),
    viewerZoomIn: $("viewerZoomIn"),
    viewerZoomReset: $("viewerZoomReset"),
    picturePanel: $("picturePanel"),
    pictureClose: $("pictureClose"),
    pictureReset: $("pictureReset"),
    picBrightness: $("picBrightness"),
    picBrightnessVal: $("picBrightnessVal"),
    picContrast: $("picContrast"),
    picContrastVal: $("picContrastVal"),
    picSaturation: $("picSaturation"),
    picSaturationVal: $("picSaturationVal"),
    picSharpen: $("picSharpen"),
    picSharpenVal: $("picSharpenVal"),
    picInterpolate: $("picInterpolate"),
    helpDialog: $("helpDialog"),
    engineDetail: $("engineDetail"),
    versionLabel: $("versionLabel"),
    versionBadge: $("versionBadge"),
    settingsVersion: $("settingsVersion"),
  };

  const state = {
    root: null,
    scanId: null,
    scanToken: 0,
    scanning: false,
    cachedScan: false,
    done: false,
    scanElapsed: 0,
    scanErrors: 0,
    items: [],
    results: [],
    byPath: new Map(),
    visible: 0,
    filter: "all",
    yearFilter: "",
    sizeFilter: "all",
    typeFilter: "all",
    extFilter: "",
    thumbConcurrency: 12,
    thumbSize: 224,
    search: "",
    sort: "modified-desc",
    control: { active: false, token: "" },
    libraryVersion: 0,
    pendingSyncRoot: "",
    controlNoticeId: 0,
    syncEnabled: true,
    scanWatchdog: 0,
    recursive: true,
    viewMode: "media",
    folderPath: "",
    folderChildren: [],
    currentFiles: [],
    spaceTree: null,
    spaceSignature: "",
    spaceZoom: 1,
    spacePanX: 0,
    spacePanY: 0,
    spaceZoomPath: "",
    lastFolderSignature: "",
    seamless: false,
    hideThumbOverlays: false,
    favorites: new Set(),
    recents: [],
    shortcuts: [],
    keymap: {},
    initial: null,
    density: "standard",
    theme: "dark",
    style: "classic",
    customBg: "",
    speed: 1,
    loop: false,
    renderTimer: 0,
    needsResetRender: false,
    booted: false,
    lastRenderSignature: "",
    viewer: {
      open: false,
      index: -1,
      item: null,
      type: null,
      token: 0,
      zoom: 1,
      tx: 0,
      ty: 0,
      rotate: 0,
      dragging: false,
      dragStart: null,
      slideshow: false,
      slideshowTimer: 0,
      zoomTimer: 0,
      transcoding: false,
      transcodeJob: null,
      transcodeTimer: 0,
      transcodedMode: false,
      fallbackShown: false,
      lastFocus: null,
      autoSharpen: true,
      brightness: 1,
      contrast: 1,
      saturation: 1,
      sharpness: 0,
      interpolate: true,
      seekHoldTimer: 0,
      seekWasPlaying: false,
      seekDirection: 0,
      videoMoved: false,
      uiHidden: false,
      actionTimer: 0,
      imageClickTimer: 0,
      lastSwipeAt: 0,
      nativeFullscreen: false,
      chromeTimer: 0,
      turboTimer: 0,
      turboDelta: 0,
    },
    browse: {
      path: null,
      parent: null,
      loading: false,
      requestId: 0,
    },
    selection: new Set(),
    selectMode: false,
    librarySnapshot: null,
    dragSelecting: false,
    suppressClickUntil: 0,
  };

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
  const basename = (path) => {
    if (!path) return "";
    const cleaned = String(path).replace(/[\\/]+$/, "");
    const parts = cleaned.split(/[\\/]/);
    return parts[parts.length - 1] || cleaned;
  };
  const extLabel = (ext) => String(ext || "").toUpperCase().slice(0, 5);
  const parentLabel = (folder) => {
    if (!folder) return "根目录";
    return folder.split(/[\\/]/).filter(Boolean).pop() || folder;
  };
  const humanSize = (bytes) => {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    const units = ["KB", "MB", "GB", "TB"];
    let value = n;
    for (const unit of units) {
      value /= 1024;
      if (value < 1024 || unit === "TB") return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${unit}`;
    }
    return `${n} B`;
  };
  const formatDuration = (seconds) => {
    if (!Number.isFinite(seconds) || seconds < 0) return "";
    const total = Math.round(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
  };
  const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  const formatDate = (unixSeconds) => {
    try { return dateFormatter.format(new Date(unixSeconds * 1000)); }
    catch { return "—"; }
  };

  function readStorage(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch { return fallback; }
  }
  function writeStorage(key, value) {
    try { localStorage.setItem(key, value); } catch { /* private mode */ }
  }
  function readJSON(key, fallback) {
    try {
      const parsed = JSON.parse(readStorage(key, "null"));
      return parsed ?? fallback;
    } catch { return fallback; }
  }

  async function api(url, options = {}) {
    const response = await fetch(url, {
      cache: "no-store",
      ...options,
      headers: {
        ...(state.control?.token ? { "X-LumiShelf-Control": state.control.token } : {}),
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
    let payload = null;
    try { payload = await response.json(); } catch { /* non-JSON response */ }
    if (!response.ok) {
      const error = new Error(payload?.error || `请求失败（${response.status}）`);
      error.status = response.status;
      error.payload = payload;
      error.needsElevation = Boolean(payload?.needsElevation);
      throw error;
    }
    return payload;
  }

  function toast(message, type = "", timeout = 2800) {
    const node = document.createElement("div");
    node.className = `toast ${type}`.trim();
    const dot = document.createElement("span");
    dot.className = "toast-dot";
    const text = document.createElement("span");
    text.textContent = message;
    node.append(dot, text);
    els.toastStack.appendChild(node);
    while (els.toastStack.children.length > 4) els.toastStack.firstElementChild.remove();
    setTimeout(() => {
      node.classList.add("leaving");
      setTimeout(() => node.remove(), 240);
    }, timeout);
  }

  // ---------------------------------------------------------------- preferences
  function initPreferences() {
    const params = new URLSearchParams(location.search);
    if (params.get("host") === "jade") document.documentElement.dataset.host = "jade";
    const requestedStyle = params.get("style");
    const theme = readStorage(STORAGE.theme, "light");
    state.theme = theme === "dark" ? "dark" : "light";
    applyTheme(state.theme, false);

    state.style = STYLE_PRESETS.some((preset) => preset.id === requestedStyle)
      ? requestedStyle
      : readStorage(STORAGE.style, "classic");
    state.customBg = readStorage(STORAGE.customBg, "");
    applyStyle(state.style, false);
    state.backdrop = readStorage(STORAGE.backdrop, "acrylic");
    document.documentElement.dataset.backdrop = state.backdrop;
    state.windowOpacity = Number(readStorage(STORAGE.glassStrength, "75")) || 55;
    state.overlayBlur = Number(readStorage(STORAGE.overlayBlur, "0")) || 0;
    if (els.backdropSelect) els.backdropSelect.value = state.backdrop;
    if (els.windowOpacity) els.windowOpacity.value = String(state.windowOpacity);
    if (els.windowOpacityVal) els.windowOpacityVal.textContent = `${state.windowOpacity}%`;
    if (els.overlayBlur) els.overlayBlur.value = String(state.overlayBlur);
    if (els.overlayBlurVal) els.overlayBlurVal.textContent = `${state.overlayBlur}px`;
    applyOverlayBlur(state.overlayBlur);
    applyWindowOpacity(state.windowOpacity);

    state.keymap = defaultKeymap();
    try {
      const saved = JSON.parse(readStorage(STORAGE.keymap, "{}"));
      if (saved && typeof saved === "object") {
        for (const def of SHORTCUT_DEFS) {
          if (typeof saved[def.id] === "string" && saved[def.id]) state.keymap[def.id] = saved[def.id];
        }
      }
    } catch { /* ignore malformed keymap */ }

    const density = readStorage(STORAGE.density, "standard");
    state.density = ["compact", "standard", "cinema"].includes(density) ? density : "standard";
    applyDensity(state.density, false);
    const savedThumbSize = Number(readStorage(STORAGE.thumbSize, ""));
    state.thumbSize = Number.isFinite(savedThumbSize) && savedThumbSize >= 72 && savedThumbSize <= 360
      ? savedThumbSize
      : ({ compact: 160, standard: 224, cinema: 292 }[state.density] || 224);
    applyThumbSize(state.thumbSize, false);
    state.sizeFilter = readStorage(STORAGE.sizeFilter, "") || "";
    state.typeFilter = readStorage(STORAGE.typeFilter, "all") || "all";
    state.extFilter = readStorage(STORAGE.extFilter, "") || "";
    if (els.extFilter) els.extFilter.value = state.extFilter;
    state.thumbConcurrency = clamp(Number(readStorage(STORAGE.thumbConcurrency, "12")) || 12, 1, 32);
    if (els.thumbConcurrency) els.thumbConcurrency.value = String(state.thumbConcurrency);
    if (els.thumbConcurrencyVal) els.thumbConcurrencyVal.textContent = String(state.thumbConcurrency);
    if (els.sizeFilter) els.sizeFilter.value = state.sizeFilter;
    renderTypeFilterOptions();

    const viewMode = readStorage(STORAGE.viewMode, "media");
    state.viewMode = ["media", "folders", "space"].includes(viewMode) ? viewMode : "media";
    updateViewModeUI();

    state.seamless = readStorage(STORAGE.seamless, "false") === "true";
    applySeamless(state.seamless, false);
    state.hideThumbOverlays = readStorage("lumishelf.hideThumbOverlays.v1", "false") === "true";
    applyThumbOverlaysHidden(state.hideThumbOverlays);

    state.viewer.autoSharpen = readStorage(STORAGE.sharpen, "true") !== "false";
    updateSharpenUI();

    const sort = readStorage(STORAGE.sort, "modified-desc");
    state.sort = ["modified-desc", "modified-asc", "name-asc", "name-desc", "size-desc", "size-asc", "type"].includes(sort)
      ? sort : "modified-desc";
    els.sortSelect.value = state.sort;

    state.recursive = readStorage(STORAGE.recursive, "true") !== "false";
    updateRecursiveButton();

    // Playback speed is a per-session viewing control. Starting every launch
    // at 1x avoids the old behavior where a previously saved rate made the
    // first video look like it was playing at the wrong speed.
    state.speed = 1;
    state.loop = readStorage(STORAGE.loop, "false") === "true";
    updateSpeedUI();
    els.viewerVideo.defaultPlaybackRate = 1;
    els.viewerVideo.playbackRate = 1;

    state.favorites = new Set((readJSON(STORAGE.favorites, []) || []).filter((p) => typeof p === "string"));
    state.recents = (readJSON(STORAGE.recents, []) || []).filter((r) => r && r.path).slice(0, 8);
    renderRecents();
  }

  function applyTheme(theme, persist = true) {
    state.theme = theme;
    document.documentElement.dataset.theme = theme;
    if (persist) writeStorage(STORAGE.theme, theme);
  }

  function defaultKeymap() {
    return Object.fromEntries(SHORTCUT_DEFS.map((def) => [def.id, def.default]));
  }

  function normalizeKey(value) {
    if (value === " " || value === "Spacebar") return " ";
    if (typeof value === "string" && value.length === 1) return value.toLowerCase();
    return value || "";
  }

  function keyLabel(key) {
    const labels = {
      " ": "Space", ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
      Escape: "Esc", PageUp: "PgUp", PageDown: "PgDn",
    };
    return labels[key] || String(key || "—").toUpperCase();
  }

  function keyMatches(event, action) {
    const expected = state.keymap[action] || SHORTCUT_DEFS.find((d) => d.id === action)?.default;
    if (!expected) return false;
    const actual = normalizeKey(event.key);
    if (expected === " ") return actual === " ";
    if (expected.length === 1) return actual === expected.toLowerCase();
    return actual === expected;
  }

  function saveKeymap() {
    writeStorage(STORAGE.keymap, JSON.stringify(state.keymap));
  }

  function applyStyle(style, persist = true) {
    const preset = STYLE_PRESETS.find((item) => item.id === style) || STYLE_PRESETS[0];
    state.style = preset.id;
    const root = document.documentElement;
    for (const item of STYLE_PRESETS) {
      for (const name of Object.keys(item.vars || {})) root.style.removeProperty(name);
    }
    root.dataset.style = preset.id;
    for (const [name, value] of Object.entries(preset.vars || {})) root.style.setProperty(name, value);
    root.style.removeProperty("--custom-bg");
    let image = "";
    let attachment = "";
    if (preset.id === "custom" && state.customBg) {
      root.style.setProperty("--custom-bg", `url("${state.customBg}")`);
      image = `url("${state.customBg}")`;
      attachment = "fixed";
    } else if (preset.id === "starry") {
      image = [
        "radial-gradient(1px 1px at 12% 18%, rgba(255,255,255,.85), transparent 60%)",
        "radial-gradient(1.4px 1.4px at 28% 8%, rgba(190,215,255,.85), transparent 60%)",
        "radial-gradient(1px 1px at 43% 27%, rgba(255,255,255,.6), transparent 60%)",
        "radial-gradient(1.6px 1.6px at 63% 12%, rgba(200,220,255,.8), transparent 60%)",
        "radial-gradient(1px 1px at 78% 31%, rgba(255,255,255,.7), transparent 60%)",
        "radial-gradient(1.2px 1.2px at 88% 6%, rgba(190,210,255,.8), transparent 60%)",
        "radial-gradient(ellipse at 50% 0%, rgba(90,120,255,.16), transparent 60%)",
      ].join(",");
      attachment = "fixed";
    } else if (preset.id === "ink") {
      image = [
        "radial-gradient(ellipse at 8% 88%, rgba(40,45,40,.16), transparent 32%)",
        "radial-gradient(ellipse at 88% 12%, rgba(40,45,40,.1), transparent 35%)",
        "radial-gradient(ellipse at 55% 55%, rgba(255,255,255,.22), transparent 60%)",
      ].join(",");
      attachment = "fixed";
    } else if (preset.id === "glass") {
      image = "radial-gradient(ellipse at 20% 0%, rgba(155,183,255,.12), transparent 55%), radial-gradient(ellipse at 80% 100%, rgba(120,220,200,.08), transparent 50%)";
      attachment = "fixed";
    }
    document.body.style.backgroundImage = image;
    document.body.style.backgroundAttachment = attachment;
    document.body.style.backgroundSize = image ? "cover" : "";
    if (persist) writeStorage(STORAGE.style, preset.id);
  }

  // The native window is already transparent over the Acrylic/Mica backdrop, so
  // scaling the page opacity is the real "window transparency" control. It is
  // purely CSS: the WebView2 composition (and its HWND) is never touched.
  function applyWindowOpacity(percent) {
    const value = clamp(Number(percent) || 75, 25, 100);
    document.documentElement.style.setProperty("--glass-strength", String(100 - value) + "%");
  }

  function applyOverlayBlur(pixels) {
    const value = clamp(Number(pixels) || 0, 0, 60);
    document.documentElement.style.setProperty("--overlay-blur", String(value) + "px");
  }


  async function applyNativeAppearance(persist = false) {
    if (document.documentElement.dataset.host !== "jade") return;
    const backdrop = els.backdropSelect?.value || state.backdrop || "acrylic";
    const opacity = clamp(Number(els.windowOpacity?.value) || state.windowOpacity || 75, 25, 95);
    const blur = clamp(Number(els.overlayBlur?.value) || state.overlayBlur || 0, 0, 60);
    state.backdrop = backdrop;
    document.documentElement.dataset.backdrop = backdrop;
    state.windowOpacity = opacity;
    state.overlayBlur = blur;
    if (els.windowOpacityVal) els.windowOpacityVal.textContent = `${opacity}%`;
    document.documentElement.style.setProperty("--glass-strength", String(100 - opacity) + "%");
    document.documentElement.style.setProperty("--overlay-blur", String(blur) + "px");
    applyWindowOpacity(opacity);
    if (persist) {
      writeStorage(STORAGE.backdrop, backdrop);
      writeStorage(STORAGE.glassStrength, String(opacity));
      writeStorage(STORAGE.overlayBlur, String(blur));
    }
    try {
      await api("/api/window/appearance", {
        method: "POST",
        body: JSON.stringify({ backdrop, opacity, blur }),
      });
    } catch { /* browser mode or native host unavailable */ }
  }

  function renderStyleGrid() {
    if (!els.styleGrid) return;
    els.styleGrid.replaceChildren();
    for (const preset of STYLE_PRESETS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `style-card${state.style === preset.id ? " active" : ""}`;
      button.innerHTML = `<span class="style-swatch" style="background:${preset.swatch}"></span>
        <span class="style-card-copy"><strong>${esc(preset.label)}</strong><span>${esc(preset.desc)}</span></span>`;
      button.addEventListener("click", () => {
        applyStyle(preset.id);
        renderStyleGrid();
        if (preset.id === "custom" && !state.customBg) els.customBgInput.click();
      });
      els.styleGrid.appendChild(button);
    }
    if (els.customBgHint) {
      els.customBgHint.textContent = state.customBg ? "已设置自定义背景" : "支持 JPG / PNG / WebP";
    }
  }

  let sampleBackgrounds = null;

  function renderSampleBackgrounds() {
    if (!els.sampleBgGrid) return;
    els.sampleBgGrid.replaceChildren();
    const items = Array.isArray(sampleBackgrounds) ? sampleBackgrounds : [];
    if (!items.length) {
      const hint = document.createElement("span");
      hint.className = "settings-note";
      hint.textContent = "暂无可用样例图片";
      els.sampleBgGrid.appendChild(hint);
      return;
    }
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sample-bg-card";
      button.title = item.name;
      const img = document.createElement("img");
      img.src = item.url;
      img.alt = item.label || "";
      img.loading = "lazy";
      const label = document.createElement("span");
      label.textContent = item.label || item.name;
      button.append(img, label);
      button.classList.toggle("active", state.customBg === item.url);
      button.addEventListener("click", () => {
        state.customBg = item.url;
        writeStorage(STORAGE.customBg, state.customBg);
        applyStyle("custom");
        renderStyleGrid();
        renderSampleBackgrounds();
        toast("已应用样例图片背景；可用“清除自定义背景”恢复", "info", 2600);
      });
      els.sampleBgGrid.appendChild(button);
    }
  }

  async function loadSampleBackgrounds() {
    if (sampleBackgrounds) {
      renderSampleBackgrounds();
      return;
    }
    try {
      const payload = await api("/api/backgrounds");
      sampleBackgrounds = payload.items || [];
    } catch {
      sampleBackgrounds = [];
    }
    renderSampleBackgrounds();
  }

  function renderShortcutEditor() {
    if (!els.shortcutEditor) return;
    els.shortcutEditor.replaceChildren();
    for (const def of SHORTCUT_DEFS) {
      const row = document.createElement("div");
      row.className = "shortcut-edit-row";
      row.innerHTML = `<span>${esc(def.label)}</span>`;
      const input = document.createElement("input");
      input.className = "key-input";
      input.readOnly = true;
      input.value = keyLabel(state.keymap[def.id] || def.default);
      input.title = "点击后按下新的按键";
      input.addEventListener("click", () => {
        input.classList.add("listening");
        input.value = "按下按键…";
        input.focus();
      });
      input.addEventListener("keydown", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape") {
          input.value = keyLabel(state.keymap[def.id] || def.default);
          input.classList.remove("listening");
          input.blur();
          return;
        }
        if (["Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
        const normalized = normalizeKey(event.key);
        const conflict = SHORTCUT_DEFS.find((other) =>
          other.id !== def.id && (state.keymap[other.id] || other.default) === normalized
        );
        if (conflict) {
          toast(`该按键已用于「${conflict.label}」，请换一个`, "error", 2200);
          input.value = keyLabel(state.keymap[def.id] || def.default);
          input.classList.remove("listening");
          input.blur();
          return;
        }
        state.keymap[def.id] = normalized;
        saveKeymap();
        input.value = keyLabel(state.keymap[def.id]);
        input.classList.remove("listening");
        input.blur();
        toast(`${def.label}：${keyLabel(state.keymap[def.id])}`, "info", 1400);
      });
      input.addEventListener("blur", () => {
        input.classList.remove("listening");
        if (input.value === "按下按键…") input.value = keyLabel(state.keymap[def.id] || def.default);
      });
      row.appendChild(input);
      els.shortcutEditor.appendChild(row);
    }
  }

  function openSettings(section = "") {
    renderStyleGrid();
    renderShortcutEditor();
    openDialog(els.settingsDialog);
    if (!document.body.classList.contains("lan-client")) loadLanStatus();
    if (section === "lan") loadLanStatus(true);
    loadCacheStats();
    loadSampleBackgrounds();
    if (section) {
      const target = section === "shortcuts"
        ? els.shortcutEditor?.closest(".settings-section")
        : section === "lan"
          ? els.settingsDialog.querySelector(".lan-section")
          : els.styleGrid?.closest(".settings-section");
      target?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }

  function showLanQr(url) {
    if (!els.lanQr || !els.lanQrWrap) return;
    if (!url) {
      els.lanQr.removeAttribute("src");
      els.lanQrWrap.hidden = true;
      return;
    }
    els.lanQrWrap.hidden = false;
    els.lanQr.src = `/api/lan/qr?url=${encodeURIComponent(url)}&v=${Date.now()}`;
  }

  function renderLanStatus(status) {
    if (!els.lanStatus) return;
    state.lanStatus = status || {};
    const running = Boolean(status?.running);
    const passwordSet = Boolean(status?.passwordSet);
    const controlPasswordSet = Boolean(status?.controlPasswordSet);
    els.lanStatus.textContent = running
      ? `局域网共享已开启 · HTTPS 端口 ${status.port} · 已登录设备 ${status.sessions || 0} 台`
      : "局域网共享未开启";
    if (els.lanBtn) {
      els.lanBtn.classList.toggle("active", running);
      els.lanBtn.title = running ? "局域网共享运行中" : "局域网共享";
      els.lanBtn.setAttribute("aria-pressed", running ? "true" : "false");
    }
    els.lanPasswordState.textContent = passwordSet
      ? "访问密码已设置，长期保存在本机（哈希存储）"
      : "尚未设置密码；设置后才能开启共享";
    els.lanPasswordState.style.color = passwordSet ? "var(--text-soft)" : "var(--warning, #fbbf24)";
    if (els.controlPasswordState) {
      els.controlPasswordState.textContent = controlPasswordSet
        ? "控制密码已设置；每次进入控制模式都需要输入"
        : "尚未设置控制密码；远程端不能下载或删除";
      els.controlPasswordState.style.color = controlPasswordSet ? "var(--text-soft)" : "var(--warning, #fbbf24)";
    }
    if (els.lanCaStatus) {
      if (status?.caReady && status?.caFingerprint) {
        els.lanCaStatus.textContent = "根证书 SHA-256：" + status.caFingerprint;
        els.lanCaStatus.title = status.caFingerprint;
      } else {
        els.lanCaStatus.textContent = "根证书将在首次开启共享时生成";
      }
    }
    els.lanStartBtn.disabled = running || !passwordSet;
    els.lanStopBtn.disabled = !running;
    if (els.lanRevokeBtn) els.lanRevokeBtn.disabled = !running || !(status?.sessions > 0);
    els.lanUrls.replaceChildren();
    const urls = Array.isArray(status?.urls) ? status.urls : [];
    for (const url of urls) {
      const row = document.createElement("div");
      row.className = "lan-url-row";
      const item = document.createElement("div");
      item.className = "lan-url";
      item.textContent = url;
      const qrBtn = document.createElement("button");
      qrBtn.className = "ghost-btn small lan-qr-btn";
      qrBtn.type = "button";
      qrBtn.textContent = "二维码";
      qrBtn.addEventListener("click", () => showLanQr(url));
      row.append(item, qrBtn);
      els.lanUrls.appendChild(row);
    }
    if (running && !urls.length) {
      const item = document.createElement("div");
      item.className = "lan-url";
      item.textContent = "未检测到局域网 IPv4，请先连接 Wi-Fi 或开启移动热点";
      els.lanUrls.appendChild(item);
    }
    els.lanCopyBtn.hidden = !urls.length;
    els.lanCopyBtn.dataset.url = urls[0] || "";
    els.lanHotspotBtn.hidden = !(status?.hotspotSupported ?? true);
    showLanQr(running ? urls[0] || "" : "");
    updateControlUI();
  }

  async function loadLanStatus(scroll = false) {
    if (document.body.classList.contains("lan-client")) return;
    try {
      const status = await api("/api/lan/status");
      renderLanStatus(status);
      if (scroll) els.settingsDialog.querySelector(".lan-section")?.scrollIntoView({ block: "start" });
    } catch (error) {
      if (els.lanStatus) els.lanStatus.textContent = error.message || "无法读取局域网状态";
    }
  }

  async function startLanSharing() {
    try {
      els.lanStartBtn.disabled = true;
      const status = await api("/api/lan/start", { method: "POST", body: "{}" });
      renderLanStatus(status);
      toast("局域网 HTTPS 共享已开启；手机连接同一 Wi-Fi/热点后扫码并输入密码", "info", 4600);
    } catch (error) {
      toast(error.message || "无法开启局域网共享", "error", 4200);
      await loadLanStatus();
    }
  }

  async function saveLanPassword() {
    const password = els.lanPasswordInput?.value || "";
    if (password.length < 8) {
      toast("访问密码至少需要 8 个字符", "error", 3000);
      els.lanPasswordInput?.focus();
      return;
    }
    try {
      els.lanPasswordSave.disabled = true;
      await api("/api/lan/password", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      els.lanPasswordInput.value = "";
      toast("访问密码已保存；已连接的手机需要重新登录", "info", 4200);
      await loadLanStatus();
    } catch (error) {
      toast(error.message || "保存密码失败", "error", 3500);
    } finally {
      els.lanPasswordSave.disabled = false;
    }
  }

  async function stopLanSharing() {
    try {
      const status = await api("/api/lan/stop", { method: "POST", body: "{}" });
      renderLanStatus(status);
      toast("局域网共享已停止", "info", 2200);
    } catch (error) {
      toast(error.message || "无法停止局域网共享", "error", 3000);
    }
  }

  async function revokeLanSessions() {
    const ok = window.confirm("断开所有已登录的手机？它们需要重新输入访问密码。");
    if (!ok) return;
    try {
      const result = await api("/api/lan/sessions/revoke", { method: "POST", body: "{}" });
      toast(`已断开 ${result.revoked || 0} 台设备`, "info", 2600);
      await loadLanStatus();
    } catch (error) {
      toast(error.message || "无法断开设备", "error", 3000);
    }
  }

  async function copyLanUrl() {
    const url = els.lanCopyBtn?.dataset.url;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast("访问地址已复制", "info", 1800);
    } catch {
      window.prompt("复制访问地址", url);
    }
  }

  async function openHotspotSettings() {
    try {
      await api("/api/lan/hotspot", { method: "POST", body: "{}" });
      toast("已打开 Windows 移动热点设置", "info", 2200);
    } catch (error) {
      toast(error.message || "无法打开移动热点设置", "error", 3000);
    }
  }

  async function fixLanFirewall() {
    try {
      await api("/api/lan/firewall", { method: "POST", body: "{}" });
      toast("已请求管理员权限；请在 Windows 弹窗中允许，然后让手机刷新", "info", 5200);
    } catch (error) {
      toast(error.message || "无法启动防火墙修复", "error", 4000);
    }
  }

  function isLanClient() {
    return document.body.classList.contains("lan-client");
  }

  function controlHeaders(extra = {}) {
    const headers = { ...(extra || {}) };
    if (state.control.token) headers["X-LumiShelf-Control"] = state.control.token;
    return headers;
  }

  const CONTROL_TOKEN_KEY = "lumishelf.controlSession.v1";

  function saveControlSession(token) {
    if (!token || !isLanClient()) return;
    const payload = { token, expiresAt: Date.now() + 10 * 60 * 1000 };
    try { localStorage.setItem(CONTROL_TOKEN_KEY, JSON.stringify(payload)); } catch { /* ignore */ }
  }

  function restoreControlSession() {
    if (!isLanClient()) return false;
    try {
      const raw = localStorage.getItem(CONTROL_TOKEN_KEY);
      if (!raw) return false;
      const payload = JSON.parse(raw);
      if (!payload?.token || Number(payload.expiresAt) <= Date.now()) {
        localStorage.removeItem(CONTROL_TOKEN_KEY);
        return false;
      }
      state.control.active = true;
      state.control.token = payload.token;
      updateControlUI();
      return true;
    } catch { return false; }
  }

  function clearControlSession() {
    try { localStorage.removeItem(CONTROL_TOKEN_KEY); } catch { /* ignore */ }
  }

  function updateControlUI() {
    const active = Boolean(state.control.active);
    if (els.controlBtn) {
      els.controlBtn.classList.toggle("active", active);
      els.controlBtn.title = active ? "退出远程控制模式" : "进入远程控制模式";
      els.controlBtn.setAttribute("aria-pressed", active ? "true" : "false");
    }
    const allowed = !isLanClient() || active;
    if (els.viewerDownload) els.viewerDownload.hidden = false;
    if (els.viewerDelete) els.viewerDelete.hidden = !allowed;
    if (els.uploadBtn) els.uploadBtn.hidden = !(allowed && isLanClient());
    if (els.remoteChooseDirBtn) els.remoteChooseDirBtn.hidden = !(isLanClient() && active);
    if (els.remoteDirBar) els.remoteDirBar.hidden = !(isLanClient() && active);
    if (els.remoteDirPath) els.remoteDirPath.textContent = state.root || "未选择目录";
    if (isLanClient()) {
      state.lastRenderSignature = "";
      scheduleApply();
    }
    document.body.classList.toggle("control-active", active);
    if (!allowed && state.viewer.open) closeViewer();
  }

  function openControlDialog() {
    if (state.control.active) {
      exitControlMode();
      return;
    }
    if (els.controlPasswordLogin) els.controlPasswordLogin.value = "";
    if (els.controlError) els.controlError.textContent = "";
    openDialog(els.controlDialog);
    setTimeout(() => els.controlPasswordLogin?.focus(), 80);
  }

  async function enterControlMode() {
    const password = els.controlPasswordLogin?.value || "";
    if (!password) {
      if (els.controlError) els.controlError.textContent = "请输入控制密码";
      return;
    }
    els.controlLoginBtn.disabled = true;
    if (els.controlError) els.controlError.textContent = "";
    try {
      const result = await api("/api/lan/control/login", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      state.control.active = true;
      state.control.token = result.token || "";
      saveControlSession(state.control.token);
      els.controlPasswordLogin.value = "";
      closeDialog(els.controlDialog);
      updateControlUI();
      toast("已进入远程控制模式：可下载、删除到回收站", "info", 3600);
    } catch (error) {
      if (els.controlError) els.controlError.textContent = error.message || "控制密码错误";
    } finally {
      els.controlLoginBtn.disabled = false;
    }
  }

  async function exitControlMode() {
    try {
      await api("/api/lan/control/logout", { method: "POST", body: "{}" });
    } catch { /* local state still exits */ }
    state.control.active = false;
    state.control.token = "";
    clearControlSession();
    updateControlUI();
    toast("已退出远程控制模式", "info", 2200);
  }

  function removeItemFromLibrary(path) {
    state.items = state.items.filter((item) => item.path !== path);
    state.results = state.results.filter((item) => item.path !== path);
    state.favorites.delete(path);
    state.byPath.delete(path);
    state.visible = Math.max(0, Math.min(state.visible, state.results.length));
    for (const root of [els.gallery, els.folderGrid, els.currentFilesGrid]) {
      if (!root) continue;
      for (const node of [...root.children]) {
        if (node.dataset?.path === path) node.remove();
      }
    }
    if (els.loadSentinel) els.loadSentinel.hidden = state.visible >= state.results.length;
    updateCounts();
    updateStatus();
  }

  async function downloadCurrentMedia() {
    const item = state.viewer.item;
    if (!item) return;
    try {
      const response = await fetch(`/api/download?path=${encodeURIComponent(item.path)}&v=${item.mtimeNs || item.modified}`, {
        cache: "no-store",
        headers: controlHeaders(),
      });
      if (!response.ok) {
        let message = `下载失败（${response.status}）`;
        try { message = (await response.json()).error || message; } catch { /* ignore */ }
        throw new Error(message);
      }
      const blob = await response.blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = item.name || "download";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      toast(`正在下载：${item.name}`, "info", 2200);
    } catch (error) {
      toast(error.message || "下载失败", "error", 3200);
    }
  }

  function canDeleteMedia() {
    return !isLanClient() || state.control.active;
  }

  function selectedItems() {
    return [...state.selection].map((path) => state.byPath.get(path)).filter(Boolean);
  }

  function updateSelectionUI() {
    const count = state.selection.size;
    if (els.selectionBar) els.selectionBar.hidden = !state.selectMode;
    if (els.selectionCount) els.selectionCount.textContent = `已选 ${count} 项`;
    if (els.selectModeBtn) {
      els.selectModeBtn.classList.toggle("active", state.selectMode);
      els.selectModeBtn.textContent = state.selectMode ? "退出多选" : "多选";
    }
    document.body.classList.toggle("select-mode", state.selectMode);
    for (const card of document.querySelectorAll(".card[data-path]")) {
      card.classList.toggle("is-selected", state.selection.has(card.dataset.path));
    }
  }

  function setSelectMode(enabled) {
    state.selectMode = Boolean(enabled);
    if (!state.selectMode) state.selection.clear();
    updateSelectionUI();
  }

  function toggleSelection(path) {
    if (!path) return;
    if (state.selection.has(path)) state.selection.delete(path);
    else state.selection.add(path);
    updateSelectionUI();
  }

  function clearSelection() {
    state.selection.clear();
    updateSelectionUI();
  }

  function removeItemsFromLibrary(paths) {
    const remove = new Set(paths);
    if (!remove.size) return;
    state.items = state.items.filter((item) => !remove.has(item.path));
    state.results = state.results.filter((item) => !remove.has(item.path));
    for (const path of remove) {
      state.favorites.delete(path);
      state.byPath.delete(path);
      state.selection.delete(path);
    }
    state.visible = Math.max(0, Math.min(state.visible, state.results.length));
    for (const root of [els.gallery, els.folderGrid, els.currentFilesGrid]) {
      if (!root) continue;
      for (const node of [...root.children]) if (remove.has(node.dataset?.path)) node.remove();
    }
    if (els.loadSentinel) els.loadSentinel.hidden = state.visible >= state.results.length;
    updateCounts();
    updateStatus();
    updateSelectionUI();
  }

  async function moveSelectedTo(destination) {
    const items = selectedItems();
    if (!items.length) return toast("没有选中的文件", "info", 2200);
    try {
      const result = await api("/api/move", {
        method: "POST",
        body: JSON.stringify({ paths: items.map((item) => item.path), destination }),
      });
      const moved = (result.moved || []).map((entry) => entry.from);
      removeItemsFromLibrary(moved);
      clearSelection();
      const failed = result.errors?.length || 0;
      toast(`已移动 ${moved.length} 项${failed ? `，${failed} 项失败` : ""}`, failed ? "info" : "", 3000);
    } catch (error) {
      toast(error.message || "移动失败", "error");
    }
  }

  function moveSelectedDialog() {
    if (!state.selection.size) return toast("请先选择要移动的文件", "info", 2200);
    const destination = window.prompt("输入目标文件夹路径；不存在会自动创建：", state.root || "");
    if (!destination || !destination.trim()) return;
    moveSelectedTo(destination.trim());
  }

  async function deleteMediaItem(item, closeViewerAfter = false) {
    if (!item) return;
    if (!canDeleteMedia()) {
      toast("请先进入远程控制模式", "info", 2400);
      return;
    }
    const ok = window.confirm(`把「${item.name}」移到回收站？

可以从 Windows 回收站恢复。`);
    if (!ok) return;
    try {
      await api("/api/delete", {
        method: "POST",
        body: JSON.stringify({ path: item.path }),
        headers: controlHeaders(),
      });
      removeItemFromLibrary(item.path);
      if (closeViewerAfter || state.viewer.item?.path === item.path) closeViewer();
      toast(`已移到回收站：${item.name}`, "info", 2600);
    } catch (error) {
      toast(error.message || "删除失败", "error", 4200);
    }
  }

  async function deleteCurrentMedia() {
    if (state.viewer.item) await deleteMediaItem(state.viewer.item, true);
  }

  async function saveControlPassword() {
    const password = els.controlPasswordInput?.value || "";
    if (password.length < 8) {
      toast("控制密码至少需要 8 个字符", "error", 3000);
      els.controlPasswordInput?.focus();
      return;
    }
    try {
      els.controlPasswordSave.disabled = true;
      await api("/api/lan/control-password", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      els.controlPasswordInput.value = "";
      toast("控制密码已保存；进入控制模式时每次都要输入", "info", 4200);
      await loadLanStatus();
    } catch (error) {
      toast(error.message || "保存控制密码失败", "error", 3500);
    } finally {
      els.controlPasswordSave.disabled = false;
    }
  }

  function uploadOne(file) {
    return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      request.open("POST", `/api/upload?name=${encodeURIComponent(file.name)}`);
      request.setRequestHeader("Content-Type", file.type || "application/octet-stream");
      request.setRequestHeader("X-LumiShelf-Control", state.control.token);
      request.upload.onprogress = (event) => {
        if (!event.lengthComputable) return;
        const percent = Math.round((event.loaded / event.total) * 100);
        updateStatus(`正在上传 ${file.name} · ${percent}%`, `${Math.round(file.size / 1024 / 1024)} MB`);
      };
      request.onload = () => {
        let payload = null;
        try { payload = JSON.parse(request.responseText); } catch { /* ignore */ }
        if (request.status >= 200 && request.status < 300) resolve(payload || {});
        else reject(new Error(payload?.error || `上传失败（${request.status}）`));
      };
      request.onerror = () => reject(new Error("上传连接中断"));
      request.onabort = () => reject(new Error("上传已取消"));
      request.send(file);
    });
  }

  async function uploadFiles(fileList) {
    const files = [...(fileList || [])];
    if (!files.length) return;
    if (isLanClient() && !state.control.active) {
      toast("请先进入远程控制模式", "info", 2400);
      return;
    }
    let uploaded = 0;
    for (const file of files) {
      if (file.size > 2 * 1024 * 1024 * 1024) {
        toast(`${file.name} 超过 2 GB，已跳过`, "error", 3000);
        continue;
      }
      try {
        await uploadOne(file);
        uploaded += 1;
        toast(`已上传：${file.name}`, "info", 1800);
      } catch (error) {
        toast(`${file.name}：${error.message || "上传失败"}`, "error", 3800);
      }
    }
    if (uploaded) {
      toast(`上传完成，共 ${uploaded} 个文件，已放入「LumiShelf 收件箱」`, "info", 4200);
      if (state.root) scanFolder(state.root);
    }
  }

  async function loadCacheStats() {
    if (!els.cacheStats) return;
    try {
      const stats = await api("/api/cache/stats");
      els.cacheStats.textContent = `缓存 ${stats.human} · ${stats.count} 个文件 · 上限 ${humanSize(stats.limitBytes)}；超过上限会按最久未使用自动清理。`;
    } catch {
      els.cacheStats.textContent = "缓存统计不可用";
    }
  }

  async function clearSettingsCache() {
    const ok = window.confirm("清理所有缩略图、预览、扫描索引和视频转码缓存？原始媒体不会被删除。");
    if (!ok) return;
    try {
      const result = await api("/api/cache/clear", { method: "POST", body: "{}" });
      toast(`缓存已清理，共删除 ${result.removed || 0} 个文件`, "info", 2600);
      await loadCacheStats();
    } catch (error) {
      toast(error.message || "清理缓存失败", "error", 3000);
    }
  }

  function showRemoteNotice(notice) {
    if (!els.remoteNotice || isLanClient()) return;
    const action = notice.action === "exit" ? "已退出远程控制模式" : "手机已进入远程控制模式";
    if (els.remoteNoticeTitle) {
      els.remoteNoticeTitle.textContent = action;
    }
    if (els.remoteNoticeText) {
      const when = notice.at ? new Date(notice.at * 1000).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : "";
      const who = notice.ip ? `来自 ${notice.ip}` : "";
      els.remoteNoticeText.textContent = [who, when, notice.userAgent ? "设备已连接" : ""].filter(Boolean).join(" · ");
    }
    els.remoteNotice.hidden = false;
    if (notice.action === "enter") {
      toast("有设备进入远程控制模式；可下载、上传或删除到回收站", "info", 4800);
    }
  }

  async function pollControlNotice() {
    if (!isLanClient()) {
      try {
        const notice = await api("/api/control/notice", { cache: "no-store" });
        const id = Number(notice?.id) || 0;
        if (id > state.controlNoticeId) {
          state.controlNoticeId = id;
          showRemoteNotice(notice);
        }
      } catch { /* keep polling quietly */ }
    }
    setTimeout(pollControlNotice, 2000);
  }

  async function pollLibraryState() {
    if (!state.booted) {
      setTimeout(pollLibraryState, 2000);
      return;
    }
    try {
      const info = await api("/api/library/state", { cache: "no-store" });
      if (typeof info.syncEnabled === "boolean") {
        state.syncEnabled = info.syncEnabled;
        if (els.syncToggle) els.syncToggle.checked = info.syncEnabled;
        if (els.syncStatus) {
          els.syncStatus.textContent = info.syncEnabled
            ? "自动同步已开启：一端切换目录，另一端会自动跟随"
            : "自动同步已关闭：仅手动刷新";
        }
      }
      const version = Number(info?.version) || 0;
      if (!state.syncEnabled) {
        // Do not auto-navigate while synchronization is disabled.
      } else if (version && version !== state.libraryVersion) {
        state.libraryVersion = version;
        if (info.root && info.root !== state.root) {
          if (state.scanning) {
            state.pendingSyncRoot = info.root;
          } else {
            const who = info.source === "remote" ? "手机端" : "电脑端";
            toast(`${who}已切换媒体目录，正在同步…`, "info", 2800);
            await scanFolder(info.root);
          }
        }
      }
    } catch { /* offline / transient */ }
    if (!state.scanning && state.pendingSyncRoot && state.syncEnabled) {
      const root = state.pendingSyncRoot;
      state.pendingSyncRoot = "";
      if (root && root !== state.root) scanFolder(root);
    }
    setTimeout(pollLibraryState, 1600);
  }

  async function setSyncEnabled(enabled) {
    try {
      const result = await api("/api/sync", {
        method: "POST",
        body: JSON.stringify({ enabled }),
      });
      state.syncEnabled = Boolean(result.enabled);
      if (els.syncToggle) els.syncToggle.checked = state.syncEnabled;
      if (els.syncStatus) {
        els.syncStatus.textContent = state.syncEnabled
          ? "自动同步已开启：一端切换目录，另一端会自动跟随"
          : "自动同步已关闭：仅手动刷新";
      }
      toast(state.syncEnabled ? "已开启双端自动同步" : "已关闭双端自动同步", "info", 2400);
    } catch (error) {
      if (els.syncToggle) els.syncToggle.checked = state.syncEnabled;
      toast(error.message || "无法切换同步状态", "error", 3000);
    }
  }

  function hideContextMenu() {
    if (els.contextMenu) els.contextMenu.hidden = true;
  }

  function showContextMenu(x, y) {
    if (!els.contextMenu) return;
    els.contextMenu.hidden = false;
    const rect = els.contextMenu.getBoundingClientRect();
    els.contextMenu.style.left = `${Math.max(8, Math.min(window.innerWidth - rect.width - 8, x))}px`;
    els.contextMenu.style.top = `${Math.max(8, Math.min(window.innerHeight - rect.height - 8, y))}px`;
  }

  function readImageAsBackground(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const image = new Image();
        image.onerror = reject;
        image.onload = () => {
          const max = 1800;
          const scale = Math.min(1, max / Math.max(image.width, image.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.72));
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function applyDensity(density, persist = true, updateSize = false) {
    state.density = density;
    document.body.dataset.density = density;
    if (updateSize) {
      applyThumbSize({ compact: 160, standard: 224, cinema: 292 }[density] || 224, persist);
    }
    els.densityBtn.title = {
      compact: "缩略图密度：紧凑（点击切换）",
      standard: "缩略图密度：标准（点击切换）",
      cinema: "缩略图密度：影院（点击切换）",
    }[density];
    if (persist) writeStorage(STORAGE.density, density);
  }

  function applyThumbSize(value, persist = true) {    const size = clamp(Math.round(Number(value) || 224), 72, 360);
    state.thumbSize = size;
    // Change CSS variables only. Re-rendering the whole grid while dragging a
    // range control is what used to make the UI lock up.
    document.body.style.setProperty("--card-min", `${size}px`);
    document.body.style.setProperty("--seamless-min", `${Math.max(56, Math.round(size * 0.7))}px`);
    if (els.thumbSizeRange) els.thumbSizeRange.value = String(size);
    if (els.thumbSizeValue) els.thumbSizeValue.textContent = String(size);
    if (persist) writeStorage(STORAGE.thumbSize, String(size));
  }

  function applySeamless(enabled, persist = true) {
    state.seamless = !!enabled;
    document.body.classList.toggle("seamless-grid", state.seamless);
    els.seamlessBtn.classList.toggle("active", state.seamless);
    els.seamlessBtn.setAttribute("aria-pressed", state.seamless ? "true" : "false");
    els.seamlessBtn.title = state.seamless ? "无缝方格视图（已开启）" : "无缝方格视图";
    if (persist) writeStorage(STORAGE.seamless, String(state.seamless));
  }

  function applyThumbOverlaysHidden(hidden, persist = true) {
    state.hideThumbOverlays = Boolean(hidden);
    document.body.classList.toggle("hide-thumb-overlays", state.hideThumbOverlays);
    if (els.hideOverlaysBtn) {
      els.hideOverlaysBtn.classList.toggle("active", state.hideThumbOverlays);
      els.hideOverlaysBtn.title = state.hideThumbOverlays
        ? "专注看图已开启：点击恢复叠加图标"
        : "专注看图：隐藏缩略图叠加图标";
      els.hideOverlaysBtn.setAttribute("aria-pressed", state.hideThumbOverlays ? "true" : "false");
    }
    if (persist) writeStorage("lumishelf.hideThumbOverlays.v1", String(state.hideThumbOverlays));
  }

  function updateViewModeUI() {
    for (const button of els.viewSwitch.querySelectorAll("button[data-view]")) {
      const active = button.dataset.view === state.viewMode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    }
    if (els.navFolders) {
      const active = state.viewMode !== "media";
      els.navFolders.classList.toggle("active", active);
      els.navFolders.setAttribute("aria-current", active ? "page" : "false");
    }
    updateScopeBar();
  }

  function updateScopeBar() {
    const browserMode = state.viewMode === "folders" || state.viewMode === "space";
    els.scopeBar.hidden = !(browserMode && state.root);
    if (!browserMode || !state.root) return;
    els.scopeBack.disabled = !state.folderPath;
    els.scopePath.textContent = state.folderPath ? `根目录 / ${state.folderPath}` : "根目录";
    els.scopePath.title = state.folderPath || "根目录";
    if (state.viewMode === "folders") {
      els.scopeCount.textContent = `${state.folderChildren.length} 个文件夹 · ${state.currentFiles.length} 个文件`;
    } else {
      const tree = state.spaceTree;
      els.scopeCount.textContent = tree && tree.size
        ? `${humanSize(tree.size)} · ${tree.count} 项媒体`
        : "";
    }
  }

  function updateSharpenUI() {
    els.sharpenBtn.classList.toggle("active", state.viewer.autoSharpen);
    els.sharpenBtn.setAttribute("aria-pressed", state.viewer.autoSharpen ? "true" : "false");
    els.sharpenBtn.title = state.viewer.autoSharpen ? "自动插值锐化：开" : "自动插值锐化：关";
  }

  function updateRecursiveButton() {
    els.recursiveBtn.classList.toggle("active", state.recursive);
    els.recursiveBtn.setAttribute("aria-pressed", state.recursive ? "true" : "false");
  }

  function updateSpeedUI() {
    const current = String(Math.round(state.speed * 100) / 100);
    [...els.speedChips.querySelectorAll("button")].forEach((button) => {
      button.classList.toggle("active", Math.abs(Number(button.dataset.speed) - state.speed) < 0.001);
    });
    const hasOption = [...els.speedMore.options].some((option) => option.value === current);
    els.speedMore.value = hasOption ? current : "";
    if (document.activeElement !== els.speedInput) {
      els.speedInput.value = current;
    }
    els.loopBtn.classList.toggle("active", state.loop);
    els.loopBtn.setAttribute("aria-pressed", state.loop ? "true" : "false");
  }

  // ---------------------------------------------------------------- recents & shortcuts
  function addRecent(path) {
    if (!path) return;
    state.recents = [
      { path, name: basename(path), at: Date.now() },
      ...state.recents.filter((r) => r.path !== path),
    ].slice(0, 8);
    writeStorage(STORAGE.recents, JSON.stringify(state.recents));
    renderRecents();
  }

  function renderRecents() {
    const list = els.recentList;
    list.replaceChildren();
    if (!state.recents.length) {
      const p = document.createElement("p");
      p.className = "side-empty";
      p.textContent = "还没有打开过文件夹";
      list.appendChild(p);
    } else {
      for (const recent of state.recents) {
        const button = document.createElement("button");
        button.className = "recent-item";
        if (state.root === recent.path) button.classList.add("active");
        button.title = recent.path;
        button.innerHTML = `<svg><use href="#i-folder"/></svg><span class="recent-name">${esc(recent.name || basename(recent.path))}</span>`;
        button.addEventListener("click", () => {
          closeSidebar();
          scanFolder(recent.path);
        });
        list.appendChild(button);
      }
    }
    renderDialogRecents();
  }

  function renderDialogRecents() {
    const list = els.dialogRecents;
    list.replaceChildren();
    if (!state.recents.length) {
      const p = document.createElement("p");
      p.className = "side-empty";
      p.textContent = "暂无记录";
      list.appendChild(p);
      return;
    }
    for (const recent of state.recents) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "dialog-recent";
      button.innerHTML = `<svg><use href="#i-clock"/></svg><span>${esc(recent.path)}</span><small>${esc(recent.name || "")}</small>`;
      button.addEventListener("click", () => {
        closeDialog(els.pathDialog);
        scanFolder(recent.path);
      });
      list.appendChild(button);
    }
  }

  function renderShortcuts() {
    for (const container of [els.quickPaths, els.dialogQuickPaths]) {
      if (!container) continue;
      container.replaceChildren();
      const thisPc = document.createElement("button");
      thisPc.type = "button";
      thisPc.className = "quick-path quick-this-pc";
      thisPc.title = "从此电脑选择磁盘或位置";
      thisPc.innerHTML = `<svg><use href="#i-monitor"/></svg><span>此电脑</span>`;
      thisPc.addEventListener("click", () => {
        openPathDialog();
        requestAnimationFrame(() => browseTo(""));
      });
      container.appendChild(thisPc);
      for (const shortcut of state.shortcuts) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "quick-path";
        button.title = shortcut.path;
        button.innerHTML = `<svg><use href="#i-folder"/></svg><span>${esc(shortcut.label)}</span>`;
        button.addEventListener("click", () => {
          closeDialog(els.pathDialog);
          scanFolder(shortcut.path);
        });
        container.appendChild(button);
      }
    }
  }

  // ---------------------------------------------------------------- scanning
  function updatePathDisplay() {
    const root = state.root;
    els.currentName.textContent = root ? basename(root) || root : "选择你的影像文件夹";
    els.fullPath.textContent = root || "未选择文件夹";
    if (els.remoteDirPath) els.remoteDirPath.textContent = root || "未选择目录";
    els.fullPath.title = root || "";
    els.pathButton.title = root ? `${root} — 点击打开其他文件夹` : "打开媒体文件夹";
    document.title = root ? `${basename(root)} · LumiShelf` : "LumiShelf · 光屉 — 本地影像库";
  }

  function setRootUrl(path) {
    try {
      const url = new URL(window.location.href);
      if (path) url.searchParams.set("dir", path);
      else url.searchParams.delete("dir");
      history.replaceState(null, "", url);
    } catch { /* ignore */ }
  }

  async function scanFolder(path) {
    const raw = String(path || "").trim().replace(/^"|"$/g, "");
    if (!raw) {
      openPathDialog();
      return;
    }
    closeDialog(els.pathDialog);
    closeSidebar();

    const previousScan = state.scanId;
    state.scanToken += 1;
    const token = state.scanToken;
    if (previousScan) {
      api(`/api/scan/${previousScan}/cancel`, { method: "POST" }).catch(() => {});
    }

    state.root = raw;
    state.scanId = null;
    state.scanning = true;
    state.cachedScan = false;
    state.done = false;
    clearScanWatchdog();
    armScanWatchdog(token);
    state.scanElapsed = 0;
    state.scanErrors = 0;
    state.items = [];
    state.results = [];
    state.byPath = new Map();
    state.visible = 0;
    state.filter = "all";
    state.yearFilter = "";
    state.search = "";
    state.needsResetRender = false;
    state.lastRenderSignature = "";
    state.lastFolderSignature = "";
    state.folderPath = "";
    state.folderChildren = [];
    state.currentFiles = [];
    state.spaceTree = null;
    state.spaceSignature = "";
    state.spaceZoom = 1;
    state.spacePanX = 0;
    state.spacePanY = 0;
    clearTimeout(state.renderTimer);
    els.searchInput.value = "";
    els.searchBox.classList.remove("has-query");
    updateFilterButtons();
    updateViewModeUI();

    updatePathDisplay();
    setRootUrl(raw);
    addRecent(raw);
    writeStorage(STORAGE.lastRoot, raw);
    closeSidebar();
    els.content.scrollTop = 0;

    els.welcomeState.hidden = true;
    els.noResults.hidden = true;
    els.gallery.hidden = true;
    els.gallery.replaceChildren();
    els.skeletonGrid.hidden = false;
    els.loadSentinel.hidden = true;
    els.scanStrip.hidden = false;
    els.scanTitle.textContent = `正在扫描「${basename(raw)}」…`;
    els.scanCount.textContent = "0 项";
    els.scanProgressBar.style.animation = "";
    updateCounts();
    updateStatus("正在扫描文件夹…", "0 图片 · 0 视频");

    try {
        const payload = await api("/api/scan", {
        method: "POST",
        body: JSON.stringify({ path: raw, recursive: state.recursive }),
      });
      if (token !== state.scanToken) return;
      state.root = payload.root || raw;
      state.libraryVersion = Number(payload.libraryVersion) || state.libraryVersion;
      state.scanId = payload.scanId;
      updatePathDisplay();
      addRecent(state.root);
      writeStorage(STORAGE.lastRoot, state.root);
      setRootUrl(state.root);
      pollScan(payload.scanId, token, 0);
    } catch (error) {
      if (token !== state.scanToken) return;
      failScan(error);
    }
  }

  function clearScanWatchdog() {
    if (state.scanWatchdog) {
      clearTimeout(state.scanWatchdog);
      state.scanWatchdog = 0;
    }
  }

  function armScanWatchdog(token, scanId = "") {
    clearScanWatchdog();
    state.scanWatchdog = window.setTimeout(() => {
      if (token !== state.scanToken || !state.scanning) return;
      const id = scanId || state.scanId;
      if (id) api(`/api/scan/${id}/cancel`, { method: "POST" }).catch(() => {});
      state.scanning = false;
      state.done = true;
      state.scanId = null;
      els.scanStrip.hidden = true;
      els.skeletonGrid.hidden = true;
      applyFilters(false, true);
      updateStatus(
        state.items.length ? `扫描超时，保留 ${state.items.length} 项媒体` : "扫描超时，没有收到媒体数据",
        "可点击刷新重新扫描"
      );
      toast("扫描超时：服务器没有及时返回，请重试或换一个目录", "error", 5200);
    }, 90000);
  }

  async function pollScan(scanId, token, since) {
    if (token !== state.scanToken) return;
    armScanWatchdog(token, scanId);
    try {
      const payload = await api(`/api/scan/${scanId}?since=${since}`);
      if (token !== state.scanToken) return;

      if (payload.items?.length) {
        state.items.push(...payload.items);
        scheduleApply();
      }
      state.scanElapsed = payload.elapsed || 0;
      state.cachedScan = Boolean(payload.cached);
      state.scanErrors = payload.errors?.length || 0;
      els.scanCount.textContent = `已发现 ${state.items.length} 项`;
      els.scanTitle.textContent = `正在扫描「${basename(state.root)}」…`;
      updateCounts();
      updateStatus(
        `正在扫描 · 已发现 ${state.items.length} 项`,
        `${payload.images || 0} 图片 · ${payload.videos || 0} 视频 · ${payload.audios || 0} 音频`
      );

      const next = Number.isFinite(payload.next) ? payload.next : since + (payload.items?.length || 0);
      const hasMore = next < (payload.total || 0);
      if (payload.status === "scanning" || hasMore) {
        setTimeout(() => pollScan(scanId, token, next), hasMore ? 30 : 160);
      } else {
        finishScan(payload);
      }
    } catch (error) {
      if (token !== state.scanToken) return;
      failScan(error);
    }
  }

  function finishScan(payload) {
    clearScanWatchdog();
    state.scanning = false;
    state.cachedScan = false;
    state.done = true;
    state.scanId = null;
    state.scanElapsed = payload?.elapsed || state.scanElapsed;
    els.scanStrip.hidden = true;
    els.skeletonGrid.hidden = true;
    els.scanProgressBar.style.animation = "";
    applyFilters(false, true);
    if (payload?.status === "cancelled") {
      updateStatus(`扫描已停止，保留 ${state.items.length} 项媒体`, "");
    } else if (payload?.status === "error") {
      updateStatus("扫描中断，已保留找到的媒体", "");
      toast(payload.errors?.[0] || "扫描中断", "error", 4200);
    } else {
      updateStatus(
        state.items.length
          ? `扫描完成 · 找到 ${state.items.length} 项媒体`
          : "扫描完成 · 没有找到图片或视频",
        `${payload?.images || 0} 图片 · ${payload?.videos || 0} 视频 · ${payload?.audios || 0} 音频 · ${state.scanElapsed.toFixed(1)}s`
      );
      if (state.scanErrors) toast("部分子目录没有读取权限，已跳过", "info", 3600);
    }
  }

  function failScan(error) {
    clearScanWatchdog();
    state.scanning = false;
    state.done = true;
    state.scanId = null;
    state.root = null;
    state.items = [];
    state.results = [];
    state.byPath = new Map();
    state.visible = 0;
    state.scanToken += 1;
    els.scanStrip.hidden = true;
    els.skeletonGrid.hidden = true;
    els.gallery.hidden = true;
    els.noResults.hidden = true;
    els.welcomeState.hidden = false;
    els.loadSentinel.hidden = true;
    updatePathDisplay();
    setRootUrl(null);
    try { localStorage.removeItem(STORAGE.lastRoot); } catch { /* ignore */ }
    updateCounts();
    updateStatus("未能打开文件夹", "请选择其他文件夹");
    toast(error?.message || String(error), "error", 5000);
  }

  async function cancelScan(notify = true) {
    clearScanWatchdog();
    const scanId = state.scanId;
    if (!scanId) return;
    state.scanToken += 1;
    state.scanning = false;
    state.done = true;
    state.scanId = null;
    els.scanStrip.hidden = true;
    els.skeletonGrid.hidden = true;
    api(`/api/scan/${scanId}/cancel`, { method: "POST" }).catch(() => {});
    applyFilters(false, true);
    updateStatus(`扫描已停止 · 保留 ${state.items.length} 项媒体`, "");
    if (notify) toast(`已停止扫描，保留 ${state.items.length} 项结果`, "info");
  }

  function scheduleApply() {
    if (state.renderTimer) return;
    state.renderTimer = window.setTimeout(() => {
      state.renderTimer = 0;
      applyFilters(false, false);
    }, 130);
  }

  // ---------------------------------------------------------------- filtering
  function normalize(value) {
    return String(value || "").toLocaleLowerCase("zh-CN");
  }

  function isScreenshotItem(item) {
    const haystack = `${item.name || ""} ${item.folder || ""}`;
    return /(screenshot|screen[\s_-]?shot|截屏|截图|屏幕截图|snipaste|snap[\s_-]?\d)/i.test(haystack);
  }

  function isCameraItem(item) {
    if (isScreenshotItem(item)) return false;
    const haystack = `${item.name || ""} ${item.folder || ""}`;
    return /(^|[\\/_\s-])(dsc|dscf|dscn|img|pxl|vid|gopr|dji|mavic|photo|dcim)[\s_-]?\d/i.test(haystack)
      || /(相机|camera|dcim|photos)/i.test(item.folder || "");
  }

  function itemYear(item) {
    const stamp = Number(item.modified) || 0;
    return stamp > 0 ? new Date(stamp * 1000).getFullYear() : 0;
  }

  function renderYearList() {
    if (!els.yearList) return;
    const years = [...new Set(state.items.map(itemYear).filter((year) => year > 1900))]
      .sort((a, b) => b - a);
    els.yearList.replaceChildren();
    if (!years.length) {
      const empty = document.createElement("span");
      empty.className = "year-chip";
      empty.textContent = "暂无年份";
      els.yearList.appendChild(empty);
      return;
    }
    const makeChip = (label, value) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "year-chip";
      button.textContent = label;
      button.classList.toggle("active", state.yearFilter === value);
      button.addEventListener("click", () => {
        state.yearFilter = state.yearFilter === value ? "" : value;
        applyFilters(true, true);
        els.content.scrollTop = 0;
      });
      els.yearList.appendChild(button);
    };
    if (state.yearFilter) makeChip("全部年份", "");
    for (const year of years) makeChip(String(year), String(year));
  }

  function computeCounts() {
    let images = 0;
    let videos = 0;
    let audios = 0;
    let gifs = 0;
    let favorites = 0;
    let screenshot = 0;
    let camera = 0;
    let large = 0;
    let recent7 = 0;
    let recent30 = 0;
    const now = Date.now() / 1000;
    const folderSet = new Set();
    const scoped = state.viewMode !== "media" && state.folderPath;
    const prefix = state.folderPath ? state.folderPath + "\\" : "";
    for (const item of state.items) {
      if (scoped) {
        const folder = item.folder || "";
        if (folder !== state.folderPath && !folder.startsWith(prefix)) continue;
      }
      folderSet.add(item.folder || "");
      if (item.type === "image") {
        if (item.animated) gifs += 1;
        else images += 1;
      } else if (item.type === "audio") {
        audios += 1;
      } else {
        videos += 1;
      }
      if (state.favorites.has(item.path)) favorites += 1;
      if (isScreenshotItem(item)) screenshot += 1;
      if (isCameraItem(item)) camera += 1;
      if (Number(item.size) >= 100 * 1024 * 1024) large += 1;
      const age = now - (Number(item.modified) || 0);
      if (age <= 7 * 86400) recent7 += 1;
      if (age <= 30 * 86400) recent30 += 1;
    }
    return {
      all: images + gifs + videos + audios,
      images,
      videos,
      audios,
      gifs,
      favorites,
      screenshot,
      camera,
      large,
      recent7,
      recent30,
      folders: folderSet.size,
    };
  }

  function updateCounts() {
    const counts = computeCounts();
    els.navCountAll.textContent = String(counts.all);
    if (els.navCountFolders) {
      els.navCountFolders.textContent = String(
        state.viewMode === "folders" ? state.folderChildren.length : counts.folders
      );
    }
    els.navCountImage.textContent = String(counts.images);
    els.navCountVideo.textContent = String(counts.videos);
    els.navCountAudio.textContent = String(counts.audios);
    els.navCountGif.textContent = String(counts.gifs);
    els.navCountFav.textContent = String(counts.favorites);
    els.navCountScreenshot.textContent = String(counts.screenshot);
    els.navCountCamera.textContent = String(counts.camera);
    els.navCountLarge.textContent = String(counts.large);
    els.navCountRecent7.textContent = String(counts.recent7);
    els.navCountRecent30.textContent = String(counts.recent30);
    renderYearList();
    if (els.navFolders) {
      const active = state.viewMode !== "media";
      els.navFolders.classList.toggle("active", active);
      els.navFolders.setAttribute("aria-current", active ? "page" : "false");
    }
  }

  function updateFilterButtons() {
    for (const item of els.navItems) {
      const active = item.dataset.filter === state.filter;
      item.classList.toggle("active", active);
      item.setAttribute("aria-current", active ? "page" : "false");
    }
    for (const chip of els.yearList?.querySelectorAll(".year-chip") || []) {
      chip.classList.toggle("active", chip.textContent === (state.yearFilter || "全部年份"));
    }
  }

  function parseExtFilter(value) {
    return new Set(
      String(value || "")
        .toLowerCase()
        .split(/[\s,;，；]+/)
        .map((item) => item.replace(/^\./, "").trim())
        .filter(Boolean)
    );
  }

  function renderTypeFilterOptions() {
    if (!els.typeFilter) return;
    const exts = [...new Set(state.items.map((item) => String(item.ext || "").toLowerCase()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
    const signature = exts.join("|");
    if (signature === state.typeFilterSignature) return;
    state.typeFilterSignature = signature;
    const selected = state.typeFilter || "all";
    const options = [
      '<option value="all">全部类型</option>',
      '<optgroup label="分类">',
      '<option value="image">图片（不含动图）</option>',
      '<option value="video">视频</option>',
      '<option value="audio">音频</option>',
      '<option value="gif">动图 GIF / APNG</option>',
      "</optgroup>",
    ];
    if (exts.length) {
      options.push('<optgroup label="扩展名">');
      for (const ext of exts) {
        options.push(`<option value="ext:${esc(ext)}">.${esc(ext)}</option>`);
      }
      options.push("</optgroup>");
    }
    els.typeFilter.innerHTML = options.join("");
    const valid = [...els.typeFilter.options].some((option) => option.value === selected);
    if (!valid && selected !== "all") {
      state.typeFilter = "all";
      writeStorage(STORAGE.typeFilter, "all");
    }
    els.typeFilter.value = state.typeFilter || "all";
  }

  function applyFilters(resetVisible = false, finalPass = false) {
    if (resetVisible) {
      state.visible = 0;
      state.lastRenderSignature = "";
    }
    renderTypeFilterOptions();
    const query = normalize(state.search).trim();
    const now = Date.now() / 1000;
    const sizeLimit = (value) => Number(value || 0) * 1024 * 1024;
    const wantedExts = parseExtFilter(state.extFilter);
    let results = state.items.filter((item) => {
      if (state.filter === "image" && (item.type !== "image" || item.animated)) return false;
      if (state.filter === "video" && item.type !== "video") return false;
      if (state.filter === "audio" && item.type !== "audio") return false;
      if (state.filter === "gif" && !item.animated) return false;
      if (state.filter === "favorite" && !state.favorites.has(item.path)) return false;
      if (state.filter === "screenshot" && !isScreenshotItem(item)) return false;
      if (state.filter === "camera" && !isCameraItem(item)) return false;
      if (state.filter === "large" && Number(item.size || 0) < 100 * 1024 * 1024) return false;
      if (state.filter === "recent7" && now - (Number(item.modified) || 0) > 7 * 86400) return false;
      if (state.filter === "recent30" && now - (Number(item.modified) || 0) > 30 * 86400) return false;
      if (state.yearFilter && String(itemYear(item)) !== state.yearFilter) return false;

      const bytes = Number(item.size || 0);
      if (state.sizeFilter === "lt1" && bytes >= sizeLimit(1)) return false;
      if (state.sizeFilter === "1to10" && (bytes < sizeLimit(1) || bytes > sizeLimit(10))) return false;
      if (state.sizeFilter === "10to100" && (bytes < sizeLimit(10) || bytes > sizeLimit(100))) return false;
      if (state.sizeFilter === "100to1000" && (bytes < sizeLimit(100) || bytes > sizeLimit(1000))) return false;
      if (state.sizeFilter === "gt1000" && bytes <= sizeLimit(1000)) return false;

      if (wantedExts.size && !wantedExts.has(String(item.ext || "").toLowerCase())) {
        return false;
      }
      if (state.typeFilter && state.typeFilter !== "all") {
        if (state.typeFilter.startsWith("ext:")) {
          if (String(item.ext || "").toLowerCase() !== state.typeFilter.slice(4)) return false;
        } else if (state.typeFilter === "image") {
          if (item.type !== "image" || item.animated) return false;
        } else if (state.typeFilter === "video" && item.type !== "video") {
          return false;
        } else if (state.typeFilter === "audio" && item.type !== "audio") {
          return false;
        } else if (state.typeFilter === "gif" && !item.animated) {
          return false;
        }
      }

      if (query) {
        const haystack = `${item.name} ${item.ext} ${item.folder} ${item.path}`.toLocaleLowerCase("zh-CN");
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    const compare = {
      "modified-desc": (a, b) => b.modified - a.modified || a.name.localeCompare(b.name, "zh-CN", { numeric: true }),
      "modified-asc": (a, b) => a.modified - b.modified || a.name.localeCompare(b.name, "zh-CN", { numeric: true }),
      "name-asc": (a, b) => a.name.localeCompare(b.name, "zh-CN", { numeric: true, sensitivity: "base" }),
      "name-desc": (a, b) => b.name.localeCompare(a.name, "zh-CN", { numeric: true, sensitivity: "base" }),
      "size-desc": (a, b) => b.size - a.size || a.name.localeCompare(b.name, "zh-CN", { numeric: true }),
      "size-asc": (a, b) => a.size - b.size || a.name.localeCompare(b.name, "zh-CN", { numeric: true }),
      "type": (a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name, "zh-CN", { numeric: true }),
    }[state.sort] || ((a, b) => b.modified - a.modified);

    results = state.scanning ? results : results.slice().sort(compare);
    state.results = results;
    state.byPath = new Map(results.map((item) => [item.path, item]));
    if (!state.visible) state.visible = Math.min(PREVIEW_PAGE, results.length);
    state.visible = clamp(state.visible, 0, Math.max(results.length, 1));

    if (state.viewMode === "folders") {
      const browser = buildFolderBrowser(results);
      state.folderChildren = browser.children;
      state.currentFiles = browser.files;
      state.spaceTree = null;
    } else if (state.viewMode === "space") {
      state.folderChildren = [];
      state.currentFiles = [];
      state.spaceTree = buildSpaceTree(results);
    } else {
      state.folderChildren = [];
      state.currentFiles = [];
      state.spaceTree = null;
    }

    updateCounts();
    updateFilterButtons();
    updateViewModeUI();
    renderCurrentView();
    updateEmptyState();
    updateStatus();
    if (state.viewMode !== "media") els.loadSentinel.hidden = true;
    else if (finalPass && !state.scanning && state.items.length && state.visible < state.results.length) {
      els.loadSentinel.hidden = false;
    }
  }

  function buildFolderBrowser(results) {
    const base = state.folderPath || "";
    const prefix = base ? base + "\\" : "";
    const children = new Map();
    const files = [];
    for (const item of results) {
      const folder = item.folder || "";
      let relative = "";
      if (folder === base) {
        files.push(item);
        continue;
      }
      if (!base) relative = folder;
      else if (folder.startsWith(prefix)) relative = folder.slice(prefix.length);
      else continue;
      if (!relative) {
        files.push(item);
        continue;
      }
      const segment = relative.split(/[\\/]/)[0];
      const childPath = base ? `${base}\\${segment}` : segment;
      let group = children.get(childPath);
      if (!group) {
        group = {
          folder: childPath,
          label: segment,
          count: 0,
          images: 0,
          gifs: 0,
          videos: 0,
          audios: 0,
          size: 0,
          cover: item.type === "audio" ? null : item,
        };
        children.set(childPath, group);
      }
      group.count += 1;
      group.size += item.size || 0;
      if (item.type === "image") {
        if (item.animated) group.gifs += 1;
        else group.images += 1;
      } else if (item.type === "audio") {
        group.audios += 1;
      } else {
        group.videos += 1;
      }
    }
    return {
      children: [...children.values()].sort((a, b) => a.label.localeCompare(b.label, "zh-CN", { numeric: true, sensitivity: "base" })),
      files,
    };
  }

  function buildSpaceTree(results) {
    const base = state.folderPath || "";
    const prefix = base ? base + "\\" : "";
    const root = {
      name: base ? base.split(/[\\/]/).filter(Boolean).pop() || "根目录" : "根目录",
      path: base,
      type: "root",
      size: 0,
      count: 0,
      children: [],
      item: null,
    };
    const folders = new Map([["", root]]);
    for (const item of results) {
      const folder = item.folder || "";
      if (base && folder !== base && !folder.startsWith(prefix)) continue;
      const relative = !base ? folder : folder === base ? "" : folder.slice(prefix.length);
      let node = root;
      let accumulated = "";
      for (const segment of relative.split(/[\\/]/).filter(Boolean)) {
        accumulated = accumulated ? `${accumulated}\\${segment}` : segment;
        let child = folders.get(accumulated);
        if (!child) {
          child = {
            name: segment,
            path: base ? `${base}\\${accumulated}` : accumulated,
            type: "folder",
            size: 0,
            count: 0,
            children: [],
            item: null,
          };
          folders.set(accumulated, child);
          node.children.push(child);
        }
        node = child;
      }
      node.children.push({
        name: item.name,
        path: item.path,
        type: "file",
        size: Math.max(1, item.size || 0),
        count: 1,
        children: [],
        item,
      });
    }
    const finalize = (node) => {
      let size = 0;
      let count = 0;
      for (const child of node.children) {
        if (child.type === "folder") finalize(child);
        size += child.size;
        count += child.count;
      }
      node.size = size;
      node.count = count;
      return node;
    };
    return finalize(root);
  }

  function updateStatus(text, meta) {
    if (text) els.statusText.textContent = text;
    if (meta !== undefined) els.scanMeta.textContent = meta;
    if (!text) {
      if (state.scanning) {
        els.statusText.textContent = `正在扫描 · 已发现 ${state.items.length} 项`;
      } else if (state.root) {
        if (state.viewMode === "folders") {
          els.statusText.textContent = state.folderChildren.length || state.currentFiles.length
            ? `${state.folderPath || "根目录"} · ${state.folderChildren.length} 个文件夹 · ${state.currentFiles.length} 个文件`
            : "当前目录没有匹配的文件或子文件夹";
        } else if (state.viewMode === "space") {
          els.statusText.textContent = state.spaceTree?.size
            ? `空间占比 · ${humanSize(state.spaceTree.size)} · ${state.spaceTree.count} 项媒体`
            : "当前目录没有可统计的媒体";
        } else {
          const shown = Math.min(state.visible, state.results.length);
          els.statusText.textContent = state.results.length
            ? `显示 ${shown} / ${state.results.length} 项`
            : "没有匹配的媒体";
        }
      }
    }
    if (!state.scanning && state.root) {
      const counts = computeCounts();
      const scopeNote = state.viewMode !== "media" && state.folderPath ? "当前目录 · " : "";
      els.scanMeta.textContent = `${scopeNote}${counts.all} 项媒体 · ${counts.images} 图片 · ${counts.audios} 音频 · ${counts.gifs} GIF · ${counts.videos} 视频`;
    }
  }

  function updateEmptyState() {
    const hasRoot = Boolean(state.root);
    if (!hasRoot) {
      els.welcomeState.hidden = false;
      els.gallery.hidden = true;
      els.folderBrowserView.hidden = true;
      els.spaceView.hidden = true;
      els.noResults.hidden = true;
      els.skeletonGrid.hidden = true;
      els.loadSentinel.hidden = true;
      return;
    }
    els.welcomeState.hidden = true;
    if (state.scanning && !state.items.length) {
      els.skeletonGrid.hidden = false;
      els.gallery.hidden = true;
      els.folderBrowserView.hidden = true;
      els.spaceView.hidden = true;
      els.noResults.hidden = true;
      els.loadSentinel.hidden = true;
      return;
    }
    els.skeletonGrid.hidden = true;

    let hasContent = false;
    if (state.viewMode === "media") hasContent = state.results.length > 0;
    else if (state.viewMode === "folders") hasContent = state.folderChildren.length > 0 || state.currentFiles.length > 0;
    else hasContent = Boolean(state.spaceTree && state.spaceTree.size > 0);

    if (!hasContent) {
      els.gallery.hidden = true;
      els.folderBrowserView.hidden = true;
      els.spaceView.hidden = true;
      els.noResults.hidden = false;
      els.loadSentinel.hidden = true;
      let title = "这个文件夹里没有找到媒体";
      let desc = "检查扩展名，或选择另一个包含图片 / 视频的文件夹。";
      if (state.viewMode === "folders") {
        title = "当前目录是空的";
        desc = "没有子文件夹，也没有当前层级的图片或视频。";
      } else if (state.viewMode === "space") {
        title = "没有可统计的媒体";
        desc = "当前目录下没有符合筛选条件的文件。";
      }
      if (state.search.trim()) {
        title = `没有找到「${state.search.trim()}」`;
        desc = "试试更短的关键词，或清除筛选查看全部媒体。";
      } else if (state.filter === "favorite") {
        title = "还没有收藏媒体";
        desc = "把鼠标移到缩略图上，点右上角的星标即可收藏。";
      } else if (state.filter === "gif") {
        title = "没有找到 GIF 动图";
        desc = "当前目录里没有 GIF 或 APNG。";
      } else if (state.filter === "video") {
        title = "没有找到视频";
        desc = "试试切换到图片，或确认已开启“含子文件夹”。";
      } else if (state.filter === "image") {
        title = "没有找到图片";
        desc = "GIF 不属于图片分类，可切换到“动图 GIF”查看。";
      }
      els.noResultsTitle.textContent = title;
      els.noResultsDesc.textContent = desc;
      els.clearFiltersBtn.hidden = !(
        state.search.trim() || state.filter !== "all" || state.yearFilter ||
        (state.sizeFilter && state.sizeFilter !== "all") ||
        (state.typeFilter && state.typeFilter !== "all")
      );
    } else {
      els.noResults.hidden = true;
      els.gallery.hidden = state.viewMode !== "media";
      els.folderBrowserView.hidden = state.viewMode !== "folders";
      els.spaceView.hidden = state.viewMode !== "space";
      if (state.viewMode !== "media") els.loadSentinel.hidden = true;
    }
  }

  // ---------------------------------------------------------------- gallery rendering
  function thumbUrl(item, width = 600, height = 450, useAnimated = false) {
    if (useAnimated && item.type === "image" && item.animated) {
      return `/api/animthumb?path=${encodeURIComponent(item.path)}&w=${width}&h=${height}&v=${item.mtimeNs || item.modified}`;
    }
    return `/api/thumb?path=${encodeURIComponent(item.path)}&w=${width}&h=${height}&v=${item.mtimeNs || item.modified}`;
  }

  function mediaUrl(item) {
    return `/api/media?path=${encodeURIComponent(item.path)}&v=${item.mtimeNs || item.modified}`;
  }

  function previewUrl(item) {
    return `/api/preview?path=${encodeURIComponent(item.path)}&max=4096&v=${item.mtimeNs || item.modified}`;
  }

  function viewerImageUrl(item) {
    if (item.type === "image" && !BROWSER_IMAGE_EXTS.has(String(item.ext).toLowerCase())) {
      return previewUrl(item);
    }
    return mediaUrl(item);
  }

  function renderGallery(force = false) {
    const slice = state.results.slice(0, state.visible);
    if (!slice.length) {
      state.lastRenderSignature = "";
      els.gallery.hidden = true;
      els.gallery.replaceChildren();
      return;
    }
    els.gallery.hidden = false;
    const signature = state.visible + "|" + slice.map((item) => item.path).join("\u0001");
    if (!force && signature === state.lastRenderSignature && els.gallery.children.length === slice.length) {
      hydrateVisibleThumbnails();
      els.loadSentinel.hidden = state.visible >= state.results.length;
      return;
    }
    const existing = new Map();
    for (const child of [...els.gallery.children]) {
      if (child.dataset.path) existing.set(child.dataset.path, child);
    }
    const fragment = document.createDocumentFragment();
    slice.forEach((item, index) => {
      let card = existing.get(item.path);
      if (card) {
        existing.delete(item.path);
        card.style.animation = "none";
      } else {
        card = createCard(item, index);
      }
      card.classList.toggle("is-favorite", state.favorites.has(item.path));
      const fav = card.querySelector(".card-fav");
      if (fav) {
        fav.classList.toggle("is-fav", state.favorites.has(item.path));
        fav.setAttribute("aria-pressed", state.favorites.has(item.path) ? "true" : "false");
      }
      card.style.setProperty("--i", String(Math.min(index, 12)));
    if (state.selection.has(item.path)) card.classList.add("is-selected");
      fragment.appendChild(card);
    });
    els.gallery.replaceChildren(fragment);
    state.lastRenderSignature = signature;
    hydrateVisibleThumbnails();
    els.loadSentinel.hidden = state.visible >= state.results.length;
    scheduleLoadMoreCheck();
  }

  let thumbnailObserver = null;
  const thumbQueue = [];
  let thumbLoading = 0;
  function thumbConcurrencyLimit() {
    return clamp(Number(state.thumbConcurrency) || 12, 1, 32);
  }

  function thumbnailPriority(image) {
    const content = els.content;
    if (!content || !image?.isConnected) return Number.POSITIVE_INFINITY;
    const rootRect = content.getBoundingClientRect();
    const rect = image.getBoundingClientRect();
    // Visible / nearest-to-top wins. Horizontal distance is a small tie-break
    // so the first visible row loads left-to-right.
    return Math.max(0, rect.top - rootRect.top) + Math.abs(rect.left - rootRect.left) * 0.02;
  }

  function pumpThumbQueue() {
    while (thumbLoading < thumbConcurrencyLimit() && thumbQueue.length) {
      let bestIndex = -1;
      let bestPriority = Number.POSITIVE_INFINITY;
      for (let i = 0; i < thumbQueue.length; i += 1) {
        const candidate = thumbQueue[i];
        if (!candidate?.isConnected || candidate.getAttribute("src") || !candidate.dataset.thumb) {
          thumbQueue.splice(i, 1);
          i -= 1;
          continue;
        }
        const priority = thumbnailPriority(candidate);
        if (priority < bestPriority) {
          bestPriority = priority;
          bestIndex = i;
        }
      }
      if (bestIndex < 0) break;
      const image = thumbQueue.splice(bestIndex, 1)[0];
      thumbLoading += 1;
      let released = false;
      let timeout = 0;
      const release = () => {
        if (released) return;
        released = true;
        clearTimeout(timeout);
        thumbLoading = Math.max(0, thumbLoading - 1);
        pumpThumbQueue();
      };
      image.addEventListener("load", release, { once: true });
      image.addEventListener("error", release, { once: true });
      // A hung thumbnail request must never permanently occupy one of the
      // six slots; otherwise later pages appear blank.
      timeout = setTimeout(release, 10000);
      image.decoding = "async";
      image.src = image.dataset.thumb;
    }
  }

  function enqueueThumbnail(image) {
    if (!image || image.getAttribute("src") || image.dataset.thumbQueued === "1") return;
    image.dataset.thumbQueued = "1";
    thumbQueue.push(image);
    pumpThumbQueue();
  }

  function getThumbnailObserver() {
    if (thumbnailObserver) return thumbnailObserver;
    thumbnailObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const image = entry.target;
        enqueueThumbnail(image);
        thumbnailObserver.unobserve(image);
      }
    }, { root: els.content, rootMargin: "320px 0px" });
    return thumbnailObserver;
  }

  function hydrateVisibleThumbnails() {
    const observer = getThumbnailObserver();
    const rootRect = els.content?.getBoundingClientRect();
    for (const root of [els.gallery, els.folderGrid, els.currentFilesGrid]) {
      if (!root) continue;
      for (const image of root.querySelectorAll("img[data-thumb]")) {
        if (image.getAttribute("src")) continue;
        if (image.dataset.thumbObserved !== "1") {
          image.dataset.thumbObserved = "1";
          observer.observe(image);
        }
        // IntersectionObserver is throttled while the native window is
        // occluded; a geometry fallback guarantees the first screen loads.
        if (rootRect) {
          const rect = image.getBoundingClientRect();
          if (rect.bottom >= rootRect.top - 320 && rect.top <= rootRect.bottom + 320) {
            enqueueThumbnail(image);
          }
        }
      }
    }
    if (rootRect) {
      window.requestAnimationFrame(() => {
        for (const root of [els.gallery, els.folderGrid, els.currentFilesGrid]) {
          if (!root) continue;
          for (const image of root.querySelectorAll("img[data-thumb]")) {
            if (image.getAttribute("src")) continue;
            const rect = image.getBoundingClientRect();
            if (rect.bottom >= rootRect.top - 320 && rect.top <= rootRect.bottom + 320) {
              enqueueThumbnail(image);
            }
          }
        }
      });
    }
  }

  function renderCurrentView() {
    if (state.viewMode === "folders") {
      els.gallery.hidden = true;
      els.spaceView.hidden = true;
      els.folderBrowserView.hidden = false;
      renderFolderBrowser();
    } else if (state.viewMode === "space") {
      els.gallery.hidden = true;
      els.folderBrowserView.hidden = true;
      els.spaceView.hidden = false;
      renderSpaceView();
    } else {
      els.folderBrowserView.hidden = true;
      els.spaceView.hidden = true;
      els.gallery.hidden = false;
      renderGallery();
    }
    hydrateVisibleThumbnails();
    if (state.viewMode !== "media") els.loadSentinel.hidden = true;
  }

  function renderFolderBrowser() {
    const children = state.folderChildren.slice(0, 300);
    const files = state.currentFiles.slice(0, 300);
    els.folderBrowserView.hidden = false;
    els.gallery.hidden = true;
    els.spaceView.hidden = true;
    els.subfolderSection.hidden = !children.length;
    els.currentFilesSection.hidden = !files.length;
    els.subfolderCount.textContent = state.folderChildren.length
      ? `${state.folderChildren.length} 个${state.folderChildren.length > 300 ? " · 显示前 300" : ""}`
      : "";
    els.currentFilesCount.textContent = state.currentFiles.length
      ? `${state.currentFiles.length} 个${state.currentFiles.length > 300 ? " · 显示前 300" : ""}`
      : "";

    const folderSignature = "children|" + children.map((g) => `${g.folder}:${g.count}`).join("\u0001");
    if (folderSignature !== state.lastFolderSignature || els.folderGrid.children.length !== children.length) {
      const existing = new Map();
      for (const child of [...els.folderGrid.children]) {
        if (child.dataset.folder !== undefined) existing.set(child.dataset.folder, child);
      }
      const fragment = document.createDocumentFragment();
      children.forEach((group, index) => {
        let card = existing.get(group.folder);
        if (card) {
          existing.delete(group.folder);
          card.style.animation = "none";
        } else {
          card = createFolderCard(group, index);
        }
        card.style.setProperty("--i", String(Math.min(index, 12)));
        fragment.appendChild(card);
      });
      els.folderGrid.replaceChildren(fragment);
      state.lastFolderSignature = folderSignature;
    }

    const filesSignature = "files|" + files.map((item) => item.path).join("\u0001");
    if (filesSignature !== state.lastRenderSignature || els.currentFilesGrid.children.length !== files.length) {
      const existing = new Map();
      for (const child of [...els.currentFilesGrid.children]) {
        if (child.dataset.path) existing.set(child.dataset.path, child);
      }
      const fragment = document.createDocumentFragment();
      files.forEach((item, index) => {
        let card = existing.get(item.path);
        if (card) {
          existing.delete(item.path);
          card.style.animation = "none";
        } else {
          card = createCard(item, index);
        }
        card.classList.toggle("is-favorite", state.favorites.has(item.path));
        const fav = card.querySelector(".card-fav");
        if (fav) {
          fav.classList.toggle("is-fav", state.favorites.has(item.path));
          fav.setAttribute("aria-pressed", state.favorites.has(item.path) ? "true" : "false");
        }
        card.style.setProperty("--i", String(Math.min(index, 12)));
        fragment.appendChild(card);
      });
      els.currentFilesGrid.replaceChildren(fragment);
      state.lastRenderSignature = filesSignature;
    }
    hydrateVisibleThumbnails();
  }

  function createFolderCard(group, index) {
    const card = document.createElement("article");
    card.className = "folder-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.dataset.folder = group.folder;
    card.title = group.folder;
    card.setAttribute("aria-label", `文件夹 ${group.label}，${group.count} 项媒体`);
    card.style.setProperty("--i", String(Math.min(index, 12)));
    const cover = group.cover;
    const countText = [
      group.images ? `${group.images} 图` : "",
      group.gifs ? `${group.gifs} GIF` : "",
      group.videos ? `${group.videos} 视频` : "",
      group.audios ? `${group.audios} 音频` : "",
    ].filter(Boolean).join(" · ");
    card.innerHTML = `
      <div class="folder-mosaic single">
        ${cover
          ? `<img class="folder-thumb" alt="" loading="lazy" decoding="async" data-thumb="${esc(thumbUrl(cover, 300, 300))}">`
          : `<div class="folder-empty"><svg><use href="#i-folder"/></svg></div>`}
      </div>
      <div class="folder-info">
        <span class="folder-info-icon"><svg><use href="#i-folder"/></svg></span>
        <div class="folder-info-copy">
          <div class="folder-name">${esc(group.label)}</div>
          <div class="folder-meta">${esc(countText)} · ${esc(humanSize(group.size))}</div>
        </div>
        <svg class="folder-chevron"><use href="#i-chevron-right"/></svg>
      </div>`;
    for (const image of card.querySelectorAll(".folder-thumb")) {
      image.addEventListener("load", () => image.classList.add("loaded"));
      image.addEventListener("error", () => image.classList.add("loaded"));
    }
    const open = () => navigateFolder(group.folder);
    card.addEventListener("click", open);
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open();
      }
    });
    return card;
  }

  function navigateFolder(folder) {
    state.folderPath = folder || "";
    state.lastFolderSignature = "";
    state.lastRenderSignature = "";
    state.visible = 0;
    if (state.viewMode === "space") resetSpaceZoom();
    hideTreemapTooltip();
    updateViewModeUI();
    applyFilters(true, true);
    els.content.scrollTop = 0;
  }

  function parentFolderPath(path) {
    const parts = String(path || "").split(/[\\/]/).filter(Boolean);
    parts.pop();
    return parts.join("\\");
  }

  function goUpFolder() {
    if (!state.folderPath) return;
    navigateFolder(parentFolderPath(state.folderPath));
  }

  // ---------------------------------------------------------------- treemap
  function mergeSpaceChildren(children) {
    const sorted = children.filter((child) => child.size > 0).sort((a, b) => b.size - a.size);
    if (sorted.length < 2) return sorted;
    const total = sorted.reduce((sum, child) => sum + child.size, 0);
    // Only merge blocks whose area would be smaller than 1/200 of the parent.
    const cutoff = total / 200;
    const keep = [];
    const small = [];
    for (const child of sorted) {
      if (child.size < cutoff) small.push(child);
      else keep.push(child);
    }
    if (!small.length) return keep;
    const other = {
      name: `其他 ${small.length} 项`,
      path: "",
      type: "other",
      size: small.reduce((sum, child) => sum + child.size, 0),
      count: small.reduce((sum, child) => sum + child.count, 0),
      children: [],
      item: null,
    };
    return keep.concat([other]).sort((a, b) => b.size - a.size);
  }

  function layoutSpace(items, x = 0, y = 0, width = 1, height = 1) {
    if (!items.length) return [];
    if (items.length === 1) return [{ node: items[0], x, y, w: width, h: height }];
    const total = items.reduce((sum, item) => sum + item.size, 0);
    if (total <= 0) return [];
    let best = 1;
    let bestDiff = Infinity;
    let accumulated = 0;
    for (let i = 1; i < items.length; i++) {
      accumulated += items[i - 1].size;
      const diff = Math.abs(accumulated - total / 2);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = i;
      }
    }
    const left = items.slice(0, best);
    const right = items.slice(best);
    const leftTotal = left.reduce((sum, item) => sum + item.size, 0);
    const ratio = clamp(leftTotal / total, 0.02, 0.98);
    if (width >= height) {
      return [
        ...layoutSpace(left, x, y, width * ratio, height),
        ...layoutSpace(right, x + width * ratio, y, width * (1 - ratio), height),
      ];
    }
    return [
      ...layoutSpace(left, x, y, width, height * ratio),
      ...layoutSpace(right, x, y + height * ratio, width, height * (1 - ratio)),
    ];
  }

  function treemapColor(node, depth) {
    let hash = 0;
    const key = node.path || node.name || "";
    for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) % 360;
    const hue = (hash + (node.type === "folder" ? 18 : 0)) % 360;
    const light = node.type === "file" ? 31 + (depth * 3) : 24 + (depth * 4);
    const alpha = node.type === "other" ? 0.28 : 0.58;
    return `hsl(${hue} 32% ${light}% / ${alpha})`;
  }

  function renderTreemapNode(node, rect, depth, parentWidth, parentHeight) {
    const el = document.createElement("div");
    el.className = `tm-node ${node.type}`;
    el.style.left = `${rect.x * 100}%`;
    el.style.top = `${rect.y * 100}%`;
    el.style.width = `${rect.w * 100}%`;
    el.style.height = `${rect.h * 100}%`;
    el.style.background = treemapColor(node, depth);
    el.dataset.type = node.type;
    el.dataset.name = node.name;
    el.dataset.path = node.path || "";
    el.dataset.size = String(node.size || 0);
    el.dataset.count = String(node.count || 0);
    const pxWidth = rect.w * parentWidth;
    const pxHeight = rect.h * parentHeight;
    const showLabel = pxWidth > 48 && pxHeight > 22;
    if (showLabel) {
      const label = document.createElement("div");
      label.className = "tm-label";
      label.innerHTML = `<strong>${esc(node.name)}</strong><span>${esc(humanSize(node.size))}${node.type === "folder" ? ` · ${node.count} 项` : ""}</span>`;
      el.appendChild(label);
    }
    const canNest = node.type === "folder" && node.children.length && depth < 4 && pxWidth > 120 && pxHeight > 90;
    if (canNest) {
      const inner = document.createElement("div");
      inner.className = "tm-children";
      el.appendChild(inner);
      const children = mergeSpaceChildren(node.children);
      const rects = layoutSpace(children, 0, 0, 1, 1);
      for (const childRect of rects) {
        inner.appendChild(renderTreemapNode(childRect.node, childRect, depth + 1, pxWidth, Math.max(1, pxHeight - 20)));
      }
    }
    return el;
  }

  function renderSpaceView() {
    const tree = state.spaceTree;
    hideTreemapTooltip();
    els.folderBrowserView.hidden = true;
    els.gallery.hidden = true;
    els.spaceView.hidden = false;
    els.spaceSurface.replaceChildren();
    els.spaceSurface.classList.add("flat");
    els.spaceSurface.style.setProperty("--tm-scale", String(state.spaceZoom));
    if (!tree || !tree.children.length || !tree.size) {
      els.spaceSummary.textContent = "";
      return;
    }
    const canvasRect = els.spaceCanvas.getBoundingClientRect();
    const width = Math.max(320, canvasRect.width || 900);
    const height = Math.max(280, canvasRect.height || 520);
    const zoom = state.spaceZoom;
    const virtualWidth = width * zoom;
    const virtualHeight = height * zoom;
    els.spaceSurface.style.width = `${virtualWidth}px`;
    els.spaceSurface.style.height = `${virtualHeight}px`;
    const children = mergeSpaceChildren(tree.children);
    const rects = layoutSpace(children);
    const fragment = document.createDocumentFragment();
    const budget = { remaining: 650 };
    for (const rect of rects) {
      fragment.appendChild(renderFlatSpaceBlock(rect.node, rect, virtualWidth, virtualHeight, false, budget));
    }
    els.spaceSurface.replaceChildren(fragment);
    els.spaceSummary.textContent = `${humanSize(tree.size)} · ${tree.count} 项媒体`;
    applySpaceTransform();
  }

  function renderFlatSpaceBlock(node, rect, parentWidth, parentHeight, nested = false, budget = null) {
    const scale = state.spaceZoom;
    if (budget) budget.remaining -= 1;
    const el = document.createElement("div");
    el.className = `tm-node ${node.type}`;
    el.style.left = `${rect.x * 100}%`;
    el.style.top = `${rect.y * 100}%`;
    el.style.width = `${rect.w * 100}%`;
    el.style.height = `${rect.h * 100}%`;
    el.style.background = treemapColor(node, nested ? 1 : 0);
    el.dataset.type = node.type;
    el.dataset.name = node.name;
    el.dataset.path = node.path || "";
    el.dataset.size = String(node.size || 0);
    el.dataset.count = String(node.count || 0);
    const pxWidth = rect.w * parentWidth;
    const pxHeight = rect.h * parentHeight;

    // At the outer level, show the inner composition when a folder has only a
    // few children and enough physical space. Too many children stay as one
    // big block; clicking that block drills into the detailed folder view.
    const innerChildren = !nested && node.type === "folder"
      ? mergeSpaceChildren(node.children)
      : [];
    const canCompose = !nested
      && node.type === "folder"
      && innerChildren.length > 1
      && pxWidth > 210
      && pxHeight > 130
      && (!budget || budget.remaining > innerChildren.length + 8);
    if (canCompose) {
      el.classList.add("has-children");
      const inner = document.createElement("div");
      inner.className = "tm-children";
      el.appendChild(inner);
      const rects = layoutSpace(innerChildren);
      const innerHeight = Math.max(1, pxHeight - (24 * scale));
      for (const childRect of rects) {
        inner.appendChild(renderFlatSpaceBlock(childRect.node, childRect, pxWidth, innerHeight, true, budget));
      }
    }

    if (pxWidth > 36 && pxHeight > 18) {
      const label = document.createElement("div");
      label.className = "tm-label";
      const meta = node.type === "file"
        ? humanSize(node.size)
        : `${humanSize(node.size)}${node.type === "folder" ? ` · ${node.count} 项` : ""}`;
      label.innerHTML = `<strong>${esc(node.name)}</strong><span>${esc(meta)}</span>`;
      el.appendChild(label);
    }
    return el;
  }

  function clampSpacePan() {
    const rect = els.spaceCanvas.getBoundingClientRect();
    const maxX = Math.max(0, (state.spaceZoom - 1) * rect.width);
    const maxY = Math.max(0, (state.spaceZoom - 1) * rect.height);
    state.spacePanX = clamp(state.spacePanX, -maxX, 0);
    state.spacePanY = clamp(state.spacePanY, -maxY, 0);
    if (state.spaceZoom <= 1.001) {
      state.spacePanX = 0;
      state.spacePanY = 0;
    }
  }

  function applySpaceTransform() {
    clampSpacePan();
    if (els.spaceSurface) {
      els.spaceSurface.style.transform = `translate3d(${state.spacePanX}px, ${state.spacePanY}px, 0)`;
      els.spaceSurface.style.setProperty("--tm-scale", String(state.spaceZoom));
    }
    if (els.spaceCanvas) els.spaceCanvas.classList.toggle("zoomed", state.spaceZoom > 1.001);
    if (els.spaceZoomLevel) els.spaceZoomLevel.textContent = `${Math.round(state.spaceZoom * 100)}%`;
  }

  let spaceRedrawFrame = 0;
  function scheduleSpaceRedraw() {
    if (spaceRedrawFrame) return;
    spaceRedrawFrame = requestAnimationFrame(() => {
      spaceRedrawFrame = 0;
      if (state.viewMode === "space") renderSpaceView();
    });
  }

  function setSpaceZoom(next, anchorX = null, anchorY = null) {
    const rect = els.spaceCanvas.getBoundingClientRect();
    const oldZoom = state.spaceZoom || 1;
    const zoom = clamp(Number(next) || 1, 1, 6);
    const px = anchorX === null ? rect.width / 2 : anchorX - rect.left;
    const py = anchorY === null ? rect.height / 2 : anchorY - rect.top;
    const ratio = zoom / oldZoom;
    state.spacePanX = px - (px - state.spacePanX) * ratio;
    state.spacePanY = py - (py - state.spacePanY) * ratio;
    state.spaceZoom = zoom;
    applySpaceTransform();
    scheduleSpaceRedraw();
  }

  function resetSpaceZoom() {
    state.spaceZoom = 1;
    state.spacePanX = 0;
    state.spacePanY = 0;
    if (state.viewMode === "space") {
      renderSpaceView();
    } else {
      applySpaceTransform();
    }
  }

  function hideTreemapTooltip() {
    els.treemapTooltip.hidden = true;
  }

  function showTreemapTooltip(event) {
    const block = event.target.closest(".tm-node");
    if (!block) {
      hideTreemapTooltip();
      return;
    }
    const type = block.dataset.type;
    const name = block.dataset.name || "";
    const size = Number(block.dataset.size || 0);
    const count = Number(block.dataset.count || 0);
    const path = block.dataset.path || "";
    const typeLabel = type === "folder" ? "文件夹" : type === "file" ? "文件" : type === "other" ? "合并项" : "根目录";
    els.treemapTooltip.innerHTML = `
      <div class="tm-tip-name">${esc(name)}</div>
      <div class="tm-tip-meta">${typeLabel} · ${esc(humanSize(size))}${type !== "file" ? ` · ${count} 项` : ""}</div>
      ${path ? `<div class="tm-tip-path">${esc(path)}</div>` : ""}`;
    els.treemapTooltip.hidden = false;
    const rect = els.treemapTooltip.getBoundingClientRect();
    const x = Math.min(window.innerWidth - rect.width - 12, event.clientX + 14);
    const y = Math.min(window.innerHeight - rect.height - 12, event.clientY + 14);
    els.treemapTooltip.style.left = `${Math.max(8, x)}px`;
    els.treemapTooltip.style.top = `${Math.max(8, y)}px`;
  }

  function handleTreemapClick(event) {
    const block = event.target.closest(".tm-node");
    if (!block) return;
    const type = block.dataset.type;
    if (type === "folder") {
      navigateFolder(block.dataset.path);
    } else if (type === "file") {
      const item = state.byPath.get(block.dataset.path);
      if (item) openViewer(item.path);
    }
  }

  function bindSpaceZoom() {
    let pan = null;
    let suppressClick = false;
    els.spaceZoomIn?.addEventListener("click", () => setSpaceZoom(state.spaceZoom * 1.25));
    els.spaceZoomOut?.addEventListener("click", () => setSpaceZoom(state.spaceZoom / 1.25));
    els.spaceZoomReset?.addEventListener("click", () => {
      resetSpaceZoom();
      hideTreemapTooltip();
    });
    els.spaceCanvas.addEventListener("wheel", (event) => {
      if (state.viewMode !== "space") return;
      event.preventDefault();
      hideTreemapTooltip();
      const factor = event.deltaY < 0 ? 1.18 : 0.85;
      setSpaceZoom(state.spaceZoom * factor, event.clientX, event.clientY);
    }, { passive: false });
    els.spaceCanvas.addEventListener("pointerdown", (event) => {
      if (state.viewMode !== "space" || state.spaceZoom <= 1.001 || event.button !== 0) return;
      pan = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        panX: state.spacePanX,
        panY: state.spacePanY,
        moved: false,
      };
    });
    els.spaceCanvas.addEventListener("pointermove", (event) => {
      if (!pan || event.pointerId !== pan.id) return;
      const dx = event.clientX - pan.x;
      const dy = event.clientY - pan.y;
      if (!pan.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
      pan.moved = true;
      suppressClick = true;
      els.spaceCanvas.classList.add("panning");
      state.spacePanX = pan.panX + dx;
      state.spacePanY = pan.panY + dy;
      applySpaceTransform();
    });
    const endPan = (event) => {
      if (!pan || (event && event.pointerId !== pan.id)) return;
      const moved = pan.moved;
      pan = null;
      els.spaceCanvas.classList.remove("panning");
      if (moved) {
        // The click that follows a pan must not drill into a folder.
        setTimeout(() => { suppressClick = false; }, 260);
      }
    };
    els.spaceCanvas.addEventListener("pointerup", endPan);
    els.spaceCanvas.addEventListener("pointercancel", endPan);
    els.spaceCanvas.addEventListener("click", (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }

  function createCard(item, index) {
    const card = document.createElement("article");
    card.className = `card is-${item.type}`;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.dataset.path = item.path;
    card.title = item.path;
    card.setAttribute("aria-label", `${item.name}，${item.type === "image" ? (item.animated ? "GIF 动图" : "图片") : item.type === "audio" ? "音频" : "视频"}`);
    card.style.setProperty("--i", String(Math.min(index, 12)));

    const gifBadge = item.animated
      ? `<span class="badge gif"><svg><use href="#i-gif"/></svg>GIF</span>`
      : `<span class="badge">${esc(extLabel(item.ext))}</span>`;
    const playButton = item.type === "video" || item.type === "audio"
      ? `<span class="card-play"><svg><use href="#i-play"/></svg></span>` : "";
    const folder = parentLabel(item.folder);
    const isFav = state.favorites.has(item.path);
    const deleteButton = canDeleteMedia()
      ? `<button class="card-delete" title="删除到回收站" aria-label="删除到回收站"><svg><use href="#i-trash"/></svg></button>`
      : "";
    const preview = item.type === "audio"
      ? `<div class="audio-thumb"><svg><use href="#i-audio"/></svg><span>${esc(extLabel(item.ext))}</span></div>`
      : `<img class="thumb-img" alt="" loading="lazy" decoding="async">`;
    card.innerHTML = `
      <div class="thumb-frame">
        <div class="thumb-shimmer"></div>
        <span class="card-select-mark">✓</span>
        ${preview}
        <div class="card-badges">${gifBadge}</div>
        <button class="card-fav${isFav ? " is-fav" : ""}" title="收藏 / 取消收藏" aria-label="收藏" aria-pressed="${isFav}">
          <svg><use href="#i-star"/></svg>
        </button>
        ${deleteButton}
        ${playButton}
      </div>
      <div class="card-info">
        <div class="card-name">${esc(item.name)}</div>
        <div class="card-meta">
          <span>${esc(humanSize(item.size))}</span>
          <span class="dot"></span>
          <span class="card-folder">${esc(folder)}</span>
        </div>
      </div>`;

    const image = card.querySelector(".thumb-img");
    if (!image) {
      card.querySelector(".thumb-shimmer")?.remove();
    } else {
      image.dataset.thumb = thumbUrl(item, 600, 450, true);
      image.addEventListener("load", () => {
        card.querySelector(".thumb-shimmer")?.remove();
        image.classList.add("loaded");
      });
      image.addEventListener("error", () => {
        card.querySelector(".thumb-shimmer")?.remove();
        if (card.querySelector(".thumb-error")) return;
        const error = document.createElement("div");
        error.className = "thumb-error";
        error.innerHTML = `<svg><use href="#${item.type === "video" ? "i-video" : "i-image"}"/></svg><span>无法生成预览</span>`;
        card.querySelector(".thumb-frame")?.appendChild(error);
        image.remove();
      });
    }

    card.addEventListener("click", (event) => {
      if (Date.now() < state.suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (state.selectMode) {
        event.preventDefault();
        event.stopPropagation();
        toggleSelection(item.path);
        return;
      }
      if (event.target.closest(".card-fav")) {
        event.stopPropagation();
        toggleFavorite(item.path);
        return;
      }
      if (event.target.closest(".card-delete")) {
        event.stopPropagation();
        deleteMediaItem(item);
        return;
      }
      openViewer(item.path);
    });
    card.addEventListener("keydown", (event) => {
      if (event.target.closest(".card-fav, .card-delete")) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (state.selectMode) toggleSelection(item.path);
        else openViewer(item.path);
      }
    });
    return card;
  }

  function toggleFavorite(path) {
    if (!path) return;
    if (state.favorites.has(path)) {
      state.favorites.delete(path);
      toast("已取消收藏", "info", 1800);
    } else {
      state.favorites.add(path);
      toast("已加入收藏", "", 1800);
    }
    writeStorage(STORAGE.favorites, JSON.stringify([...state.favorites]));
    for (const card of els.gallery.children) {
      if (card.dataset.path !== path) continue;
      card.classList.toggle("is-favorite", state.favorites.has(path));
      const button = card.querySelector(".card-fav");
      button?.classList.toggle("is-fav", state.favorites.has(path));
      button?.setAttribute("aria-pressed", state.favorites.has(path) ? "true" : "false");
    }
    if (state.viewer.item?.path === path) updateViewerFavorite();
    updateCounts();
    if (state.filter === "favorite" && !state.favorites.has(path) && !state.viewer.open) {
      applyFilters(false, false);
    }
  }

  function loadMore() {
    if (state.viewMode !== "media") {
      els.loadSentinel.hidden = true;
      return;
    }
    if (state.visible >= state.results.length) return;
    state.visible = Math.min(state.visible + PAGE_MORE, state.results.length);
    renderGallery();
    hydrateVisibleThumbnails();
    updateStatus();
  }

  function maybeLoadMore() {
    if (state.viewMode !== "media" || !state.results.length) return;
    if (state.visible >= state.results.length) return;
    const content = els.content;
    const sentinel = els.loadSentinel;
    if (!content || !sentinel || sentinel.hidden) return;
    const rootRect = content.getBoundingClientRect();
    const rect = sentinel.getBoundingClientRect();
    if (rect.top <= rootRect.bottom + 500) {
      loadMore();
    }
  }

  function scheduleLoadMoreCheck() {
    requestAnimationFrame(() => {
      maybeLoadMore();
      requestAnimationFrame(maybeLoadMore);
    });
  }

  // ---------------------------------------------------------------- dialogs
  function openPathDialog() {
    els.pathInput.value = state.root || "";
    els.folderBrowser.hidden = true;
    renderDialogRecents();
    renderShortcuts();
    openDialog(els.pathDialog);
    setTimeout(() => els.pathInput.select(), 60);
  }

  async function browseTo(path = "") {
    const requestId = state.browse.requestId + 1;
    state.browse.requestId = requestId;
    state.browse.loading = true;
    els.folderBrowser.hidden = false;
    els.browseList.replaceChildren();
    const loading = document.createElement("div");
    loading.className = "fb-loading";
    loading.innerHTML = `<span class="spinner small"></span><span>正在读取目录…</span>`;
    els.browseList.appendChild(loading);
    els.browseUse.hidden = true;
    els.browsePath.textContent = path || "此电脑";
    try {
      const payload = await api(`/api/browse?path=${encodeURIComponent(path || "")}`);
      if (requestId !== state.browse.requestId) return;
      state.browse.path = payload.path || null;
      state.browse.parent = payload.parent || null;
      els.browseUp.disabled = !payload.parent;
      els.browseUse.hidden = !payload.path;
      els.browsePath.textContent = payload.path || "此电脑";
      els.browsePath.title = payload.path || "磁盘与快捷位置";
      if (payload.path) {
        els.pathInput.value = payload.path;
        els.browseHint.textContent = payload.entries?.length
          ? `${payload.entries.length} 个子文件夹 · 点击进入，或直接使用当前文件夹`
          : "没有子文件夹 · 可直接使用当前文件夹";
      } else {
        els.browseHint.textContent = "从磁盘或快捷位置开始浏览";
      }
      renderBrowseEntries(payload.entries || [], payload.error);
    } catch (error) {
      if (requestId !== state.browse.requestId) return;
      els.browseList.replaceChildren();
      const empty = document.createElement("div");
      empty.className = "fb-empty";
      empty.textContent = error.message || "无法读取该目录";
      els.browseList.appendChild(empty);
      els.browseUse.hidden = true;
    } finally {
      if (requestId === state.browse.requestId) state.browse.loading = false;
    }
  }

  function renderBrowseEntries(entries, error = "") {
    els.browseList.replaceChildren();
    if (error) {
      const notice = document.createElement("div");
      notice.className = "fb-empty";
      notice.textContent = `目录可以打开，但部分内容无法读取：${error}`;
      els.browseList.appendChild(notice);
    }
    if (!entries.length && !error) {
      const empty = document.createElement("div");
      empty.className = "fb-empty";
      empty.textContent = state.browse.path ? "这个文件夹没有子文件夹" : "没有可访问的磁盘";
      els.browseList.appendChild(empty);
      return;
    }
    for (const entry of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "fb-entry" + (entry.kind === "quick" ? " quick" : "");
      button.title = entry.path;
      const icon = entry.kind === "quick" ? "i-folder-open" : "i-folder";
      button.innerHTML = `<svg><use href="#${icon}"/></svg><span class="fb-name">${esc(entry.name)}</span><svg class="fb-chevron"><use href="#i-chevron-right"/></svg>`;
      button.addEventListener("click", () => browseTo(entry.path));
      els.browseList.appendChild(button);
    }
  }

  function openDialog(layer) {
    layer.hidden = false;
    document.body.classList.add("dialog-open");
  }

  function closeDialog(layer) {
    if (!layer) return;
    layer.hidden = true;
    const layers = [
      els.pathDialog, els.helpDialog, els.settingsDialog, els.controlDialog,
      els.adminNoticeDialog,
    ].filter(Boolean);
    if (layers.every((item) => item.hidden)) document.body.classList.remove("dialog-open");
  }

  function openHelpDialog() {
    updateEngineUI();
    openDialog(els.helpDialog);
  }

  function updateEngineUI() {
    const ready = Boolean(state.initial?.ffmpeg);
    if (els.engineDetail) {
      els.engineDetail.textContent = ready ? "FFmpeg 已就绪 · 按需转换" : "未检测到 FFmpeg · 仅原生格式";
    }
    if (els.ffmpegStatus) {
      els.ffmpegStatus.textContent = ready ? "支持兼容转换" : "原生播放模式";
    }
  }

  function closeSidebar() {
    document.body.classList.remove("sidebar-open");
  }

  // ---------------------------------------------------------------- viewer open/close
  function openViewer(path) {
    const index = state.results.findIndex((item) => item.path === path);
    if (index < 0) return;
    const viewer = state.viewer;
    viewer.lastFocus = document.activeElement;
    viewer.open = true;
    viewer.uiHidden = false;
    els.viewer.hidden = false;
    els.viewer.classList.add("is-immersive");
    els.viewer.classList.remove("ui-hidden");
    document.body.classList.add("viewer-open");
    loadViewerAt(index);
  }

  function loadViewerAt(index) {
    const results = state.results;
    if (!results.length) return;
    const viewer = state.viewer;
    viewer.token += 1;
    const token = viewer.token;
    const normalized = ((index % results.length) + results.length) % results.length;
    const item = results[normalized];
    viewer.index = normalized;
    viewer.item = item;
    viewer.type = item.type;
    viewer.zoom = 1;
    viewer.tx = 0;
    viewer.ty = 0;
    viewer.rotate = 0;
    viewer.brightness = 1;
    viewer.contrast = 1;
    viewer.saturation = 1;
    viewer.sharpness = 0;
    viewer.interpolate = true;
    stopSeekHold(false);
    resetPictureControls();
    els.picturePanel.hidden = true;
    viewer.lastSwipeAt = 0;
    clearTimeout(viewer.imageClickTimer);
    applyViewerBrightness();
    clearTimeout(viewer.actionTimer);
    els.viewerActionHint.hidden = true;
    viewer.transcoding = false;
    viewer.transcodedMode = false;
    viewer.fallbackShown = false;
    clearTimeout(viewer.transcodeTimer);
    clearTimeout(viewer.zoomTimer);

    document.querySelectorAll(".viewer-image, .viewer-video").forEach((node) => {
      node.style.transform = "";
      node.style.transition = "";
    });
    els.viewerImage.hidden = true;
    els.viewerImage.removeAttribute("src");
    els.viewerImage.onload = null;
    els.viewerImage.onerror = null;
    els.viewerVideo.hidden = true;
    els.viewerVideo.onerror = null;
    els.viewerVideo.onloadedmetadata = null;
    els.viewerVideo.onloadeddata = null;
    resetVideoElement();
    resetAudioElement();
    els.viewerAudio.hidden = true;
    els.viewerAudio.onloadedmetadata = null;
    els.viewerAudio.onerror = null;
    els.viewerAudio.onended = null;

    els.transcodePanel.hidden = true;
    els.stageFallback.hidden = true;
    els.stageLoading.hidden = false;
    els.zoomHud.hidden = true;
    els.imageControls.hidden = true;
    els.videoControls.hidden = true;
    els.gifLive.hidden = true;
    els.viewerType.textContent = item.type === "video" ? "VIDEO" : item.type === "audio" ? "AUDIO" : item.animated ? "GIF" : "IMAGE";
    els.viewer.classList.toggle("has-video", item.type === "video");
    els.viewer.classList.toggle("has-audio", item.type === "audio");
    els.viewer.classList.toggle("is-immersive", true);
    els.viewerName.textContent = item.name;
    els.viewerSub.textContent = item.path;
    els.viewerSub.title = item.path;
    els.viewerPosition.textContent = `${normalized + 1} / ${results.length}`;
    els.viewerDimensions.textContent = "读取中…";
    els.viewerSize.textContent = humanSize(item.size);
    els.viewerDate.textContent = formatDate(item.modified);
    updateViewerFavorite();
    els.viewerPrev.disabled = results.length < 2;
    els.viewerNext.disabled = results.length < 2;
    els.viewerVideo.loop = state.loop;
    els.viewerHint.textContent = item.type === "video"
      ? "A/D 切换 · ←/→ 长按快退 6× / 快进 3× · W/S 音量 · [ ] 倍速 · ↑↓ 亮度"
      : item.type === "audio"
        ? "A/D 切换 · 空格播放/暂停 · 左右方向键快退/快进"
        : "A/D 切换 · ↑↓ 亮度 · 单击返回 · 滚轮缩放";
    updateSpeedUI();
    applyVideoPlaybackRate();
    setZoomLabel();
    showViewerChrome();

    if (item.type === "image") {
      loadViewerImage(item, token);
    } else if (item.type === "audio") {
      loadViewerAudio(item, token);
    } else {
      loadViewerVideo(item, token);
    }
    scheduleSlideshow();
  }

  function loadViewerAudio(item, token) {
    const audio = els.viewerAudio;
    els.audioPanel.hidden = false;
    els.viewerAudio.hidden = false;
    els.imageControls.hidden = true;
    els.videoControls.hidden = true;
    els.audioCover.hidden = true;
    els.audioCover.removeAttribute("src");
    els.audioCover.parentElement?.classList.remove("has-cover");
    els.audioTitle.textContent = item.name;
    els.audioArtist.textContent = "读取音频信息…";
    els.stageLoading.hidden = true;
    audio.onloadedmetadata = () => {
      if (token !== state.viewer.token) return;
      els.viewerDimensions.textContent = [formatDuration(audio.duration), "音频"].filter(Boolean).join(" · ");
    };
    audio.onerror = () => {
      if (token !== state.viewer.token) return;
      showViewerFallback("这个音频格式暂时无法播放", "文件本身可以正常读取；浏览器可能不支持该编码。");
    };
    audio.onended = () => {
      if (token !== state.viewer.token) return;
      if (state.viewer.slideshow) nextViewer(1, true);
    };
    audio.src = mediaUrl(item);
    audio.load();
    api(`/api/audioinfo?path=${encodeURIComponent(item.path)}`)
      .then((info) => {
        if (token !== state.viewer.token) return;
        els.audioTitle.textContent = info.title || item.name;
        els.audioArtist.textContent = [info.artist, info.album].filter(Boolean).join(" · ") || "未知艺术家";
        if (info.duration && !els.viewerDimensions.textContent.includes("时长")) {
          els.viewerDimensions.textContent = `时长 ${formatDuration(info.duration)} · 音频`;
        }
        if (info.cover) {
          els.audioCover.src = info.cover;
          els.audioCover.hidden = false;
          els.audioCover.parentElement?.classList.add("has-cover");
        }
      })
      .catch(() => {});
  }

  function resetAudioElement() {
    try {
      els.viewerAudio.pause();
      els.viewerAudio.removeAttribute("src");
      els.viewerAudio.load();
    } catch { /* ignore */ }
    els.audioPanel.hidden = true;
  }

  function resetVideoElement() {
    const video = els.viewerVideo;
    try {
      video.pause();
      video.removeAttribute("src");
      video.removeAttribute("poster");
      video.load();
    } catch { /* ignore */ }
  }

  function updateViewerFavorite() {
    const item = state.viewer.item;
    if (!item) return;
    const isFav = state.favorites.has(item.path);
    els.viewerFav.classList.toggle("is-fav", isFav);
    els.viewerFav.setAttribute("aria-pressed", isFav ? "true" : "false");
    els.viewerFav.title = isFav ? "取消收藏" : "收藏";
  }

  function loadViewerImage(item, token) {
    const image = els.viewerImage;
    els.imageControls.hidden = false;
    els.gifLive.hidden = !item.animated;
    image.hidden = false;
    image.alt = item.name;
    image.onload = () => {
      if (token !== state.viewer.token) return;
      els.stageLoading.hidden = true;
      els.viewerDimensions.textContent = `${image.naturalWidth} × ${image.naturalHeight}`;
      resetImageTransform();
    };
    image.onerror = () => {
      if (token !== state.viewer.token) return;
      showViewerFallback(
        "这个图片格式暂时无法预览",
        "文件本身可以正常读取。常见原因是对应的解码器没有安装，或文件已损坏。"
      );
    };
    image.src = viewerImageUrl(item);
    if (image.complete && image.naturalWidth > 0) {
      els.stageLoading.hidden = true;
      els.viewerDimensions.textContent = `${image.naturalWidth} × ${image.naturalHeight}`;
    }
  }

  function formatClock(seconds) {
    const value = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
    const h = Math.floor(value / 3600);
    const m = Math.floor((value % 3600) / 60);
    const s = value % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
  }

  function updateVideoProgress() {
    const video = els.viewerVideo;
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (els.videoCurrent) els.videoCurrent.textContent = formatClock(video.currentTime);
    if (els.videoDuration) els.videoDuration.textContent = formatClock(duration);
    if (els.videoSeek && duration > 0 && document.activeElement !== els.videoSeek) {
      els.videoSeek.value = String(Math.round((video.currentTime / duration) * 1000));
    }
    if (els.videoPlayBtn) els.videoPlayBtn.textContent = video.paused ? "▶" : "❚❚";
    if (els.videoMuteBtn) els.videoMuteBtn.textContent = video.muted || video.volume === 0 ? "🔇" : "🔊";
    if (els.videoVolume && document.activeElement !== els.videoVolume) {
      els.videoVolume.value = String(Math.round((video.muted ? 0 : video.volume) * 100));
    }
  }

  function loadViewerVideo(item, token) {
    const video = els.viewerVideo;
    els.videoControls.hidden = false;
    els.viewerVideo.loop = state.loop;
    applyVideoPlaybackRate();
    els.viewerDimensions.textContent = "读取中…";

    // LAN / mobile clients can use their own browser decoders. Do not run the
    // desktop WebView2 compatibility probe or transcode pipeline here.
    if (isLanClient()) {
      playDirectVideo(item, token, false);
      return;
    }

    if (!item.direct) {
      playProgressiveTranscode(item, token);
      return;
    }

    // Ask the backend for the real codec before handing the file to WebView2.
    // HEVC/10-bit/ProRes MP4s can look like ordinary MP4s by extension but are
    // undecodable in WebView2; transcode them up front instead of waiting for
    // an opaque media error.
    api(`/api/videoinfo?path=${encodeURIComponent(item.path)}`)
      .then((info) => {
        if (token !== state.viewer.token) return;
        if (info && (info.needsTranscode || info.videoCodec === "hevc" || info.videoCodec === "h265")) {
          playProgressiveTranscode(item, token);
          return;
        }
        playDirectVideo(item, token);
      })
      .catch(() => {
        if (token === state.viewer.token) playDirectVideo(item, token);
      });
  }

  class Fmp4StreamParser {
    constructor() {
      this.buffer = new Uint8Array(0);
      this.initBoxes = [];
      this.mediaBoxes = [];
      this.initSent = false;
    }

    push(chunk) {
      const merged = new Uint8Array(this.buffer.length + chunk.length);
      merged.set(this.buffer, 0);
      merged.set(chunk, this.buffer.length);
      this.buffer = merged;
      const output = [];
      while (this.buffer.length >= 8) {
        const view = new DataView(this.buffer.buffer, this.buffer.byteOffset, this.buffer.byteLength);
        let size = view.getUint32(0, false);
        const type = String.fromCharCode(...this.buffer.subarray(4, 8));
        let header = 8;
        if (size === 1) {
          if (this.buffer.length < 16) break;
          size = view.getUint32(8, false) * 4294967296 + view.getUint32(12, false);
          header = 16;
        } else if (size === 0) {
          size = this.buffer.length;
        }
        if (size < header || size > this.buffer.length) break;
        const box = this.buffer.slice(0, size);
        this.buffer = this.buffer.slice(size);
        if (!this.initSent) {
          if (type === "moof") {
            this.initSent = true;
            if (this.initBoxes.length) {
              const total = this.initBoxes.reduce((n, b) => n + b.length, 0);
              const init = new Uint8Array(total);
              let offset = 0;
              for (const b of this.initBoxes) { init.set(b, offset); offset += b.length; }
              output.push({ init });
              this.initBoxes = [];
            }
            this.mediaBoxes = [box];
          } else {
            this.initBoxes.push(box);
          }
        } else {
          this.mediaBoxes.push(box);
          if (type === "mdat") {
            const total = this.mediaBoxes.reduce((n, b) => n + b.length, 0);
            const media = new Uint8Array(total);
            let offset = 0;
            for (const b of this.mediaBoxes) { media.set(b, offset); offset += b.length; }
            output.push({ media });
            this.mediaBoxes = [];
          }
        }
      }
      return output;
    }
  }

  function waitForSourceBuffer(sourceBuffer) {
    return new Promise((resolve, reject) => {
      let timer = 0;
      const done = () => { cleanup(); resolve(); };
      const fail = () => { cleanup(); reject(new Error("视频分片写入失败或超时")); };
      const cleanup = () => {
        clearTimeout(timer);
        sourceBuffer.removeEventListener("updateend", done);
        sourceBuffer.removeEventListener("error", fail);
      };
      sourceBuffer.addEventListener("updateend", done, { once: true });
      sourceBuffer.addEventListener("error", fail, { once: true });
      timer = setTimeout(fail, 8000);
    });
  }

  async function playProgressiveTranscode(item, token) {
    const video = els.viewerVideo;
    video.hidden = false;
    video.controls = false;
    els.stageLoading.hidden = false;
    els.transcodePanel.hidden = true;
    video.onloadedmetadata = () => {
      if (token !== state.viewer.token) return;
      updateVideoDimensions(video);
      updateVideoProgress();
    };
    video.onloadeddata = () => {
      if (token !== state.viewer.token) return;
      els.stageLoading.hidden = true;
    };
    video.onerror = () => {
      if (token !== state.viewer.token) return;
      startTranscode(item, token);
    };
    const mediaSource = new MediaSource();
    const objectUrl = URL.createObjectURL(mediaSource);
    video.src = objectUrl;
    video.load();
    await new Promise((resolve) => {
      if (mediaSource.readyState === "open") return resolve();
      mediaSource.addEventListener("sourceopen", resolve, { once: true });
    });
    const mime = 'video/mp4; codecs="avc1.42E028,mp4a.40.2"';
    if (!MediaSource.isTypeSupported(mime)) {
      URL.revokeObjectURL(objectUrl);
      startTranscode(item, token);
      return;
    }
    const sourceBuffer = mediaSource.addSourceBuffer(mime);
    const controller = new AbortController();
    state.viewer.transcodeAbort?.abort();
    state.viewer.transcodeAbort = controller;
    try {
      const response = await fetch(
        `/api/transcode-stream?path=${encodeURIComponent(item.path)}`,
        { signal: controller.signal, cache: "no-store" },
      );
      if (!response.ok) throw new Error(`流式转换失败：${response.status}`);
      const reader = response.body.getReader();
      const parser = new Fmp4StreamParser();
      let started = false;
      let ended = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (token !== state.viewer.token) {
          controller.abort();
          return;
        }
        const segments = parser.push(value);
        for (const segment of segments) {
          if (segment.init) {
            sourceBuffer.appendBuffer(segment.init);
            await waitForSourceBuffer(sourceBuffer);
          } else if (segment.media) {
            sourceBuffer.appendBuffer(segment.media);
            await waitForSourceBuffer(sourceBuffer);
            if (!started) {
              started = true;
              els.stageLoading.hidden = true;
              video.play().catch(() => {});
            }
          }
        }
      }
      if (mediaSource.readyState === "open") {
        mediaSource.endOfStream();
        ended = true;
      }
      if (!ended) mediaSource.endOfStream();
    } catch (error) {
      if (token !== state.viewer.token) return;
      if (error?.name !== "AbortError") {
        startTranscode(item, token);
      }
    } finally {
      if (state.viewer.transcodeAbort === controller) state.viewer.transcodeAbort = null;
    }
  }

  async function playHevcVideo(item, token) {
    const video = els.viewerVideo;
    video.hidden = false;
    video.controls = false;
    els.stageLoading.hidden = false;
    try { video.poster = thumbUrl(item, 960, 720); } catch { /* ignore */ }
    video.onloadedmetadata = () => {
      if (token !== state.viewer.token) return;
      updateVideoDimensions(video);
      updateVideoProgress();
    };
    video.onloadeddata = () => {
      if (token !== state.viewer.token) return;
      els.stageLoading.hidden = true;
      nudgeVideoFirstFrame(video);
    };
    video.onerror = () => {
      if (token !== state.viewer.token) return;
      if (state.viewer.transcoding) return;
      startTranscode(item, token);
    };
    try {
      await Promise.race([
        window.playHevcInMse(item, video),
        new Promise((_, reject) => setTimeout(() => reject(new Error("HEVC 解码超时")), 5000)),
      ]);
      if (token !== state.viewer.token) return;
      updateVideoDimensions(video);
      updateVideoProgress();
    } catch (error) {
      if (token !== state.viewer.token) return;
      startTranscode(item, token);
    }
  }

  function playDirectVideo(item, token, allowFallback = true) {
    const video = els.viewerVideo;
    video.hidden = false;
    els.stageLoading.hidden = false;
    try { video.poster = thumbUrl(item, 960, 720); } catch { /* ignore */ }
    video.onloadedmetadata = () => {
      if (token !== state.viewer.token) return;
      updateVideoDimensions(video);
      applyVideoPlaybackRate();
      updateSpeedUI();
    };
    video.onloadeddata = () => {
      if (token !== state.viewer.token) return;
      els.stageLoading.hidden = true;
      nudgeVideoFirstFrame(video);
    };
    video.onerror = () => {
      if (token !== state.viewer.token) return;
      if (state.viewer.fallbackShown || state.viewer.transcoding || state.viewer.transcodedMode) return;
      if (!video.getAttribute("src")) return;
      if (!allowFallback) {
        showViewerFallback(
          "远程端无法解码此格式",
          "远程端使用浏览器直接解码原始文件，电脑端未做转码。可以尝试用系统/手机播放器打开。"
        );
        return;
      }
      startTranscode(item, token);
    };
    video.onended = () => {
      if (token !== state.viewer.token) return;
      if (state.viewer.slideshow) nextViewer(1, true);
    };
    video.src = mediaUrl(item);
    video.load();
    applyVideoPlaybackRate();
  }

  function updateVideoDimensions(video) {
    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;
    const duration = formatDuration(video.duration);
    els.viewerDimensions.textContent = [
      width && height ? `${width} × ${height}` : "",
      duration ? `时长 ${duration}` : "",
    ].filter(Boolean).join(" · ") || "视频";
  }

  function nudgeVideoFirstFrame(video) {
    // Chromium can leave a native loading spinner on a paused video at 0:00.
    // Seeking a few milliseconds ahead renders the poster frame and settles it.
    if (video.paused && video.currentTime === 0 && Number.isFinite(video.duration) && video.duration > 0.2) {
      try { video.currentTime = Math.min(0.15, video.duration / 10); } catch { /* ignore */ }
    }
  }

  async function startTranscode(item, token) {
    const viewer = state.viewer;
    viewer.transcoding = true;
    viewer.transcodeJob = null;
    viewer.transcodedMode = false;
    els.viewerVideo.pause();
    els.viewerVideo.hidden = true;
    els.viewerVideo.onerror = null;
    els.viewerVideo.onloadedmetadata = null;
    els.viewerVideo.onloadeddata = null;
    els.stageLoading.hidden = true;
    els.stageFallback.hidden = true;
    els.transcodePanel.hidden = false;
    els.transcodeDesc.textContent = "浏览器无法直接解码此视频，正在生成兼容版本；转换一次后会缓存。";
    els.transcodeBar.style.width = "2%";
    els.transcodePercent.textContent = "准备中…";

    try {
      const job = await api("/api/transcode", {
        method: "POST",
        body: JSON.stringify({ path: item.path }),
      });
      if (token !== viewer.token) return;
      viewer.transcodeJob = job.id;
      if (job.status === "ready") {
        playTranscoded(job.url, token);
        return;
      }
      if (job.status === "error") {
        viewer.transcoding = false;
        showViewerFallback("无法播放这个视频", job.error || "视频转换失败。");
        return;
      }
      updateTranscodeProgress(job);
      pollTranscode(job.id, token);
    } catch (error) {
      if (token !== viewer.token) return;
      viewer.transcoding = false;
      showViewerFallback("无法播放这个视频", error.message || String(error));
    }
  }

  function updateTranscodeProgress(job) {
    const percent = clamp(Math.round((Number(job.progress) || 0) * 100), 2, 100);
    els.transcodeBar.style.width = `${percent}%`;
    els.transcodePercent.textContent = percent >= 100 ? "完成" : `${percent}%`;
  }

  async function pollTranscode(jobId, token) {
    const viewer = state.viewer;
    if (token !== viewer.token) return;
    try {
      const job = await api(`/api/transcode/${encodeURIComponent(jobId)}`);
      if (token !== viewer.token) return;
      updateTranscodeProgress(job);
      if (job.status === "ready") {
        playTranscoded(job.url, token);
        return;
      }
      if (job.status === "error" || job.status === "cancelled") {
        viewer.transcoding = false;
        showViewerFallback(
          job.status === "cancelled" ? "已取消转换" : "无法播放这个视频",
          job.error || "转换未完成。"
        );
        return;
      }
      viewer.transcodeTimer = window.setTimeout(() => pollTranscode(jobId, token), 700);
    } catch (error) {
      if (token !== viewer.token) return;
      viewer.transcoding = false;
      showViewerFallback("无法播放这个视频", error.message || String(error));
    }
  }

  function playTranscoded(url, token) {
    const viewer = state.viewer;
    const video = els.viewerVideo;
    if (token !== viewer.token) return;
    viewer.transcoding = false;
    viewer.transcodedMode = true;
    els.transcodePanel.hidden = true;
    video.hidden = false;
    els.stageLoading.hidden = false;
    video.onloadedmetadata = () => {
      if (token !== viewer.token) return;
      updateVideoDimensions(video);
    };
    video.onloadeddata = () => {
      if (token !== viewer.token) return;
      els.stageLoading.hidden = true;
      nudgeVideoFirstFrame(video);
    };
    video.onerror = () => {
      if (token !== viewer.token) return;
      showViewerFallback("视频仍无法播放", "兼容版本已经生成，但浏览器仍无法解码。可以尝试用系统播放器打开。");
    };
    video.onended = () => {
      if (token !== viewer.token) return;
      if (state.viewer.slideshow) nextViewer(1, true);
    };
    video.src = url;
    video.load();
    applyVideoPlaybackRate();
  }

  function showViewerFallback(title, desc) {
    const viewer = state.viewer;
    viewer.fallbackShown = true;
    viewer.transcoding = false;
    clearTimeout(viewer.transcodeTimer);
    els.stageLoading.hidden = true;
    els.transcodePanel.hidden = true;
    els.viewerImage.hidden = true;
    els.viewerVideo.hidden = true;
    els.audioPanel.hidden = true;
    els.imageControls.hidden = true;
    els.videoControls.hidden = true;
    els.gifLive.hidden = true;
    els.stageFallback.hidden = false;
    els.fallbackTitle.textContent = title;
    els.fallbackDesc.textContent = desc;
  }

  function closeViewer() {
    const viewer = state.viewer;
    if (!viewer.open) return;
    viewer.open = false;
    viewer.uiHidden = false;
    els.viewer.classList.remove("ui-hidden");
    viewer.token += 1;
    viewer.slideshow = false;
    clearTimeout(viewer.slideshowTimer);
    clearTimeout(viewer.transcodeTimer);
    clearTimeout(viewer.zoomTimer);
    clearTimeout(viewer.chromeTimer);
    clearTimeout(viewer.imageClickTimer);
    clearTimeout(viewer.actionTimer);
    stopSeekHold(false);
    clearInterval(viewer.turboTimer);
    viewer.turboTimer = 0;
    if (viewer.nativeFullscreen) {
      const bridge = window.pywebview?.api;
      try { bridge?.set_fullscreen?.(false); } catch { /* ignore */ }
      viewer.nativeFullscreen = false;
    }
    els.slideshowBtn.classList.remove("active");
    els.viewer.classList.remove("is-fullscreen", "is-immersive", "chrome-hidden", "has-video", "has-audio");
    state.viewer.brightness = 1;
    els.viewerStage.style.filter = "";
    els.viewerActionHint.hidden = true;
    resetVideoElement();
    resetAudioElement();
    els.viewerAudio.hidden = true;
    els.viewerAudio.onloadedmetadata = null;
    els.viewerAudio.onerror = null;
    els.viewerAudio.onended = null;
    els.viewerVideo.onerror = null;
    els.viewerVideo.onloadedmetadata = null;
    els.viewerVideo.onloadeddata = null;
    els.viewerImage.onload = null;
    els.viewerImage.onerror = null;
    els.viewerImage.removeAttribute("src");
    els.viewer.hidden = true;
    document.body.classList.remove("viewer-open");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (viewer.lastFocus?.focus) {
      try { viewer.lastFocus.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    if (state.filter === "favorite") applyFilters(false, true);
  }

  function startSeekHold(direction) {
    const viewer = state.viewer;
    if (!viewer.open || viewer.type !== "video") return;
    stopSeekHold(false);
    const video = els.viewerVideo;
    viewer.seekDirection = direction;
    viewer.seekWasPlaying = !video.paused;
    video.pause();
    viewer.currentTime = video.currentTime;
    video.currentTime = clamp(video.currentTime + direction * 5, 0, video.duration || 0);
    showViewerAction(direction < 0 ? "6× 快退" : "3× 快进", 700);
    viewer.seekHoldTimer = window.setInterval(() => {
      if (!state.viewer.open || state.viewer.type !== "video") {
        stopSeekHold(false);
        return;
      }
      const rate = direction < 0 ? 6 : 3;
      video.currentTime = clamp(video.currentTime + direction * rate * 0.05, 0, video.duration || 0);
      showViewerAction(direction < 0 ? "6× 快退" : "3× 快进", 260);
    }, 50);
  }

  function stopSeekHold(resume = true) {
    const viewer = state.viewer;
    clearInterval(viewer.seekHoldTimer);
    viewer.seekHoldTimer = 0;
    if (resume && viewer.seekWasPlaying && viewer.open && viewer.type === "video") {
      els.viewerVideo.play().catch(() => {});
    }
    viewer.seekWasPlaying = false;
    viewer.seekDirection = 0;
  }

  function nextViewer(delta, auto = false) {
    stopSeekHold(false);
    if (!state.viewer.open || state.results.length < 2) return;
    loadViewerAt(state.viewer.index + delta);
  }

  // ---------------------------------------------------------------- image zoom
  function activeMedia() {
    return state.viewer.type === "video" ? els.viewerVideo : els.viewerImage;
  }

  function applyPictureFilters() {
    const viewer = state.viewer;
    const media = activeMedia();
    if (!media) return;
    const exposure = [
      `brightness(${viewer.brightness.toFixed(2)})`,
      `contrast(${viewer.contrast.toFixed(2)})`,
      `saturate(${viewer.saturation.toFixed(2)})`,
    ];
    let sharpen = viewer.sharpness;
    if (viewer.autoSharpen && viewer.type === "image" && viewer.zoom > 1.04) {
      sharpen = Math.max(sharpen, viewer.zoom >= 2.5 ? 70 : 35);
    }
    if (sharpen > 0) {
      exposure.push(`url(#${sharpen >= 55 ? "sharpen-strong" : "sharpen-soft"})`);
    }
    media.style.filter = exposure.join(" ");
    media.style.imageRendering = viewer.interpolate ? "auto" : "pixelated";
    if (els.picBrightness) els.picBrightness.value = String(Math.round(viewer.brightness * 100));
    if (els.picBrightnessVal) els.picBrightnessVal.textContent = `${Math.round(viewer.brightness * 100)}%`;
    if (els.picContrast) els.picContrast.value = String(Math.round(viewer.contrast * 100));
    if (els.picContrastVal) els.picContrastVal.textContent = `${Math.round(viewer.contrast * 100)}%`;
    if (els.picSaturation) els.picSaturation.value = String(Math.round(viewer.saturation * 100));
    if (els.picSaturationVal) els.picSaturationVal.textContent = `${Math.round(viewer.saturation * 100)}%`;
    if (els.picSharpen) els.picSharpen.value = String(Math.round(viewer.sharpness));
    if (els.picSharpenVal) els.picSharpenVal.textContent = `${Math.round(viewer.sharpness)}%`;
    if (els.picInterpolate) els.picInterpolate.checked = viewer.interpolate;
  }

  function resetPictureControls() {
    const viewer = state.viewer;
    viewer.brightness = 1;
    viewer.contrast = 1;
    viewer.saturation = 1;
    viewer.sharpness = 0;
    viewer.interpolate = true;
    if (els.picturePanel) els.picturePanel.hidden = true;
    applyPictureFilters();
  }

  function applyViewerBrightness() {
    applyPictureFilters();
  }

  function showViewerAction(text, duration = 1200) {
    const viewer = state.viewer;
    clearTimeout(viewer.actionTimer);
    els.viewerActionHint.textContent = text;
    els.viewerActionHint.hidden = false;
    viewer.actionTimer = window.setTimeout(() => {
      els.viewerActionHint.hidden = true;
    }, duration);
  }

  function adjustViewerBrightness(delta) {
    const viewer = state.viewer;
    if (!viewer.open) return;
    viewer.brightness = clamp(viewer.brightness + delta, 0.45, 1.8);
    applyViewerBrightness();
    showViewerAction(`亮度 ${Math.round(viewer.brightness * 100)}%`);
  }

  function adjustViewerVolume(delta) {
    if (state.viewer.type !== "video") return;
    const video = els.viewerVideo;
    video.volume = clamp(video.volume + delta, 0, 1);
    if (video.volume > 0) video.muted = false;
    showViewerAction(`音量 ${Math.round(video.volume * 100)}%`);
  }

  function applyImageTransform() {
    const v = state.viewer;
    const media = activeMedia();
    if (!media) return;
    media.style.transform = `translate3d(${v.tx}px, ${v.ty}px, 0) rotate(${v.type === "image" ? v.rotate : 0}deg) scale(${v.zoom})`;
    applyPictureFilters();
    setZoomLabel();
  }

  function setZoomLabel() {
    const percent = Math.round(state.viewer.zoom * 100);
    els.zoomReset.textContent = `${percent}%`;
    els.viewerZoomReset.textContent = `${percent}%`;
    els.zoomHud.textContent = `${percent}%`;
    els.zoomHud.hidden = !(state.viewer.open && Math.abs(state.viewer.zoom - 1) > 0.001);
    if (state.viewer.zoomTimer) clearTimeout(state.viewer.zoomTimer);
    if (!els.zoomHud.hidden) {
      state.viewer.zoomTimer = setTimeout(() => { els.zoomHud.hidden = true; }, 900);
    }
  }

  function resetImageTransform() {
    const v = state.viewer;
    v.zoom = 1;
    v.tx = 0;
    v.ty = 0;
    v.rotate = 0;
    applyImageTransform();
  }

  function setZoom(nextZoom) {
    const v = state.viewer;
    v.zoom = clamp(nextZoom, 1, 8);
    if (v.zoom <= 1.001) {
      v.tx = 0;
      v.ty = 0;
    }
    clampPan();
    applyImageTransform();
  }

  function zoomBy(factor) {
    setZoom(state.viewer.zoom * factor);
  }

  function clampPan() {
    const v = state.viewer;
    if (v.zoom <= 1) { v.tx = 0; v.ty = 0; return; }
    const stage = els.viewerStage.getBoundingClientRect();
    const media = activeMedia();
    if (!media) return;
    const width = media.clientWidth * v.zoom;
    const height = media.clientHeight * v.zoom;
    const maxX = Math.max(0, (width - stage.width) / 2 + 70);
    const maxY = Math.max(0, (height - stage.height) / 2 + 70);
    v.tx = clamp(v.tx, -maxX, maxX);
    v.ty = clamp(v.ty, -maxY, maxY);
  }

  // ---------------------------------------------------------------- slideshow
  function toggleSlideshow() {
    const viewer = state.viewer;
    if (!viewer.open) return;
    viewer.slideshow = !viewer.slideshow;
    els.slideshowBtn.classList.toggle("active", viewer.slideshow);
    clearTimeout(viewer.slideshowTimer);
    if (viewer.slideshow) {
      toast(viewer.type === "video" ? "幻灯片已开启：视频结束后自动下一个" : "幻灯片已开启 · 每 4.8 秒切换", "info", 2200);
      scheduleSlideshow();
    } else {
      toast("幻灯片已关闭", "info", 1600);
    }
  }

  function scheduleSlideshow() {
    const viewer = state.viewer;
    clearTimeout(viewer.slideshowTimer);
    if (!viewer.open || !viewer.slideshow || viewer.type !== "image" || state.results.length < 2) return;
    viewer.slideshowTimer = setTimeout(() => {
      if (viewer.open && viewer.slideshow) nextViewer(1, true);
    }, SLIDESHOW_MS);
  }

  // ---------------------------------------------------------------- media actions
  async function revealItem(item) {
    if (!item) return;
    try {
      await api("/api/reveal", { method: "POST", body: JSON.stringify({ path: item.path }) });
    } catch (error) {
      toast(error.message || "无法打开资源管理器", "error");
    }
  }

  async function openExternal(item) {
    if (!item) return;
    try {
      await api("/api/open", { method: "POST", body: JSON.stringify({ path: item.path }) });
    } catch (error) {
      toast(error.message || "无法用外部程序打开", "error");
    }
  }

  function setPlaybackSpeed(rate, announce = true) {
    const speed = clamp(Number(rate) || 1, 0.1, 32);
    state.speed = speed;
    writeStorage(STORAGE.speed, String(speed));
    applyVideoPlaybackRate();
    updateSpeedUI();
    if (announce) toast(`播放速度 ${formatSpeed(speed)}×`, "info", 1500);
  }

  function formatSpeed(rate) {
    return Math.abs(rate - Math.round(rate)) < 0.001
      ? String(Math.round(rate))
      : String(Math.round(rate * 10) / 10);
  }

  function applyVideoPlaybackRate() {
    const viewer = state.viewer;
    const video = els.viewerVideo;
    if (viewer.turboTimer) {
      clearInterval(viewer.turboTimer);
      viewer.turboTimer = 0;
    }
    viewer.turboDelta = 0;
    if (!video) return;
    let native = Math.min(state.speed, 16);
    try {
      video.defaultPlaybackRate = native;
      video.playbackRate = state.speed;
      native = video.playbackRate;
    } catch {
      try {
        video.playbackRate = native;
        native = video.playbackRate;
      } catch { /* ignore */ }
    }
    // Chromium/WebView2 commonly caps playbackRate at 16x. For 16x–32x,
    // keep native playback at its max and periodically skip the remainder.
    if (state.speed > native + 0.05) {
      viewer.turboDelta = state.speed - native;
      viewer.turboTimer = setInterval(() => {
        if (!viewer.open || viewer.type !== "video" || video.paused || video.ended) return;
        const duration = video.duration;
        if (!Number.isFinite(duration) || duration <= 0) return;
        video.currentTime = Math.min(duration, video.currentTime + viewer.turboDelta * 0.1);
      }, 100);
    }
  }

  function adjustSpeed(direction) {
    const rates = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 6, 8, 12, 16, 24, 32];
    let index = rates.findIndex((rate) => Math.abs(rate - state.speed) < 0.001);
    if (index < 0) index = 4;
    index = clamp(index + direction, 0, rates.length - 1);
    setPlaybackSpeed(rates[index]);
  }

  function toggleLoop() {
    state.loop = !state.loop;
    writeStorage(STORAGE.loop, String(state.loop));
    els.viewerVideo.loop = state.loop;
    updateSpeedUI();
    toast(state.loop ? "循环播放已开启" : "循环播放已关闭", "info", 1600);
  }

  function takeScreenshot() {
    const video = els.viewerVideo;
    const item = state.viewer.item;
    if (!item || !video.videoWidth || !video.videoHeight) {
      toast("视频画面还没有准备好", "info");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) { toast("截图失败", "error"); return; }
      const link = document.createElement("a");
      const stamp = Math.floor(video.currentTime);
      link.download = `${basename(item.name).replace(/\.[^.]+$/, "")}_${String(stamp).padStart(4, "0")}s.png`;
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
      toast("当前画面已保存", "", 1800);
    }, "image/png");
  }

  function toggleViewerFullscreen() {
    const viewer = state.viewer;
    const bridge = window.pywebview?.api;
    if (viewer.nativeFullscreen) {
      setNativeFullscreen(false);
      return;
    }
    if (bridge?.set_fullscreen) {
      setNativeFullscreen(true);
      return;
    }
    if (!document.fullscreenElement) {
      els.viewer.requestFullscreen?.().then(updateViewerFullscreenUI).catch(() => toast("全屏切换失败", "error"));
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  async function setNativeFullscreen(enabled) {
    const bridge = window.pywebview?.api;
    if (!bridge?.set_fullscreen) {
      updateViewerFullscreenUI();
      return false;
    }
    try {
      const result = await bridge.set_fullscreen(Boolean(enabled));
      state.viewer.nativeFullscreen = Boolean(result);
      updateViewerFullscreenUI();
      return Boolean(result);
    } catch (error) {
      toast(error?.message || "全屏切换失败", "error");
      return false;
    }
  }

  function updateViewerFullscreenUI() {
    const full = Boolean(state.viewer.nativeFullscreen || document.fullscreenElement);
    els.viewer.classList.toggle("is-fullscreen", full);
    els.viewerFullscreen.title = full ? "退出全屏 (F)" : "全屏 (F)";
    if (state.viewer.open) {
      showViewerChrome();
    } else {
      clearTimeout(state.viewer.chromeTimer);
      state.viewer.chromeTimer = 0;
      els.viewer.classList.remove("chrome-hidden");
    }
  }

  function setViewerUiHidden(hidden) {
    const viewer = state.viewer;
    if (!viewer.open) return;
    viewer.uiHidden = Boolean(hidden);
    els.viewer.classList.toggle("ui-hidden", viewer.uiHidden);
    if (!viewer.uiHidden) showViewerChrome();
  }

  function showViewerChrome() {
    const viewer = state.viewer;
    if (!viewer.open) return;
    els.viewer.classList.remove("chrome-hidden");
    clearTimeout(viewer.chromeTimer);
    viewer.chromeTimer = setTimeout(() => {
      if (viewer.open) els.viewer.classList.add("chrome-hidden");
    }, 2200);
  }

  // ---------------------------------------------------------------- event wiring
  function bindMarqueeSelection() {
    const marquee = els.selectionMarquee;
    const gallery = els.gallery;
    if (!marquee || !gallery) return;
    let start = null;
    let base = new Set();
    let moved = false;

    gallery.addEventListener("pointerdown", (event) => {
      if (!state.selectMode || event.button !== 0) return;
      if (event.target.closest("button, a, input, select, textarea")) return;
      start = { x: event.clientX, y: event.clientY };
      base = new Set(state.selection);
      moved = false;
      state.dragSelecting = false;
      marquee.hidden = true;
      event.preventDefault();
    });

    window.addEventListener("pointermove", (event) => {
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
      moved = true;
      state.dragSelecting = true;
      const left = Math.min(start.x, event.clientX);
      const top = Math.min(start.y, event.clientY);
      const right = Math.max(start.x, event.clientX);
      const bottom = Math.max(start.y, event.clientY);
      marquee.hidden = false;
      marquee.style.left = `${left}px`;
      marquee.style.top = `${top}px`;
      marquee.style.width = `${right - left}px`;
      marquee.style.height = `${bottom - top}px`;
      const selected = new Set(base);
      for (const card of gallery.querySelectorAll(".card[data-path]")) {
        const rect = card.getBoundingClientRect();
        if (rect.right >= left && rect.left <= right && rect.bottom >= top && rect.top <= bottom) {
          selected.add(card.dataset.path);
        }
      }
      state.selection = selected;
      updateSelectionUI();
    });

    const finish = () => {
      if (!start) return;
      start = null;
      marquee.hidden = true;
      if (moved) state.suppressClickUntil = Date.now() + 320;
      state.dragSelecting = false;
    };
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  function bindGalleryPinch() {
    const gallery = els.gallery;
    if (!gallery) return;
    const pointers = new Map();
    let pinch = null;
    const distance = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    gallery.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "touch" || state.selectMode) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size === 2) {
        pinch = { distance: Math.max(1, distance()), size: state.thumbSize };
        state.suppressClickUntil = Date.now() + 700;
      }
    }, { passive: true });
    gallery.addEventListener("pointermove", (event) => {
      if (!pointers.has(event.pointerId) || !pinch) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointers.size < 2) return;
      event.preventDefault();
      const next = Math.round(pinch.size * (distance() / pinch.distance));
      applyThumbSize(next, false);
    }, { passive: false });
    const end = (event) => {
      pointers.delete(event.pointerId);
      if (pinch && pointers.size < 2) {
        applyThumbSize(state.thumbSize, true);
        pinch = null;
        state.suppressClickUntil = Date.now() + 700;
      }
    };
    gallery.addEventListener("pointerup", end);
    gallery.addEventListener("pointercancel", end);
  }

  function bindEvents() {
    els.chooseFolder?.addEventListener("click", openPathDialog);
    els.welcomeChoose.addEventListener("click", openPathDialog);
    els.welcomePath.addEventListener("click", openPathDialog);
    els.pathButton.addEventListener("click", openPathDialog);
    els.welcomeSamples.addEventListener("click", () => {
      if (state.initial?.samples) scanFolder(state.initial.samples);
    });
    els.menuBtn.addEventListener("click", () => document.body.classList.toggle("sidebar-open"));
    els.sidebarClose.addEventListener("click", closeSidebar);
    els.sidebarScrim.addEventListener("click", closeSidebar);

    els.pathForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const path = els.pathInput.value.trim();
      if (!path) { els.pathInput.focus(); return; }
      scanFolder(path);
    });
    els.browseBtn.addEventListener("click", () => {
      if (!els.folderBrowser.hidden) {
        els.folderBrowser.hidden = true;
        return;
      }
      const start = els.pathInput.value.trim() || state.root || "";
      browseTo(start);
    });
    els.browseUp.addEventListener("click", () => {
      if (state.browse.parent) browseTo(state.browse.parent);
    });
    els.browseRefresh.addEventListener("click", () => browseTo(state.browse.path || ""));
    els.browseUse.addEventListener("click", () => {
      const path = state.browse.path;
      if (!path) return;
      els.pathInput.value = path;
      closeDialog(els.pathDialog);
      scanFolder(path);
    });

    for (const item of document.querySelectorAll("[data-close-dialog]")) {
      item.addEventListener("click", () => {
        const layer = $(item.dataset.closeDialog);
        closeDialog(layer);
      });
    }
    for (const layer of [els.pathDialog, els.helpDialog, els.settingsDialog, els.controlDialog, els.adminNoticeDialog]) {
      layer.addEventListener("mousedown", (event) => {
        if (event.target === layer) closeDialog(layer);
      });
    }
    els.adminNoticeOk?.addEventListener("click", () => {
      writeStorage("lumishelf.adminNotice.v1", "1");
      closeDialog(els.adminNoticeDialog);
    });

    els.searchInput.addEventListener("input", () => {
      const value = els.searchInput.value;
      state.search = value;
      els.searchBox.classList.toggle("has-query", Boolean(value));
      state.visible = 0;
      clearTimeout(state.renderTimer);
      state.renderTimer = window.setTimeout(() => {
        state.renderTimer = 0;
        applyFilters(true, true);
        els.content.scrollTop = 0;
      }, 130);
    });
    els.searchClear.addEventListener("click", () => {
      els.searchInput.value = "";
      state.search = "";
      els.searchBox.classList.remove("has-query");
      applyFilters(true, true);
      els.searchInput.focus();
    });
    els.searchToggleBtn.addEventListener("click", () => {
      const open = document.body.classList.toggle("search-expanded");
      if (open) setTimeout(() => els.searchInput.focus(), 50);
    });

    els.selectModeBtn?.addEventListener("click", () => setSelectMode(!state.selectMode));
    els.selectAllBtn?.addEventListener("click", () => {
      for (const item of state.results) state.selection.add(item.path);
      updateSelectionUI();
    });
    els.clearSelectionBtn?.addEventListener("click", () => setSelectMode(false));
    els.moveSelectedBtn?.addEventListener("click", moveSelectedDialog);
    bindMarqueeSelection();
    bindGalleryPinch();

    for (const item of els.navItems) {
      item.addEventListener("click", () => {
        state.filter = item.dataset.filter;
        applyFilters(true, true);
        els.content.scrollTop = 0;
        closeSidebar();
      });
    }
    if (els.navFolders) {
      els.navFolders.addEventListener("click", () => {
        state.viewMode = "folders";
        state.folderPath = "";
        state.lastFolderSignature = "";
        state.lastRenderSignature = "";
        state.visible = 0;
        writeStorage(STORAGE.viewMode, "folders");
        updateViewModeUI();
        applyFilters(true, true);
        els.content.scrollTop = 0;
        closeSidebar();
      });
    }

    els.viewSwitch.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-view]");
      if (!button) return;
      const mode = ["media", "folders", "space"].includes(button.dataset.view) ? button.dataset.view : "media";
      if (mode === state.viewMode) return;
      const previous = state.viewMode;
      state.viewMode = mode;
      if (mode !== "media" && previous === "media") state.folderPath = "";
      if (mode === "space") resetSpaceZoom();
      state.lastRenderSignature = "";
      state.lastFolderSignature = "";
      state.visible = 0;
      writeStorage(STORAGE.viewMode, mode);
      updateViewModeUI();
      applyFilters(true, true);
      els.content.scrollTop = 0;
      hideTreemapTooltip();
    });
    els.scopeBack.addEventListener("click", goUpFolder);
    els.spaceCanvas.addEventListener("pointermove", showTreemapTooltip);
    els.spaceCanvas.addEventListener("pointerleave", hideTreemapTooltip);
    els.spaceCanvas.addEventListener("click", handleTreemapClick);
    bindSpaceZoom();
    els.seamlessBtn.addEventListener("click", () => {
      applySeamless(!state.seamless);
      toast(state.seamless ? "已开启无缝方格视图" : "已恢复标准方格", "info", 1600);
    });
    els.hideOverlaysBtn?.addEventListener("click", () => {
      applyThumbOverlaysHidden(!state.hideThumbOverlays);
      toast(state.hideThumbOverlays ? "已隐藏缩略图叠加图标" : "已恢复缩略图叠加图标", "info", 1800);
    });

    els.sizeFilter?.addEventListener("change", () => {
      state.sizeFilter = els.sizeFilter.value || "";
      writeStorage(STORAGE.sizeFilter, state.sizeFilter);
      applyFilters(true, true);
    });
    let extFilterTimer = 0;
    els.extFilter?.addEventListener("input", () => {
      state.extFilter = els.extFilter.value || "";
      writeStorage(STORAGE.extFilter, state.extFilter);
      clearTimeout(extFilterTimer);
      extFilterTimer = setTimeout(() => applyFilters(true, true), 220);
    });
    els.typeFilter?.addEventListener("change", () => {
      state.typeFilter = els.typeFilter.value || "all";
      writeStorage(STORAGE.typeFilter, state.typeFilter);
      applyFilters(true, true);
    });
    els.sortSelect.addEventListener("change", () => {
      state.sort = els.sortSelect.value;
      writeStorage(STORAGE.sort, state.sort);
      applyFilters(true, true);
    });
    els.densityBtn.addEventListener("click", () => {
      const order = ["compact", "standard", "cinema"];
      const next = order[(order.indexOf(state.density) + 1) % order.length];
      applyDensity(next, true, true);
      toast({ compact: "紧凑缩略图", standard: "标准缩略图", cinema: "影院缩略图" }[next], "info", 1500);
    });
    els.thumbSizeRange?.addEventListener("input", () => {
      // Only update two CSS variables here. Do not call applyFilters/render;
      // dragging must never rebuild DOM cards.
      applyThumbSize(Number(els.thumbSizeRange.value), false);
    });
    els.thumbSizeRange?.addEventListener("change", () => {
      applyThumbSize(Number(els.thumbSizeRange.value), true);
    });
    els.recursiveBtn.addEventListener("click", () => {
      state.recursive = !state.recursive;
      writeStorage(STORAGE.recursive, String(state.recursive));
      updateRecursiveButton();
      if (state.root) scanFolder(state.root);
    });
    const refresh = () => {
      if (state.root) scanFolder(state.root);
      else openPathDialog();
    };
    els.refreshBtn.addEventListener("click", refresh);
    els.refreshTopBtn?.addEventListener("click", refresh);
    els.rescanBtn.addEventListener("click", refresh);
    els.cancelScanBtn.addEventListener("click", () => cancelScan(true));

    els.cacheBtn.addEventListener("click", async () => {
      const ok = window.confirm("清理所有缩略图、图片预览、扫描索引和视频转码缓存？原始图片和视频不会被删除，下次浏览时会重新生成。");
      if (!ok) return;
      try {
        const result = await api("/api/cache/clear", { method: "POST" });
        toast(`已清理 ${result.removed || 0} 个缩略图 / 预览缓存文件`, "", 2400);
      } catch (error) {
        toast(error.message || "清理失败", "error");
      }
    });
    els.helpBtn.addEventListener("click", openHelpDialog);
    els.versionBadge?.addEventListener("click", openHelpDialog);
    els.settingsBtn?.addEventListener("click", () => openSettings());
    els.settingsSideBtn?.addEventListener("click", () => { closeSidebar(); openSettings(); });
    els.lanBtn?.addEventListener("click", () => openSettings("lan"));
    els.lanStartBtn?.addEventListener("click", startLanSharing);
    els.lanStopBtn?.addEventListener("click", stopLanSharing);
    els.lanRevokeBtn?.addEventListener("click", revokeLanSessions);
    els.lanPasswordSave?.addEventListener("click", saveLanPassword);
    els.controlPasswordSave?.addEventListener("click", saveControlPassword);
    els.controlBtn?.addEventListener("click", () => {
      if (!isLanClient()) return;
      openControlDialog();
    });
    els.uploadBtn?.addEventListener("click", () => {
      if (isLanClient() && !state.control.active) {
        toast("请先进入远程控制模式", "info", 2400);
        return;
      }
      els.uploadInput?.click();
    });
    els.uploadInput?.addEventListener("change", () => {
      uploadFiles(els.uploadInput.files);
      els.uploadInput.value = "";
    });
    els.controlLoginBtn?.addEventListener("click", enterControlMode);
    els.controlPasswordLogin?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        enterControlMode();
      }
    });
    els.lanPasswordInput?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        saveLanPassword();
      }
    });
    els.lanHotspotBtn?.addEventListener("click", openHotspotSettings);
    els.lanFirewallBtn?.addEventListener("click", fixLanFirewall);
    els.lanCopyBtn?.addEventListener("click", copyLanUrl);
    els.settingsCacheBtn?.addEventListener("click", clearSettingsCache);
    els.syncToggle?.addEventListener("change", () => setSyncEnabled(els.syncToggle.checked));
    els.backdropSelect?.addEventListener("change", () => applyNativeAppearance(true));
    els.windowOpacity?.addEventListener("input", () => {
      if (els.windowOpacityVal) els.windowOpacityVal.textContent = `${els.windowOpacity.value}%`;
      applyWindowOpacity(els.windowOpacity.value);
    });
    els.windowOpacity?.addEventListener("change", () => applyNativeAppearance(true));
    els.overlayBlur?.addEventListener("input", () => {
      const value = clamp(Number(els.overlayBlur.value) || 0, 0, 60);
      state.overlayBlur = value;
      if (els.overlayBlurVal) els.overlayBlurVal.textContent = `${value}px`;
      applyOverlayBlur(value);
    });
    els.overlayBlur?.addEventListener("change", () => {
      writeStorage(STORAGE.overlayBlur, String(state.overlayBlur));
      applyNativeAppearance(false);
    });
    els.thumbConcurrency?.addEventListener("input", () => {
      const value = clamp(Number(els.thumbConcurrency.value) || 12, 1, 32);
      state.thumbConcurrency = value;
      if (els.thumbConcurrencyVal) els.thumbConcurrencyVal.textContent = String(value);
      writeStorage(STORAGE.thumbConcurrency, String(value));
      pumpThumbQueue();
    });
    els.remoteNoticeClose?.addEventListener("click", () => {
      if (els.remoteNotice) els.remoteNotice.hidden = true;
    });
    els.resetKeysBtn?.addEventListener("click", () => {
      state.keymap = defaultKeymap();
      saveKeymap();
      renderShortcutEditor();
      toast("快捷键已恢复默认", "info", 1600);
    });
    els.customBgInput?.addEventListener("change", async () => {
      const file = els.customBgInput.files?.[0];
      if (!file) return;
      try {
        const data = await readImageAsBackground(file);
        state.customBg = data;
        writeStorage(STORAGE.customBg, data);
        applyStyle("custom");
        renderStyleGrid();
        renderSampleBackgrounds();
        toast("自定义背景已应用", "info", 1800);
      } catch (error) {
        toast(error?.message || "无法读取背景图片", "error", 3000);
      } finally {
        els.customBgInput.value = "";
      }
    });
    els.clearCustomBg?.addEventListener("click", () => {
      state.customBg = "";
      try { localStorage.removeItem(STORAGE.customBg); } catch { /* ignore */ }
      applyStyle(state.style === "custom" ? "classic" : state.style);
      renderStyleGrid();
      renderSampleBackgrounds();
      toast("已清除自定义背景", "info", 1600);
    });
    for (const item of els.contextMenu?.querySelectorAll("[data-menu]") || []) {
      item.addEventListener("click", () => {
        const action = item.dataset.menu;
        hideContextMenu();
        if (action === "settings") openSettings();
        else if (action === "styles") openSettings("styles");
        else if (action === "shortcuts") openSettings("shortcuts");
        else if (action === "rescan") {
          if (state.root) scanFolder(state.root);
          else openPathDialog();
        } else if (action === "download") {
          if (state.viewer.item) downloadCurrentMedia();
          else toast("请先打开一个媒体文件", "info", 2000);
        } else if (action === "delete") {
          if (state.viewer.item) deleteCurrentMedia();
          else toast("请先打开一个媒体文件", "info", 2000);
        }
      });
    }
    document.addEventListener("contextmenu", (event) => {
      if (event.target.closest("button, a, input, select, textarea, .card, .folder-card, .viewer, .dialog, .sidebar")) return;
      event.preventDefault();
      showContextMenu(event.clientX, event.clientY);
    });
    document.addEventListener("click", hideContextMenu);
    document.addEventListener("scroll", hideContextMenu, true);
    els.clearRecent.addEventListener("click", () => {
      state.recents = [];
      writeStorage(STORAGE.recents, "[]");
      renderRecents();
      toast("最近记录已清空", "info", 1600);
    });

    els.clearFiltersBtn.addEventListener("click", () => {
      state.filter = "all";
      state.yearFilter = "";
      state.search = "";
      state.sizeFilter = "";
      state.typeFilter = "all";
      state.extFilter = "";
      if (els.sizeFilter) els.sizeFilter.value = "";
      if (els.typeFilter) els.typeFilter.value = "all";
      if (els.extFilter) els.extFilter.value = "";
      els.searchInput.value = "";
      els.searchBox.classList.remove("has-query");
      applyFilters(true, true);
    });

    // Infinite scroll
    let thumbScrollFrame = 0;
    els.content.addEventListener("scroll", () => {
      if (thumbScrollFrame) return;
      thumbScrollFrame = requestAnimationFrame(() => {
        thumbScrollFrame = 0;
        hydrateVisibleThumbnails();
        maybeLoadMore();
      });
    }, { passive: true });
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) loadMore();
        }
      }, { root: els.content, rootMargin: "500px 0px" });
      observer.observe(els.loadSentinel);
    } else {
      els.content.addEventListener("scroll", () => {
        if (els.content.scrollTop + els.content.clientHeight > els.content.scrollHeight - 500) loadMore();
      }, { passive: true });
    }

    bindDragScroll();

    // Viewer basics
    els.viewerClose.addEventListener("click", closeViewer);
    els.viewerPrev.addEventListener("click", () => nextViewer(-1));
    els.viewerNext.addEventListener("click", () => nextViewer(1));
    els.viewerFav.addEventListener("click", () => toggleFavorite(state.viewer.item?.path));
    els.viewerDownload?.addEventListener("click", downloadCurrentMedia);
    els.viewerDelete?.addEventListener("click", deleteCurrentMedia);
    els.viewerReveal.addEventListener("click", () => revealItem(state.viewer.item));
    els.viewerExternal.addEventListener("click", () => openExternal(state.viewer.item));
    els.viewerFullscreen.addEventListener("click", toggleViewerFullscreen);
    els.viewerHideUi?.addEventListener("click", () => setViewerUiHidden(true));
    els.remoteChooseDirBtn?.addEventListener("click", () => { if (isLanClient() && state.control.active) openPathDialog(); });
    els.remoteDirChooseBtn?.addEventListener("click", () => { if (isLanClient() && state.control.active) openPathDialog(); });
    // While the viewer has no chrome, the first click restores it instead of
    // closing the viewer or toggling a control.
    els.viewer.addEventListener("click", (event) => {
      if (!state.viewer.open || !state.viewer.uiHidden) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setViewerUiHidden(false);
    }, true);
    els.fallbackOpen.addEventListener("click", () => openExternal(state.viewer.item));
    els.fallbackReveal.addEventListener("click", () => revealItem(state.viewer.item));
    els.zoomOut.addEventListener("click", () => zoomBy(0.8));
    els.zoomIn.addEventListener("click", () => zoomBy(1.25));
    els.zoomReset.addEventListener("click", resetImageTransform);
    els.sharpenBtn.addEventListener("click", () => {
      state.viewer.autoSharpen = !state.viewer.autoSharpen;
      writeStorage(STORAGE.sharpen, String(state.viewer.autoSharpen));
      updateSharpenUI();
      applyImageTransform();
      toast(state.viewer.autoSharpen ? "自动插值锐化已开启" : "自动插值锐化已关闭", "info", 1600);
    });
    els.rotateBtn.addEventListener("click", () => {
      state.viewer.rotate = (state.viewer.rotate + 90) % 360;
      applyImageTransform();
    });
    els.slideshowBtn.addEventListener("click", toggleSlideshow);
    els.speedChips.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-speed]");
      if (button) setPlaybackSpeed(Number(button.dataset.speed));
    });
    els.speedMore.addEventListener("change", () => {
      if (els.speedMore.value) setPlaybackSpeed(Number(els.speedMore.value));
    });
    els.speedInput.addEventListener("change", () => {
      const value = Number(els.speedInput.value);
      if (Number.isFinite(value) && value >= 0.1 && value <= 32) {
        setPlaybackSpeed(value);
      } else {
        updateSpeedUI();
      }
    });
    els.speedInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        els.speedInput.blur();
      }
    });
    els.loopBtn.addEventListener("click", toggleLoop);
    els.screenshotBtn.addEventListener("click", takeScreenshot);
    els.cancelTranscode.addEventListener("click", async () => {
      const jobId = state.viewer.transcodeJob;
      clearTimeout(state.viewer.transcodeTimer);
      state.viewer.transcoding = false;
      if (jobId) api(`/api/transcode/${encodeURIComponent(jobId)}/cancel`, { method: "POST" }).catch(() => {});
      showViewerFallback("已取消视频转换", "可以点击“用系统程序打开”立即播放，或返回后重试。");
    });

    els.viewerVideo.addEventListener("ratechange", () => {
      // Native controls can change the rate; keep the custom UI in sync
      // without overwriting a requested 16x–32x turbo target.
      const rate = els.viewerVideo.playbackRate;
      if (Number.isFinite(rate) && state.speed <= 16 && Math.abs(rate - state.speed) > 0.001) {
        state.speed = clamp(rate, 0.1, 32);
        updateSpeedUI();
      }
    });
    els.viewerVideo.addEventListener("play", () => {
      if (state.viewer.slideshow) clearTimeout(state.viewer.slideshowTimer);
    });

    els.viewerVideo.addEventListener("timeupdate", updateVideoProgress);
    els.viewerVideo.addEventListener("durationchange", updateVideoProgress);
    els.viewerVideo.addEventListener("play", updateVideoProgress);
    els.viewerVideo.addEventListener("pause", updateVideoProgress);
    els.viewerVideo.addEventListener("volumechange", updateVideoProgress);
    els.viewerVideo.addEventListener("click", () => {
      if (!state.viewer.open || state.viewer.type !== "video") return;
      if (state.viewer.videoMoved) { state.viewer.videoMoved = false; return; }
      if (Date.now() - state.viewer.lastSwipeAt < 500) return;
      if (els.viewerVideo.paused) els.viewerVideo.play().catch(() => {});
      else els.viewerVideo.pause();
      showViewerChrome();
    });
    els.videoPlayBtn?.addEventListener("click", () => {
      if (els.viewerVideo.paused) els.viewerVideo.play().catch(() => {});
      else els.viewerVideo.pause();
    });
    els.videoSeek?.addEventListener("input", () => {
      const duration = els.viewerVideo.duration;
      if (Number.isFinite(duration) && duration > 0) {
        els.viewerVideo.currentTime = (Number(els.videoSeek.value) / 1000) * duration;
      }
    });
    els.videoMuteBtn?.addEventListener("click", () => {
      els.viewerVideo.muted = !els.viewerVideo.muted;
      updateVideoProgress();
    });
    els.videoVolume?.addEventListener("input", () => {
      els.viewerVideo.muted = false;
      els.viewerVideo.volume = clamp(Number(els.videoVolume.value) / 100, 0, 1);
    });
    els.videoFullscreenBtn?.addEventListener("click", toggleViewerFullscreen);

    // Image zoom / pan
    els.viewerStage.addEventListener("wheel", (event) => {
      if (!state.viewer.open) return;
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0014);
      setZoom(state.viewer.zoom * factor);
    }, { passive: false });
    els.viewerImage.addEventListener("dblclick", () => {
      clearTimeout(state.viewer.imageClickTimer);
      if (state.viewer.zoom > 1.05) resetImageTransform();
      else setZoom(2.5);
    });
    els.viewerImage.addEventListener("click", (event) => {
      const viewer = state.viewer;
      if (!viewer.open || viewer.type === "video") return;
      if (event.detail > 1) {
        clearTimeout(viewer.imageClickTimer);
        return;
      }
      if (Date.now() - viewer.lastSwipeAt < 500) return;
      if (viewer.imageMoved) {
        viewer.imageMoved = false;
        return;
      }
      clearTimeout(viewer.imageClickTimer);
      viewer.imageClickTimer = setTimeout(() => {
        if (state.viewer.open && state.viewer.type !== "video") closeViewer();
      }, 300);
    });
    els.viewerImage.addEventListener("pointerdown", (event) => {
      const viewer = state.viewer;
      viewer.imageMoved = false;
      if (viewer.zoom <= 1 || event.button !== 0) return;
      viewer.dragging = true;
      viewer.dragStart = { x: event.clientX, y: event.clientY, tx: viewer.tx, ty: viewer.ty };
      els.viewerImage.setPointerCapture?.(event.pointerId);
      els.viewerImage.style.cursor = "grabbing";
    });
    els.viewerImage.addEventListener("pointermove", (event) => {
      const viewer = state.viewer;
      if (!viewer.dragging || !viewer.dragStart) return;
      if (Math.abs(event.clientX - viewer.dragStart.x) + Math.abs(event.clientY - viewer.dragStart.y) > 4) {
        viewer.imageMoved = true;
      }
      viewer.tx = viewer.dragStart.tx + (event.clientX - viewer.dragStart.x);
      viewer.ty = viewer.dragStart.ty + (event.clientY - viewer.dragStart.y);
      clampPan();
      applyImageTransform();
    });
    const endDrag = () => {
      const viewer = state.viewer;
      viewer.dragging = false;
      viewer.dragStart = null;
      els.viewerImage.style.cursor = "";
    };
    els.viewerImage.addEventListener("pointerup", endDrag);
    els.viewerImage.addEventListener("pointercancel", endDrag);

    els.viewerZoomOut.addEventListener("click", () => { zoomBy(0.8); showViewerChrome(); });
    els.viewerZoomIn.addEventListener("click", () => { zoomBy(1.25); showViewerChrome(); });
    els.viewerZoomReset.addEventListener("click", () => { resetImageTransform(); showViewerChrome(); });
    els.viewerPicture.addEventListener("click", () => {
      els.picturePanel.hidden = !els.picturePanel.hidden;
      if (!els.picturePanel.hidden) {
        applyPictureFilters();
        showViewerChrome();
      }
    });
    els.pictureClose.addEventListener("click", () => { els.picturePanel.hidden = true; });
    const pictureInputs = [
      [els.picBrightness, (value) => { state.viewer.brightness = value / 100; }],
      [els.picContrast, (value) => { state.viewer.contrast = value / 100; }],
      [els.picSaturation, (value) => { state.viewer.saturation = value / 100; }],
      [els.picSharpen, (value) => { state.viewer.sharpness = value; }],
    ];
    for (const [input, apply] of pictureInputs) {
      input?.addEventListener("input", () => {
        apply(Number(input.value));
        applyPictureFilters();
      });
    }
    els.picInterpolate?.addEventListener("change", () => {
      state.viewer.interpolate = els.picInterpolate.checked;
      applyPictureFilters();
    });
    els.pictureReset?.addEventListener("click", resetPictureControls);

    // Video uses the same zoom / pan model as images.
    els.viewerVideo.addEventListener("pointerdown", (event) => {
      const viewer = state.viewer;
      viewer.videoMoved = false;
      if (viewer.zoom <= 1 || event.button !== 0) return;
      viewer.dragging = true;
      viewer.dragStart = { x: event.clientX, y: event.clientY, tx: viewer.tx, ty: viewer.ty };
      els.viewerVideo.setPointerCapture?.(event.pointerId);
      els.viewerVideo.style.cursor = "grabbing";
    });
    els.viewerVideo.addEventListener("pointermove", (event) => {
      const viewer = state.viewer;
      if (!viewer.dragging || !viewer.dragStart) return;
      if (Math.abs(event.clientX - viewer.dragStart.x) + Math.abs(event.clientY - viewer.dragStart.y) > 4) {
        viewer.videoMoved = true;
      }
      viewer.tx = viewer.dragStart.tx + (event.clientX - viewer.dragStart.x);
      viewer.ty = viewer.dragStart.ty + (event.clientY - viewer.dragStart.y);
      clampPan();
      applyImageTransform();
    });
    const endVideoDrag = () => {
      const viewer = state.viewer;
      viewer.dragging = false;
      viewer.dragStart = null;
      els.viewerVideo.style.cursor = "";
    };
    els.viewerVideo.addEventListener("pointerup", endVideoDrag);
    els.viewerVideo.addEventListener("pointercancel", endVideoDrag);

    // Horizontal swipe: images switch items; a playing video scrubs, a paused
    // video switches. Image pan at >100% keeps priority over this gesture.
    let viewerSwipe = null;
    els.viewerStage.addEventListener("pointerdown", (event) => {
      const viewer = state.viewer;
      if (!viewer.open || event.button !== 0) return;
      if (event.target.closest("button, input, select, textarea, audio, .audio-panel, .transcode-panel")) return;
      if (viewer.zoom > 1.04) return;
      if (viewer.type === "video") {
        const rect = els.viewerVideo.getBoundingClientRect();
        if (event.clientY > rect.bottom - 52) return;
      }
      viewerSwipe = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        startTime: viewer.type === "video" ? els.viewerVideo.currentTime : 0,
        width: Math.max(240, els.viewerStage.getBoundingClientRect().width),
        duration: viewer.type === "video" ? (els.viewerVideo.duration || 60) : 0,
        playing: viewer.type === "video" ? !els.viewerVideo.paused : false,
        moved: false,
      };
    });
    els.viewerStage.addEventListener("pointermove", (event) => {
      if (!viewerSwipe || event.pointerId !== viewerSwipe.pointerId) return;
      const dx = event.clientX - viewerSwipe.x;
      const dy = event.clientY - viewerSwipe.y;
      if (!viewerSwipe.moved) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
        viewerSwipe.moved = true;
      }
      if (state.viewer.type === "video" && viewerSwipe.playing) {
        const span = Math.min(120, viewerSwipe.duration || 60);
        const offset = (dx / viewerSwipe.width) * span;
        els.viewerVideo.currentTime = clamp(viewerSwipe.startTime + offset, 0, viewerSwipe.duration || 0);
        showViewerAction(`${offset >= 0 ? "快进 +" : "快退 −"}${Math.abs(offset).toFixed(0)} 秒`, 600);
      }
    });
    const endSwipe = (event) => {
      if (!viewerSwipe || (event && event.pointerId !== viewerSwipe.pointerId)) return;
      const gesture = viewerSwipe;
      viewerSwipe = null;
      if (!gesture.moved) return;
      state.viewer.lastSwipeAt = Date.now();
      const dx = (event?.clientX ?? gesture.x) - gesture.x;
      if (Math.abs(dx) < 70) return;
      if (state.viewer.type === "image") {
        nextViewer(dx < 0 ? 1 : -1);
        showViewerAction(dx < 0 ? "下一项" : "上一项", 700);
      } else if (gesture.playing) {
        const span = Math.min(120, gesture.duration || 60);
        const offset = (dx / gesture.width) * span;
        showViewerAction(`${offset >= 0 ? "快进 +" : "快退 −"}${Math.abs(offset).toFixed(0)} 秒`, 900);
      } else {
        nextViewer(dx < 0 ? 1 : -1);
        showViewerAction(dx < 0 ? "下一项" : "上一项", 700);
      }
    };
    els.viewerStage.addEventListener("pointerup", endSwipe);
    els.viewerStage.addEventListener("pointercancel", endSwipe);
    window.addEventListener("pointerup", endSwipe);
    window.addEventListener("pointercancel", endSwipe);

    // Two-finger pinch zoom in the viewer (images and video).
    const viewerPointers = new Map();
    let viewerPinch = null;
    const viewerDistance = () => {
      const [a, b] = [...viewerPointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    els.viewerStage.addEventListener("pointerdown", (event) => {
      if (!state.viewer.open || event.pointerType === "mouse") return;
      if (event.target.closest("button, input, select, textarea, audio, .audio-panel, .transcode-panel")) return;
      viewerPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (viewerPointers.size === 2) {
        viewerPinch = { distance: Math.max(1, viewerDistance()), zoom: state.viewer.zoom };
        viewerSwipe = null;
        state.viewer.dragging = false;
        state.viewer.dragStart = null;
        state.viewer.lastSwipeAt = Date.now();
        event.preventDefault();
      }
    }, { passive: false });
    els.viewerStage.addEventListener("pointermove", (event) => {
      if (!viewerPointers.has(event.pointerId) || !viewerPinch) return;
      viewerPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (viewerPointers.size < 2) return;
      event.preventDefault();
      setZoom(viewerPinch.zoom * (viewerDistance() / viewerPinch.distance));
    }, { passive: false });
    const endViewerPinch = (event) => {
      viewerPointers.delete(event.pointerId);
      if (viewerPinch && viewerPointers.size < 2) {
        viewerPinch = null;
        state.viewer.lastSwipeAt = Date.now();
      }
    };
    els.viewerStage.addEventListener("pointerup", endViewerPinch);
    els.viewerStage.addEventListener("pointercancel", endViewerPinch);

    window.addEventListener("resize", () => {
      if (state.viewer.open && state.viewer.type === "image") {
        clampPan();
        applyImageTransform();
      }
    });
    document.addEventListener("fullscreenchange", () => {
      updateViewerFullscreenUI();
    });
    els.viewer.addEventListener("mousemove", () => {
      showViewerChrome();
    });
    els.viewer.addEventListener("pointerdown", () => {
      showViewerChrome();
    });
    els.viewer.addEventListener("pointermove", () => {
      showViewerChrome();
    });
    window.addEventListener("resize", () => {
      if (state.viewMode === "space" && state.root) renderSpaceView();
    });
    els.content.addEventListener("scroll", hideTreemapTooltip, { passive: true });

    // Keyboard shortcuts
    document.addEventListener("keydown", handleKeydown);
    document.addEventListener("keyup", (event) => {
      if (!state.viewer.seekHoldTimer) return;
      if (keyMatches(event, "seekBack") || keyMatches(event, "seekForward")) stopSeekHold(true);
    });
    window.addEventListener("blur", () => stopSeekHold(false));
  }

  // JadeView title-overlay window: drag the topbar with pointer events and
  // move the native HWND through the local host. WebView2 does not implement
  // Electron's -webkit-app-region reliably, so this is the actual fallback.
  function bindWindowDrag() {
    if (document.documentElement.dataset.host !== "jade") return;
    const bar = document.querySelector(".topbar");
    if (!bar) return;
    let drag = null;
    bar.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      if (event.target.closest("button, input, select, textarea, a, .search-box, .segmented, .top-actions, .path-block")) return;
      drag = {
        px: event.screenX,
        py: event.screenY,
        wx: window.screenX,
        wy: window.screenY,
        frame: 0,
      };
      bar.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    });
    bar.addEventListener("pointermove", (event) => {
      if (!drag || drag.frame) return;
      drag.frame = requestAnimationFrame(() => {
        if (!drag) return;
        const x = drag.wx + (event.screenX - drag.px);
        const y = drag.wy + (event.screenY - drag.py);
        drag.frame = 0;
        fetch("/api/window/move", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ x, y }),
        }).catch(() => {});
      });
    });
    const end = () => { drag = null; };
    bar.addEventListener("pointerup", end);
    bar.addEventListener("pointercancel", end);
  }

  function bindDragScroll() {
    const content = els.content;
    let gesture = null;
    let velocity = 0;
    let inertiaFrame = 0;
    let scrollFrame = 0;
    let targetTop = 0;
    let suppressClick = false;

    const stopInertia = () => {
      if (inertiaFrame) cancelAnimationFrame(inertiaFrame);
      inertiaFrame = 0;
    };
    const stopScrollFrame = () => {
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      scrollFrame = 0;
    };

    content.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      if (event.target.closest("button, a, input, select, textarea, label, .scope-bar, .scan-strip, .load-sentinel")) return;
      const rect = content.getBoundingClientRect();
      if (event.clientX > rect.right - 16) return;
      if (content.scrollHeight <= content.clientHeight + 2) return;
      stopInertia();
      stopScrollFrame();
      gesture = {
        pointerId: event.pointerId,
        startY: event.clientY,
        startTop: content.scrollTop,
        lastY: event.clientY,
        lastTime: performance.now(),
        moved: false,
        captured: false,
      };
      velocity = 0;
      targetTop = content.scrollTop;
    });

    content.addEventListener("pointermove", (event) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      const dy = event.clientY - gesture.startY;
      if (!gesture.moved) {
        if (Math.abs(dy) < 5) return;
        gesture.moved = true;
        suppressClick = true;
        content.classList.add("dragging");
        // Capture only after the gesture is clearly a drag, so a simple click
        // still reaches the card and opens the media with one click.
        try {
          content.setPointerCapture(event.pointerId);
          gesture.captured = true;
        } catch { /* ignore */ }
      }
      event.preventDefault();
      targetTop = gesture.startTop - dy;
      if (!scrollFrame) {
        scrollFrame = requestAnimationFrame(() => {
          scrollFrame = 0;
          content.scrollTop = targetTop;
        });
      }
      const now = performance.now();
      const elapsed = Math.max(1, now - gesture.lastTime);
      velocity = (event.clientY - gesture.lastY) / elapsed;
      gesture.lastY = event.clientY;
      gesture.lastTime = now;
    });

    const endDrag = (event) => {
      if (!gesture || (event && event.pointerId !== gesture.pointerId)) return;
      const moved = gesture.moved;
      const captured = gesture.captured;
      content.classList.remove("dragging");
      if (captured) {
        try { content.releasePointerCapture(gesture.pointerId); } catch { /* ignore */ }
      }
      gesture = null;
      if (!moved) return;
      // Clear the click guard even if the browser does not emit a click.
      setTimeout(() => { suppressClick = false; }, 260);
      if (Math.abs(velocity) < 0.035) return;
      let v = velocity;
      const step = () => {
        v *= 0.95;
        content.scrollTop -= v * 16;
        if (Math.abs(v) > 0.012) {
          inertiaFrame = requestAnimationFrame(step);
        } else {
          inertiaFrame = 0;
        }
      };
      inertiaFrame = requestAnimationFrame(step);
    };
    content.addEventListener("pointerup", endDrag);
    content.addEventListener("pointercancel", endDrag);

    content.addEventListener("click", (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }, true);

    content.addEventListener("dragstart", (event) => {
      if (event.target.closest("img, .card, .folder-card")) event.preventDefault();
    });
  }

  function isTextInput(target) {
    return target instanceof HTMLElement && (
      target.tagName === "INPUT" || target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" || target.isContentEditable
    );
  }

  function handleKeydown(event) {
    const key = event.key;
    const target = event.target;
    const viewer = state.viewer;
    const pathDialogOpen = !els.pathDialog.hidden;
    const helpDialogOpen = !els.helpDialog.hidden;
    const settingsDialogOpen = !els.settingsDialog.hidden;
    const controlDialogOpen = !els.controlDialog.hidden;

    if (key === "Escape") {
      if (state.viewer.nativeFullscreen) {
        setNativeFullscreen(false);
        return;
      }
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
        return;
      }
      if (pathDialogOpen) { closeDialog(els.pathDialog); return; }
      if (helpDialogOpen) { closeDialog(els.helpDialog); return; }
      if (settingsDialogOpen) { closeDialog(els.settingsDialog); return; }
      if (controlDialogOpen) { closeDialog(els.controlDialog); return; }
      if (!els.picturePanel.hidden) { els.picturePanel.hidden = true; return; }
      if (viewer.open) { closeViewer(); return; }
      if (document.body.classList.contains("sidebar-open")) { closeSidebar(); return; }
    }

    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "o") {
      event.preventDefault();
      openPathDialog();
      return;
    }

    if (isTextInput(target)) return;
    if (pathDialogOpen || helpDialogOpen || settingsDialogOpen || controlDialogOpen) return;

    if (key === "/") {
      event.preventDefault();
      if (document.body.classList.contains("search-expanded") || window.innerWidth <= 820) {
        document.body.classList.add("search-expanded");
      }
      els.searchInput.focus();
      els.searchInput.select();
      return;
    }
    if (key === "F5") {
      event.preventDefault();
      if (state.root) scanFolder(state.root);
      return;
    }
    if (key === "?" || (event.shiftKey && key === "/")) {
      event.preventDefault();
      openHelpDialog();
      return;
    }
    if (!viewer.open && !event.ctrlKey && !event.metaKey && !event.altKey && key.toLowerCase() === "g") {
      const order = ["compact", "standard", "cinema"];
      applyDensity(order[(order.indexOf(state.density) + 1) % order.length]);
      return;
    }

    if (!viewer.open) return;
    const isVideo = viewer.type === "video";
    const isAudio = viewer.type === "audio";

    if (key === "PageUp" || key === "PageDown") {
      event.preventDefault();
      nextViewer(key === "PageDown" ? 1 : -1);
      return;
    }
    if (keyMatches(event, "prev")) {
      if (event.repeat) return;
      event.preventDefault();
      nextViewer(-1);
      showViewerAction("上一项", 700);
      return;
    }
    if (keyMatches(event, "next")) {
      if (event.repeat) return;
      event.preventDefault();
      nextViewer(1);
      showViewerAction("下一项", 700);
      return;
    }
    if (isVideo && keyMatches(event, "seekBack")) {
      event.preventDefault();
      if (!event.repeat) startSeekHold(-1);
      return;
    }
    if (isVideo && keyMatches(event, "seekForward")) {
      event.preventDefault();
      if (!event.repeat) startSeekHold(1);
      return;
    }
    if (isAudio && (keyMatches(event, "seekBack") || keyMatches(event, "seekForward"))) {
      event.preventDefault();
      if (event.repeat) return;
      const delta = keyMatches(event, "seekForward") ? 10 : -10;
      els.viewerAudio.currentTime = clamp(els.viewerAudio.currentTime + delta, 0, els.viewerAudio.duration || 0);
      showViewerAction(`${delta > 0 ? "快进" : "快退"} 10 秒`, 700);
      return;
    }
    if (keyMatches(event, "playPause")) {
      if (event.repeat) return;
      // Native <video>/<audio> controls already handle Space when focused.
      // Handling it here too caused a double toggle (net no-op).
      const active = document.activeElement;
      if (active === els.viewerAudio) return;
      if (els.viewerVideo.controls && (active === els.viewerVideo || event.target?.closest?.("video"))) return;
      event.preventDefault();
      if (isAudio) {
        if (els.viewerAudio.paused) {
          els.viewerAudio.play().catch(() => {});
          showViewerAction("播放", 700);
        } else {
          els.viewerAudio.pause();
          showViewerAction("暂停", 700);
        }
        return;
      }
      if (!isVideo) return;
      if (els.viewerVideo.paused) {
        els.viewerVideo.play().catch(() => {});
        showViewerAction("播放", 700);
      } else {
        els.viewerVideo.pause();
        showViewerAction("暂停", 700);
      }
      return;
    }
    if (keyMatches(event, "volumeUp") || keyMatches(event, "volumeDown")) {
      if (!isVideo && !isAudio) return;
      event.preventDefault();
      const delta = keyMatches(event, "volumeUp") ? 0.08 : -0.08;
      const media = isAudio ? els.viewerAudio : els.viewerVideo;
      media.volume = clamp(media.volume + delta, 0, 1);
      if (media.volume > 0) media.muted = false;
      showViewerAction(`音量 ${Math.round(media.volume * 100)}%`, 700);
      return;
    }
    if (keyMatches(event, "speedUp") || keyMatches(event, "speedDown")) {
      if (!isVideo) return;
      event.preventDefault();
      adjustSpeed(keyMatches(event, "speedUp") ? 1 : -1);
      showViewerAction(`倍速 ${formatSpeed(state.speed)}×`, 900);
      return;
    }
    if (keyMatches(event, "brightnessUp") || keyMatches(event, "brightnessDown")) {
      event.preventDefault();
      adjustViewerBrightness(keyMatches(event, "brightnessUp") ? 0.08 : -0.08);
      return;
    }
    if (keyMatches(event, "fullscreen")) {
      event.preventDefault();
      toggleViewerFullscreen();
      return;
    }
    if (keyMatches(event, "slideshow")) {
      event.preventDefault();
      toggleSlideshow();
      return;
    }
    if (isVideo && (key.toLowerCase() === "j" || key.toLowerCase() === "l")) {
      event.preventDefault();
      const delta = key.toLowerCase() === "l" ? 10 : -10;
      els.viewerVideo.currentTime = clamp(els.viewerVideo.currentTime + delta, 0, els.viewerVideo.duration || 0);
      return;
    }
    if (!isVideo && key.toLowerCase() === "r") {
      event.preventDefault();
      viewer.rotate = (viewer.rotate + 90) % 360;
      applyImageTransform();
      return;
    }
    if (!isVideo && (key === "0")) {
      event.preventDefault();
      resetImageTransform();
      return;
    }
    if (!isVideo && (key === "+" || key === "=")) {
      event.preventDefault();
      zoomBy(1.25);
      return;
    }
    if (!isVideo && (key === "-" || key === "_")) {
      event.preventDefault();
      zoomBy(0.8);
      return;
    }
  }

  async function markNativeWindow() {
    if (new URLSearchParams(location.search).get("native") === "1") {
      document.documentElement.dataset.native = "true";
      document.documentElement.dataset.nativeTransparent = "true";
      return;
    }
    const api = window.pywebview?.api;
    if (!api?.native_info) return;
    try {
      const info = await api.native_info();
      if (info?.native) {
        document.documentElement.dataset.native = "true";
        if (info.transparent) document.documentElement.dataset.nativeTransparent = "true";
      }
    } catch { /* browser mode */ }
  }

  async function boot() {
    initPreferences();
    bindEvents();
    bindWindowDrag();
    markNativeWindow();
    window.addEventListener("pywebviewready", markNativeWindow, { once: true });
    window.setTimeout(markNativeWindow, 700);
    window.setTimeout(markNativeWindow, 1800);
    updatePathDisplay();

    try {
      const [initial, shortcuts] = await Promise.all([
        api("/api/initial"),
        api("/api/shortcuts").catch(() => ({ shortcuts: [] })),
      ]);
      state.initial = initial;
      state.libraryVersion = Number(initial.library?.version) || 0;
      document.documentElement.style.setProperty("--glass-strength", String(100 - (state.windowOpacity || 75)) + "%");
      state.syncEnabled = initial.library?.syncEnabled !== false;
      if (els.syncToggle) els.syncToggle.checked = state.syncEnabled;
      if (document.documentElement.dataset.host === "jade") {
        applyNativeAppearance(false);
      }
      if (/Android/i.test(navigator.userAgent)) document.body.classList.add("android-client");
      state.shortcuts = shortcuts.shortcuts || [];
      renderShortcuts();
      renderDialogRecents();
      const versionText = `v${initial.version || "1.0.0"}`;
      if (els.versionLabel) els.versionLabel.textContent = versionText;
      if (els.versionBadge) els.versionBadge.textContent = versionText;
      if (els.settingsVersion) els.settingsVersion.textContent = versionText;
      if (initial.samples) {
        els.welcomeSamples.hidden = false;
        els.welcomeSamples.title = initial.samples;
      }
      updateEngineUI();
      if (readStorage("lumishelf.adminNotice.v1", "0") !== "1") openDialog(els.adminNoticeDialog);
    } catch (error) {
      toast("无法连接本地服务，请确认程序仍在运行", "error", 5000);
    }

    const urlDir = new URL(window.location.href).searchParams.get("dir");
    const lanClient = Boolean(state.initial?.lan);
    if (lanClient) document.body.classList.add("lan-client");
    if (lanClient) restoreControlSession();
    updateControlUI();
    if (!lanClient) loadLanStatus();
    pollLibraryState();
    pollControlNotice();
    const lanRoot = lanClient ? (state.initial?.lastRoot || "") : "";
    const lastRoot = readStorage(STORAGE.lastRoot, "");
    const target = urlDir || lanRoot || lastRoot;
    state.booted = true;
    if (target) {
      scanFolder(target);
    } else {
      updateStatus(
        lanClient ? "电脑端还没有共享媒体目录" : "",
        lanClient ? "请先在电脑上打开一个媒体文件夹" : ""
      );
      if (!state.initial?.ffmpeg) updateEngineUI();
    }
  }

  boot();
})();




