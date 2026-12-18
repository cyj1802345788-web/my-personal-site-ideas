// Drawly - Super Advanced Screen & Page Annotator
// GPU-Composited Native SVG Vector Engine: 0ms Latency, 100% Locked Attachment to Page & Slides
// LIVE FILE: 1.js | BUILD: 2026-09-26-fix10

(() => {
  if (window.__DRAWFLOW_PRO_INITIALIZED__) {
    const existingHost = document.getElementById('drawflow-overlay-root');
    if (existingHost && !existingHost.hasAttribute('data-df-dead') && existingHost.isConnected) {
      return;
    }
  }

  const EXT_ID = (() => {
    try {
      return (typeof chrome !== 'undefined' && chrome?.runtime?.id) ? chrome.runtime.id : 'local';
    } catch (_) {
      return 'local';
    }
  })();
  const SS_OPEN_KEY = `__drawflow_toolbar_open_${EXT_ID}__`;
  const SS_STATE_KEY = `__drawflow_session_state_${EXT_ID}__`;

  function checkSessionOpenFlag() {
    try {
      if (sessionStorage.getItem(SS_OPEN_KEY) === '1') return true;
      if (sessionStorage.getItem('__drawflow_toolbar_open__') === '1') return true;
      if (sessionStorage.getItem('drawly_active') === '1') return true;
    } catch (_) {}
    return false;
  }

  function setSessionOpenFlag(isOpen) {
    const val = isOpen ? '1' : '0';
    try { sessionStorage.setItem(SS_OPEN_KEY, val); } catch (_) {}
    try { sessionStorage.setItem('__drawflow_toolbar_open__', val); } catch (_) {}
    try { sessionStorage.setItem('drawly_active', val); } catch (_) {}
  }

  const i18n = (key, fallback) => {
    try {
      if (typeof chrome !== 'undefined' && chrome?.i18n?.getMessage) {
        const msg = chrome.i18n.getMessage(key);
        if (msg) return msg;
      }
    } catch (_) {}
    return fallback;
  };

  // Preserve current session state before deactivating any old root
  let preservedOpen = null;
  let preservedState = null;
  try {
    const rawOpen = checkSessionOpenFlag();
    preservedOpen = rawOpen ? '1' : null;
    preservedState = sessionStorage.getItem(SS_STATE_KEY) || sessionStorage.getItem('__drawflow_session_state__');
  } catch (_) {}

  try {
    window.__DRAWFLOW_FILE = '1.js';
    window.__DRAWFLOW_BUILD = '2026-09-26-fix10';
  } catch (_) {}
  try {
    document.dispatchEvent(new CustomEvent('__DRAWFLOW_TEARDOWN__'));
  } catch (_) {}

  try {
    if (typeof window.__DRAWFLOW_CLEANUP__ === 'function') {
      window.__DRAWFLOW_CLEANUP__();
    }
    document.querySelectorAll('#drawflow-overlay-root').forEach(oldRoot => {
      try {
        oldRoot.setAttribute('data-df-dead', '1');
        oldRoot.remove();
      } catch (_) {}
    });
    // Restore preserved session state for THIS extension cleanly
    try {
      if (preservedOpen === '1') {
        setSessionOpenFlag(true);
      }
      if (preservedState) {
        sessionStorage.setItem(SS_STATE_KEY, preservedState);
      }
    } catch (_) {}
    const oldStyle = document.getElementById('drawflow-svg-global-styles');
    if (oldStyle) oldStyle.remove();
    const oldLaser = document.getElementById('drawflow-laser-canvas');
    if (oldLaser) oldLaser.remove();
    const oldLaser2 = document.getElementById('df-laser-canvas');
    if (oldLaser2) oldLaser2.remove();
    document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg').forEach(l => {
      l.style.clipPath = '';
    });
  } catch (_) {}

  const INSTANCE_ID = 'df_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
  window.__DRAWFLOW_INSTANCE_ID__ = INSTANCE_ID;
  window.__DRAWFLOW_PRO_INITIALIZED__ = true;
  try {
    document.documentElement.setAttribute('data-drawflow-instance', INSTANCE_ID);
  } catch (_) {}

  const instanceAbortController = new AbortController();
  const instanceSignal = instanceAbortController.signal;

  let isContextInvalidated = false;

  function cleanupInstance() {
    if (isContextInvalidated) return;
    isContextInvalidated = true;
    try {
      instanceAbortController.abort();
    } catch (_) {}
    try {
      state.active = false;
      state.tool = 'cursor';
      isDrawing = false;
      currentElement = null;
      if (laserAnimId) {
        cancelAnimationFrame(laserAnimId);
        laserAnimId = null;
      }
      if (typeof dfPersistObserver !== 'undefined' && dfPersistObserver) {
        dfPersistObserver.disconnect();
      }
      if (typeof host !== 'undefined' && host) {
        host.setAttribute('data-df-dead', '1');
        if (host.isConnected) host.remove();
      }
      if (laserCanvas && laserCanvas.isConnected) {
        laserCanvas.remove();
      }
      if (document.documentElement.getAttribute('data-drawflow-instance') === INSTANCE_ID) {
        document.documentElement.style.cursor = '';
        document.documentElement.classList.remove(
          'df-draw-active', 'df-draw-eraser', 'df-draw-text',
          'df-draw-vanishing', 'df-draw-highlighter', 'df-draw-star', 'df-draw-laser'
        );
      }
    } catch (_) {}
  }

  window.__DRAWFLOW_CLEANUP__ = cleanupInstance;
  document.addEventListener('__DRAWFLOW_TEARDOWN__', cleanupInstance, { signal: instanceSignal });

  let lastValidCheckTime = 0;

  function checkValidOrCleanup() {
    if (isContextInvalidated) return false;
    try {
      if (!chrome?.runtime?.id) {
        cleanupInstance();
        return false;
      }
    } catch (_) {
      cleanupInstance();
      return false;
    }
    if (window.__DRAWFLOW_INSTANCE_ID__ && window.__DRAWFLOW_INSTANCE_ID__ !== INSTANCE_ID) {
      cleanupInstance();
      return false;
    }
    const now = performance.now();
    if (now - lastValidCheckTime < 1500) {
      return true;
    }
    lastValidCheckTime = now;

    try {
      if (document.documentElement && document.documentElement.getAttribute('data-drawflow-instance') !== INSTANCE_ID) {
        document.documentElement.setAttribute('data-drawflow-instance', INSTANCE_ID);
      }
    } catch (_) {}

    if (typeof host !== 'undefined' && host && (document.body || document.documentElement)) {
      const bestParent = document.body || document.documentElement;
      if (!host.isConnected || host.parentElement !== bestParent) {
        try {
          bestParent.appendChild(host);
        } catch (_) {}
      }
    }

    return true;
  }

  function dfIsLiveContext() {
    try {
      return !isContextInvalidated && !!chrome?.runtime?.id;
    } catch (_) {}
    return false;
  }
  function dfRequireLiveContext() {
    return dfIsLiveContext();
  }

  // --- STATE ---
  const state = {
    active: false,
    tool: 'cursor', // 'pen' | 'highlighter' | 'vanishing' | 'eraser' | 'rect' | 'rounded-rect' | 'circle' | 'triangle' | 'arrow' | 'double-arrow' | 'line' | 'diamond' | 'stamp' | 'star' | 'text' | 'laser' | 'cursor'
    drawSubTool: 'pen', // 'pen' | 'vanishing'
    currentShapeTool: 'rect', // Active shape in unified shape menu
    stampType: 'heart', // 'heart' | 'check' | 'cross' | 'star' | 'fire' | 'target' | 'thumbsUp' | 'thumbsDown' | 'flag' | 'question' | 'warning' | 'clown'
    stampSize: 'M', // 'S' | 'M' | 'L'
    stampSizePx: 34,
    color: '#FF3B30', // Local preferred default: Vibrant Red
    width: 2,
    opacity: 1,
    fillShape: false,
    highlighterColor: '#FFE600',
    highlighterWidth: 28,
    highlighterMode: 'freehand', // 'freehand' | 'line'
    textFontSize: 18,
    textBgMode: 'clean',
    textWeight: '600',
    textFontKey: 'sans',
    textFontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    spotlightActive: false,
    spotlightRadius: 150,
    spotlightDim: 0.78,
    spotlightMode: 'circle', // 'circle' | 'ruler' | 'frame'
    spotlightX: window.innerWidth / 2,
    spotlightY: window.innerHeight / 2,
    laserColor: '#10b981',
    laserTheme: 'emerald', // 'emerald' | 'ruby' | 'sapphire' | 'solar' | 'sync'
    laserStyle: 'stream', // 'stream' | 'stardust' | 'plasma'
    laserTrailDuration: 850,
    laserDotSize: 4,
    laserBeamWidth: 4,
    laserSparksEnabled: true,
    eraserMode: 'stroke',
    eraserRadius: 22,
    screenshotFormat: 'png', // 'png' (best quality) | 'jpeg' (fast share, chhoti file)
    polygonSides: 6, // Default regular polygon sides (3 to 16, default hexagon)
    isVisible: true,
    theme: 'light',
    undoStack: [],
    redoStack: []
  };

  // Local preferred defaults: reapplied whenever the toolbar is opened.
  // Temporary changes remain usable until the next activation.
  const DF_PREFERRED_DEFAULTS = Object.freeze({
    color: '#FF3B30',
    width: 2,
    drawSubTool: 'pen',
    tool: 'pen',
    isVertical: true
  });

  const LASER_THEMES = {
    emerald:  { name: 'Emerald',  color: '#10b981', glow: '#34d399', core: '#ffffff' },
    ruby:     { name: 'Ruby',     color: '#ef4444', glow: '#f87171', core: '#ffffff' },
    sapphire: { name: 'Sapphire', color: '#06b6d4', glow: '#38bdf8', core: '#ffffff' },
    solar:    { name: 'Solar',    color: '#f59e0b', glow: '#fbbf24', core: '#ffffff' },
    sync:     { name: 'Toolbar',  color: 'sync',    glow: 'sync',    core: '#ffffff' }
  };

  // --- FREEFORM / POINT-TO-POINT POLYGON STATE ---
  let freeformPolyState = {
    active: false,
    points: [],
    element: null,
    guideLine: null,
    startMarker: null,
    vertexMarkers: [],
    container: null,
    layer: null,
    target: null,
    donePillEl: null
  };

  let isDrawing = false;
  let currentElement = null;
  let currentSvgLayer = null;
  let currentPoints = [];
  let currentStart = null;
  let activeHighlighterAutoHeight = 28;
  let lastStarCoord = null;
  let starCountInTrail = 0;
  let lastStarClickTime = 0;
  let lastClickedStarCoord = null;
  let pendingStarClickTimer = null;
  let isSlashingStars = false;
  let slashedStarsThisDrag = [];
  let slashPoints = [];
  let slashPathEl = null;
  let currentContainer = null;
  let laserHoverPos = null;
  let laserRibbonPoints = [];
  let laserSparks = [];
  let laserShockwaves = [];
  let laserCanvas = null;
  let laserCtx = null;
  let laserAnimId = null;
  let isDraggingToolbar = false;
  let isDraggingSlider = false;
  let toolbarOffset = { x: 0, y: 0 };
  let lastClientX = window.innerWidth / 2;
  let lastClientY = window.innerHeight / 2;
  let wheelScrollTimeout = null;
  let lastHeaderSyncTime = 0;
  let lastActiveScrollContainer = null;
  let activeStrokeMetrics = null;
  let lastInteractTarget = null;
  let lastInteractX = -999;
  let lastInteractY = -999;

  const TOOL_DOC_CLASSES = [
    'df-draw-active', 'df-draw-eraser', 'df-draw-text',
    'df-draw-vanishing', 'df-draw-highlighter', 'df-draw-star', 'df-draw-laser'
  ];

  const SCROLL_CONTAINER_IGNORED_TAGS = new Set([
    'ul', 'ol', 'dl', 'li', 'dt', 'dd',
    'table', 'tbody', 'thead', 'tfoot', 'tr', 'td', 'th',
    'p', 'blockquote', 'pre', 'code', 'figure', 'figcaption',
    'aside', 'nav', 'header', 'footer', 'form', 'fieldset', 'details', 'summary',
    'span', 'a', 'button', 'label', 'select', 'textarea', 'input', 'img', 'svg', 'path', 'canvas'
  ]);

  const NON_TYPING_INPUT_TYPES = new Set([
    'checkbox', 'radio', 'button', 'submit', 'reset', 'hidden', 'range', 'file', 'image', 'color'
  ]);

  const DF_PERSIST_MAX_ITEMS = 200;
  const DF_PERSIST_MAX_BYTES = 400 * 1024;
  const DF_PERSIST_MAX_PAGES = 20;
  const DF_PERSIST_DEBOUNCE_MS = 800;
  const DF_PERSIST_ENABLED = true;
  const DF_PERSIST_AUTO_SAVE = false;
  const DF_PERSIST_INDEX_KEY = 'df_notes_index';
  let dfPersistTimer = null;
  let dfPersistIsRestoring = false;
  const dfPersistObserved = new WeakSet();

  // --- NATIVE PDF DETECTION ---
  // Only true for browser's internal PDF plugin tabs (e.g. file:///.../doc.pdf in Edge/Chrome)
  // NEVER true for web applications (Physics Wallah, Google Slides, web PDF viewers)
  function checkIsNativePdf() {
    if (document.contentType === 'application/pdf') return true;
    const embed = document.querySelector('embed[type="application/pdf"]');
    if (embed && (!document.body || document.body.children.length <= 3)) {
      return true;
    }
    return false;
  }

  function getDrawingTarget(svgLayer) {
    return svgLayer;
  }

  // --- SVG ICONS (Apple SF-Symbols Style) ---
  const ICONS = {
    drag: `<svg width="13" height="19" viewBox="0 0 13 19" fill="currentColor"><circle cx="3.5" cy="3.5" r="1.75"/><circle cx="9.5" cy="3.5" r="1.75"/><circle cx="3.5" cy="9.5" r="1.75"/><circle cx="9.5" cy="9.5" r="1.75"/><circle cx="3.5" cy="15.5" r="1.75"/><circle cx="9.5" cy="15.5" r="1.75"/></svg>`,
    brand: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" class="df-brand-icon-svg"><rect class="df-brand-card-bg" x="1.5" y="3.6" width="15.8" height="17.2" rx="3.2" fill="#EEF4FF" stroke="#AFCBF8" stroke-width="1.1"/><path class="df-brand-card-header" d="M1.5 6.8C1.5 5.03 2.93 3.6 4.7 3.6H14.1C15.87 3.6 17.3 5.03 17.3 6.8V8.3H1.5V6.8Z" fill="#1A6ADD"/><circle cx="4.3" cy="5.95" r="1.0" fill="#FF5A52"/><circle cx="7.0" cy="5.95" r="1.0" fill="#FFBE0A"/><circle cx="9.7" cy="5.95" r="1.0" fill="#28C868"/><rect class="df-brand-line" x="3.9" y="10.2" width="8.6" height="1.4" rx="0.7" fill="#B8C4DE"/><rect class="df-brand-line" x="3.9" y="12.5" width="7.0" height="1.4" rx="0.7" fill="#B8C4DE"/><rect class="df-brand-hl-line" x="3.6" y="14.7" width="9.2" height="1.7" rx="0.85" fill="#FFD400"/><rect class="df-brand-line" x="3.9" y="17.2" width="10.2" height="1.35" rx="0.67" fill="#B8C4DE"/><g transform="translate(15.8, 9.6) rotate(36)"><polygon points="-1.05,5.0 1.05,5.0 0.65,7.0 -0.85,6.6" fill="#FFD000"/><polygon class="df-brand-pen-nozzle" points="-2.0,2.2 2.0,2.2 1.05,5.0 -1.05,5.0" fill="#1E2D45"/><rect x="-2.4" y="-5.0" width="1.65" height="7.2" rx="0.35" fill="#FFD200"/><rect x="-0.85" y="-5.0" width="1.7" height="7.2" fill="#FFAE00"/><rect x="0.75" y="-5.0" width="1.65" height="7.2" rx="0.35" fill="#FF9000"/><path class="df-brand-pen-cap" d="M-2.4 -5.0H2.4L2.0 -7.3C1.8 -8.0 1.1 -8.5 0 -8.5C-1.1 -8.5 -1.8 -8.0 -2.0 -7.3L-2.4 -5.0Z" fill="#1C2B42"/></g><line x1="18.8" y1="12.8" x2="21.4" y2="11.2" stroke="#FFB300" stroke-width="1.5" stroke-linecap="round"/><line x1="19.1" y1="14.8" x2="21.9" y2="14.4" stroke="#FFB300" stroke-width="1.5" stroke-linecap="round"/></svg>`,
    cursor: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 3 7 18 3-7 7-3L3 3z"/><path d="m13 13 6 6"/></svg>`,
    pen: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(0, 0.75)"><path d="M5 3v5h14V3"/><path d="M5 8.5h14"/><path d="M5 8.5l6 9h2l6-9"/><path d="M11 17.5v2a1 1 0 0 0 2 0v-2"/></g></svg>`,
    highlighter: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3v5h14V3"/><path d="M5 8.5h14"/><path d="M6.5 8.5l1.5 3.5h8l1.5-3.5"/><path d="M8 12v8l8-5v-3"/></svg>`,
    vanishing: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" class="df-quill-pen-svg" xmlns="http://www.w3.org/2000/svg"><path class="df-quill-feather" d="M20.58 1.2L21.1 1.2L21.36 1.51L21.46 1.92L21.46 2.49L21.41 2.54L21.36 3.16L21.15 3.83L20.89 4.34L20.38 5.07L19.4 6.15L18.47 6.92L18.57 6.97L19.14 6.66L19.29 6.61L19.29 6.66L17.44 8.21L15.27 9.81L15.12 9.96L15.17 10.02L15.33 10.02L15.84 9.81L15.48 10.07L13.62 11.15L13.37 11.36L11.3 12.49L10.89 12.64L10.79 12.75L9.09 13.42L8.57 13.47L7.75 14.35L7.18 15.07L7.39 15.27L7.9 15.43L7.95 15.53L7.13 16.97L6.46 16.97L6.15 16.87L5.84 16.72L5.68 16.51L5.58 16.51L5.17 16.1L5.27 16.05L5.22 16.0L6.46 14.5L6.82 14.91L6.97 15.02L7.08 14.96L7.49 14.09L8.16 13.16L8.16 12.8L8.31 12.28L8.88 11.2L9.6 10.17L11.15 8.31L11.1 8.47L11.15 8.73L12.34 7.39L14.04 5.68L16.87 3.16L16.2 4.34L16.25 4.45L16.87 3.78L17.54 3.26L19.86 1.61L20.53 1.25Z" fill="currentColor"/><path class="df-quill-collar" d="M5.01 16.05L5.22 16.05L5.12 16.1L5.58 16.56L5.68 16.56L5.84 16.77L6.15 16.92L6.41 16.97L6.51 17.08L7.03 17.13L7.03 17.34L7.08 17.39L7.03 17.75L6.82 17.85L6.66 17.8L6.61 17.85L6.66 17.9L5.94 18.01L5.89 17.9L5.74 17.9L5.58 17.75L5.48 17.75L4.91 17.34L4.76 17.13L4.71 16.97L4.65 16.92L4.55 16.92L4.55 16.36L4.6 16.46L4.76 16.25L4.65 16.2L4.86 16.1L4.96 16.1Z" fill="currentColor" fill-opacity="0.75"/><path class="df-quill-nib" d="M4.6 16.97L4.65 16.97L4.71 17.13L4.91 17.39L5.48 17.8L5.58 17.8L5.74 17.95L5.89 17.95L5.89 18.01L5.68 18.26L5.68 18.37L5.53 18.62L5.48 18.88L5.32 19.14L5.32 19.24L5.07 19.76L5.07 19.86L4.96 20.02L4.96 20.12L4.86 20.27L4.81 20.48L4.65 20.58L4.4 20.63L3.83 20.89L3.26 21.31L2.9 21.67L2.85 21.67L2.75 21.82L2.69 21.82L2.75 21.67L3.0 21.36L3.67 20.33L3.73 20.27L3.88 20.27L4.14 19.96L4.09 19.71L3.88 19.55L3.67 19.55L3.57 19.6L3.42 19.81L3.47 20.22L2.54 21.82L2.59 21.56L2.64 21.51L2.64 21.36L2.69 21.31L2.69 21.15L2.75 21.1L2.75 20.89L2.8 20.84L2.8 19.76L2.75 19.71L2.75 19.55L3.73 18.21L4.6 17.18L4.6 17.03Z" fill="currentColor"/><path class="df-quill-ink" d="M18.93 21.15L19.45 21.15L18.78 21.2L18.47 21.31L18.52 21.36L19.04 21.31L19.04 21.36L18.52 21.36L18.32 21.46L17.95 21.46L17.44 21.56L17.18 21.82L16.0 22.34L15.17 22.59L14.24 22.7L14.19 22.75L12.95 22.75L12.85 22.7L12.75 22.8L12.64 22.8L11.05 22.18L10.63 22.08L10.27 22.08L7.85 21.56L6.61 21.56L6.1 21.72L5.74 21.87L5.38 22.13L4.86 22.28L4.09 22.28L3.57 22.13L2.9 22.03L3.37 22.03L3.42 22.08L4.24 22.13L4.29 22.18L4.86 22.13L5.32 21.92L5.84 21.56L6.51 21.31L7.08 21.25L7.13 21.2L8.0 21.2L8.06 21.25L8.57 21.25L8.62 21.31L8.98 21.31L9.76 21.46L10.89 21.51L11.97 21.77L12.34 21.92L13.31 22.13L14.5 22.18L14.55 22.13L14.96 22.13L15.43 22.03L17.34 21.31L18.88 21.2Z" fill="currentColor"/></svg>`,
    eraser: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" class="df-eraser-toolbar-svg"><g transform="translate(11.8, 11) rotate(42)"><path class="df-eraser-sleeve" d="M -4.2,-0.4 L -4.2,-6.3 A 2.2 2.2 0 0 1 -2,-8.5 L 2,-8.5 A 2.2 2.2 0 0 1 4.2,-6.3 L 4.2,-0.4 Z" fill="currentColor" fill-opacity="0.18"/><path class="df-eraser-band" d="M -4.2,-0.4 H 4.2 V 1.8 H -4.2 Z" fill="currentColor" fill-opacity="0.45"/><path class="df-eraser-rubber" d="M -4.2,1.8 L 4.2,1.8 L 4.2,6.3 A 2.2 2.2 0 0 1 2,8.5 L -2,8.5 A 2.2 2.2 0 0 1 -4.2,6.3 Z" fill="currentColor" fill-opacity="0.18"/><path class="df-eraser-outline" d="M -4.2,-6.3 A 2.2 2.2 0 0 1 -2,-8.5 L 2,-8.5 A 2.2 2.2 0 0 1 4.2,-6.3 L 4.2,6.3 A 2.2 2.2 0 0 1 2,8.5 L -2,8.5 A 2.2 2.2 0 0 1 -4.2,6.3 Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><line class="df-eraser-seam1" x1="-4.2" y1="-0.4" x2="4.2" y2="-0.4" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.5"/><line class="df-eraser-seam2" x1="-4.2" y1="1.8" x2="4.2" y2="1.8" stroke="currentColor" stroke-width="1.2" stroke-opacity="0.5"/></g><line class="df-eraser-wipe" x1="10" y1="19.5" x2="20.5" y2="19.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
    chevron: `<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
    shapes: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" class="df-shapes-main-svg"><g class="df-sh-outline" stroke="currentColor" stroke-width="2.05" fill="none" stroke-linejoin="miter" stroke-miterlimit="6"><polygon points="6.3,2.5 2.0,10.4 10.6,10.4"/><circle cx="17.5" cy="6.4" r="4.1"/><polygon points="3.9,13.7 8.7,13.7 11.1,17.7 8.7,21.7 3.9,21.7 1.5,17.7"/><rect x="13.4" y="13.5" width="8.2" height="8.2"/></g><g class="df-sh-colorful" stroke="none"><polygon points="6.3,1.5 1.1,11.1 11.5,11.1" fill="#FF004F"/><polygon points="6.3,1.5 11.5,11.1 6.3,11.1" fill="#D1003F"/><circle cx="17.5" cy="6.3" r="4.7" fill="#FFDD2B"/><path d="M17.5 1.6A4.7 4.7 0 0 1 17.5 11.0Z" fill="#FFB800"/><polygon points="3.7,13.1 8.9,13.1 11.5,17.6 8.9,22.1 3.7,22.1 1.1,17.6" fill="#00D2E6"/><polygon points="6.3,13.1 8.9,13.1 11.5,17.6 8.9,22.1 6.3,22.1" fill="#00A2E8"/><rect x="13.0" y="13.1" width="9.0" height="9.0" fill="#47DF66"/><rect x="17.5" y="13.1" width="4.5" height="9.0" fill="#1EC866"/></g></svg>`,
    rect: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/></svg>`,
    roundedRect: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="6"/></svg>`,
    circle: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/></svg>`,
    triangle: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20Z"/></svg>`,
    arrow: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5"/><path d="m9 5 10 0 0 10"/></svg>`,
    doubleArrow: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 9-3 3 3 3"/><path d="m19 9 3 3-3 3"/><line x1="2" y1="12" x2="22" y2="12"/></svg>`,
    line: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="19" x2="19" y2="5"/></svg>`,
    curve: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18 Q 12 4 20 18"/><circle cx="12" cy="4" r="2.2" fill="currentColor"/><circle cx="4" cy="18" r="1.8" fill="currentColor"/><circle cx="20" cy="18" r="1.8" fill="currentColor"/></svg>`,
    diamond: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 2 12l10 10 10-10Z"/></svg>`,
    polygon: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l7 4-2 11-10 4-4-9z"/><circle cx="12" cy="2" r="1.6" fill="currentColor"/><circle cx="19" cy="6" r="1.6" fill="currentColor"/><circle cx="17" cy="17" r="1.6" fill="currentColor"/><circle cx="7" cy="21" r="1.6" fill="currentColor"/><circle cx="3" cy="12" r="1.6" fill="currentColor"/></svg>`,
    star: `<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l2.8 5.7 6.3.9-4.5 4.4 1.1 6.3L12 16.8 6.3 19.8l1.1-6.3-4.5-4.4 6.3-.9L12 2.5z"/></svg>`,
    stampBadge: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" class="df-stamp-main-svg" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle class="df-st-left-bg" cx="5.2" cy="13.5" r="4.1"/><circle class="df-st-right-bg" cx="18.8" cy="13.5" r="4.1"/><circle class="df-st-center-bg" cx="12" cy="11.6" r="5.8"/><path class="df-st-center-shade" d="M 12 5.8 A 5.8 5.8 0 0 0 12 17.4 A 4.3 5.8 0 0 1 12 5.8 Z"/><line class="df-st-ray" x1="12" y1="1.6" x2="12" y2="3.2"/><line class="df-st-ray" x1="9.2" y1="2.2" x2="9.8" y2="3.6"/><line class="df-st-ray" x1="14.8" y1="2.2" x2="14.2" y2="3.6"/><path class="df-st-arc" d="M 6.6 9.6 A 4.1 4.1 0 1 0 7.0 17.2"/><path class="df-st-thumb" d="M 3.2 13.0 H 6.2 C 6.6 13.0 6.8 13.3 6.7 13.7 L 6.3 15.1 C 6.2 15.4 5.9 15.6 5.5 15.6 H 3.2 Z M 4.2 13.0 L 4.8 11.4 C 5.0 11.0 5.5 11.1 5.5 11.6 V 13.0"/><path class="df-st-arc" d="M 17.4 9.6 A 4.1 4.1 0 1 1 17.0 17.2"/><path class="df-st-wink" d="M 20.0 11.5 L 18.8 12.2 L 20.0 12.9"/><path class="df-st-mouth" d="M 17.5 14.2 H 20.1 C 20.1 15.5 19.3 16.2 18.8 16.2 C 18.3 16.2 17.5 15.5 17.5 14.2 Z"/><path class="df-st-arc" d="M 16.5 15.2 A 5.8 5.8 0 1 0 12.0 17.4"/><path class="df-st-heart" d="M 12 14.6 L 9.5 12.2 C 8.4 11.1 8.5 9.4 9.7 8.8 C 10.6 8.3 11.5 8.8 12 9.6 C 12.5 8.8 13.4 8.3 14.3 8.8 C 15.5 9.4 15.6 11.1 14.5 12.2 Z"/><path class="df-st-cursor" d="M 13.0 15.2 H 16.8 L 15.5 16.5 L 17.4 18.4 L 16.1 19.7 L 14.2 17.8 L 13.0 19.0 Z"/></svg>`,
    stampCheck: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" fill="#34C759"/><path d="m8 12 2.8 2.8L16.2 9" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    stampCross: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" fill="#FF3B30"/><path d="m8.5 8.5 7 7m0-7-7 7" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/></svg>`,
    stampStar: `<svg width="18" height="18" viewBox="0 0 24 24" fill="#FF9500" stroke="#FF9500" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l2.8 5.7 6.3.9-4.5 4.4 1.1 6.3L12 16.8 6.3 19.8l1.1-6.3-4.5-4.4 6.3-.9L12 2.5z"/></svg>`,
    stampFire: `<svg width="18" height="18" viewBox="0 0 24 24"><text x="12" y="13.5" text-anchor="middle" dominant-baseline="central" font-size="18" font-family="'Apple Color Emoji', 'Segoe UI Emoji', sans-serif">🔥</text></svg>`,
    stampHeart: `<svg width="18" height="18" viewBox="0 0 24 24" fill="#FF2D55"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`,
    stampTarget: `<svg width="18" height="18" viewBox="0 0 24 24"><text x="12" y="13.5" text-anchor="middle" dominant-baseline="central" font-size="18" font-family="'Apple Color Emoji', 'Segoe UI Emoji', sans-serif">🎯</text></svg>`,
    stampThumbsUp: `<svg width="18" height="18" viewBox="0 0 24 24"><text x="12" y="13.5" text-anchor="middle" dominant-baseline="central" font-size="18" font-family="'Apple Color Emoji', 'Segoe UI Emoji', sans-serif">👍</text></svg>`,
    stampThumbsDown: `<svg width="18" height="18" viewBox="0 0 24 24"><text x="12" y="13.5" text-anchor="middle" dominant-baseline="central" font-size="18" font-family="'Apple Color Emoji', 'Segoe UI Emoji', sans-serif">👎</text></svg>`,
    stampFlag: `<svg width="18" height="18" viewBox="0 0 24 24"><text x="12" y="13.5" text-anchor="middle" dominant-baseline="central" font-size="18" font-family="'Apple Color Emoji', 'Segoe UI Emoji', sans-serif">⛳️</text></svg>`,
    stampQuestion: `<svg width="18" height="18" viewBox="0 0 24 24"><text x="12" y="13.5" text-anchor="middle" dominant-baseline="central" font-size="18" font-family="'Apple Color Emoji', 'Segoe UI Emoji', sans-serif">❓</text></svg>`,
    stampWarning: `<svg width="18" height="18" viewBox="0 0 24 24"><text x="12" y="13.5" text-anchor="middle" dominant-baseline="central" font-size="18" font-family="'Apple Color Emoji', 'Segoe UI Emoji', sans-serif">⚠️</text></svg>`,
    stampClown: `<svg width="18" height="18" viewBox="0 0 24 24"><text x="12" y="13.5" text-anchor="middle" dominant-baseline="central" font-size="18" font-family="'Apple Color Emoji', 'Segoe UI Emoji', sans-serif">🤡</text></svg>`,
    stampLightbulb: `<svg width="18" height="18" viewBox="0 0 24 24"><text x="12" y="13.5" text-anchor="middle" dominant-baseline="central" font-size="18" font-family="'Apple Color Emoji', 'Segoe UI Emoji', sans-serif">🤡</text></svg>`,
    text: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>`,
    laser: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" class="df-trail-icon" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path class="df-trail-flame-glow" d="M 4.2 2.2 C 2.8 4.6 2.4 8.2 3.2 11.8 C 3.8 14.6 5.2 16.5 4.6 18.5 C 5.4 20.8 7.2 22.8 9.5 22.2 C 10.8 20.2 13.0 19.8 14.5 21.0 C 15.8 22.2 17.5 23.8 19.5 23.2 C 21.2 22.6 23.0 23.8 23.5 22.5 C 22.0 20.5 19.8 18.2 21.5 16.0 C 22.8 14.0 21.4 11.0 20.0 9.5 C 18.8 8.0 16.8 6.5 15.5 5.8 C 13.8 4.8 9.2 3.0 7.0 2.2 Z"/><path class="df-trail-flame-body" d="M 5.0 2.8 C 4.0 5.4 3.6 8.5 4.0 11.2 C 4.4 13.5 5.6 14.8 5.2 16.5 C 6.0 18.5 7.6 20.2 9.0 19.8 C 9.6 18.2 11.2 17.5 12.8 18.5 C 14.2 19.5 15.0 22.0 16.0 21.6 C 17.6 21.0 20.5 23.2 22.0 22.2 C 20.5 20.5 18.2 18.5 19.5 16.8 C 21.0 14.8 20.2 12.5 18.5 11.5 C 17.0 10.5 18.5 9.0 17.5 7.6 C 16.5 6.2 15.0 6.5 13.5 5.5 C 11.5 4.2 8.0 3.0 6.6 2.4 Z"/><path class="df-trail-stem-body" d="M 9.6 11.5 L 11.8 17.2 C 13.2 16.6 15.5 15.0 16.8 13.5 L 13.0 9.2 Z"/><polygon class="df-trail-stem-stripe" points="11.8,10.1 13.0,9.2 14.8,15.2 13.2,16.2"/><path class="df-trail-arrow-head" d="M 5.8 4.0 C 6.2 3.5 6.8 3.6 7.2 4.1 L 15.2 7.0 C 15.8 7.3 15.8 8.1 15.3 8.6 L 7.4 13.2 C 6.8 13.5 6.0 13.1 6.0 12.4 L 5.8 4.0 Z"/><line class="df-trail-specular" x1="7.0" y1="6.2" x2="7.4" y2="12.0"/><path class="df-trail-speed-tick" d="M 10.5 2.0 C 11.5 1.7 12.6 1.8 13.5 2.1"/><path class="df-trail-speed-tick" d="M 2.4 8.2 C 2.0 9.5 2.0 10.8 1.8 12.0"/><path class="df-trail-speed-tick" d="M 18.2 3.8 C 19.0 3.4 19.8 4.0 20.5 3.6"/><path class="df-trail-speed-tick" d="M 19.0 12.5 L 21.2 12.5"/></svg>`,
    laserStream: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19c4-4 8-12 16-12"/><circle cx="20" cy="7" r="2.5" fill="currentColor"/></svg>`,
    laserStardust: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.5 5.5L5 10l5.5 1.5L12 17l1.5-5.5L19 10l-5.5-1.5L12 3z"/><path d="M19 17l-.8 2.2L16 20l2.2.8.8 2.2.8-2.2 2.2-.8-2.2-.8L19 17z"/></svg>`,
    laserPlasma: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    laserComet: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.5 5.5L5 10l5.5 1.5L12 17l1.5-5.5L19 10l-5.5-1.5L12 3z"/><path d="M19 17l-.8 2.2L16 20l2.2.8.8 2.2.8-2.2 2.2-.8-2.2-.8L19 17z"/></svg>`,
    laserGlow: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    laserPointer: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20L18 6"/><circle cx="19" cy="5" r="2.5" fill="currentColor"/></svg>`,
    laserTrail: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19c4-4 8-12 16-12"/><circle cx="20" cy="7" r="2.5" fill="currentColor"/></svg>`,
    laserFocus: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c5-3 8-10 17-10"/><circle cx="20" cy="7" r="1.5" fill="currentColor"/></svg>`,
    laserBeam: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19c4-4 8-12 16-12"/><circle cx="20" cy="7" r="2.5" fill="currentColor"/></svg>`,
    laserDot: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20L18 6"/><circle cx="19" cy="5" r="2.5" fill="currentColor"/></svg>`,
    laserAura: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17c5-3 8-10 17-10"/><circle cx="20" cy="7" r="1.5" fill="currentColor"/></svg>`,
    spotlight: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" class="df-spot-icon" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path class="df-spot-lamp-base" d="M 4.5 22.2 C 4.5 21.2 5.8 20.6 7.8 20.6 C 9.8 20.6 11.1 21.2 11.1 22.2 Z" stroke-linecap="round" stroke-linejoin="round"/><rect class="df-spot-lamp-neck" x="7" y="16.8" width="1.6" height="4" rx="0.4"/><path class="df-spot-lamp-body" d="M 3.8 15.2 C 2.8 16.5 3.2 18.2 4.8 18.8 C 6.2 19.3 7.8 18.6 8.5 17.5 L 12.2 13.8 L 7.5 9.1 Z" stroke-linejoin="round"/><ellipse class="df-spot-lamp-bezel" cx="10.2" cy="11.8" rx="4.4" ry="2.6" transform="rotate(-45 10.2 11.8)"/><ellipse class="df-spot-lamp-lens" cx="10.2" cy="11.8" rx="3.5" ry="1.9" transform="rotate(-45 10.2 11.8)"/><path class="df-spot-lamp-shine" d="M 8.2 11.2 C 8.6 9.8 9.8 9.4 10.8 9.8"/><line class="df-spot-lamp-ray" x1="11.2" y1="6.8" x2="13.8" y2="3.8"/><line class="df-spot-lamp-ray" x1="13.8" y1="9.4" x2="19.2" y2="4.0"/><line class="df-spot-lamp-ray" x1="16.2" y1="12.2" x2="21.2" y2="7.2"/><path class="df-spot-lamp-sparkle" d="M 8 3.5 L 8.5 4.5 L 9.5 5 L 8.5 5.5 L 8 6.5 L 7.5 5.5 L 6.5 5 L 7.5 4.5 Z"/><path class="df-spot-lamp-sparkle" d="M 20.2 4 L 20.6 4.8 L 21.4 5.2 L 20.6 5.6 L 20.2 6.4 L 19.8 5.6 L 19 5.2 L 19.8 4.8 Z"/><path class="df-spot-lamp-sparkle" d="M 18.5 11.5 L 19 12.5 L 20 13 L 19 13.5 L 18.5 14.5 L 18 13.5 L 17 13 L 18 12.5 Z"/></svg>`,
    spotlightCircle: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/></svg>`,
    spotlightRuler: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="10" rx="2"/><line x1="2" y1="4" x2="22" y2="4"/><line x1="2" y1="20" x2="22" y2="20"/></svg>`,
    spotlightFrame: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="4"/></svg>`,
    shapesHeader: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.6L6.8 11.6h10.4Z"/><circle cx="6.8" cy="17.5" r="3.8"/><rect x="13.6" y="13.9" width="7.2" height="7.2" rx="1.8"/></svg>`,
    undo: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>`,
    redo: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13"/></svg>`,
    undoRedo: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M19.5 15.5 A 8.2 8.2 0 0 0 12 3.8" stroke="currentColor" stroke-width="2.8" stroke-linecap="butt"/><polygon points="12,0.6 7.2,3.8 12,7.0" fill="currentColor"/><path d="M4.5 8.5 A 8.2 8.2 0 0 0 12 20.2" stroke="currentColor" stroke-width="2.8" stroke-linecap="butt"/><polygon points="12,17.0 16.8,20.2 12,23.4" fill="currentColor"/></svg>`,
    eye: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
    eyeOff: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
    camera: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
    copy: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    download: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    trash: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`,
    minimize: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    orientVertical: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4" stroke-opacity="0.45"/><rect x="6" y="6" width="4" height="12" rx="1.5" fill="currentColor" stroke="none"/><path d="M14 9.5 16.5 12 14 14.5"/></svg>`,
    orientHorizontal: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4" stroke-opacity="0.45"/><rect x="6" y="6" width="12" height="4" rx="1.5" fill="currentColor" stroke="none"/><path d="M9.5 16 12 13.5 14.5 16"/></svg>`,
    close: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    check: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`,
    edit: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
    save: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
    palette: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>`,
    font: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>`
  };

  // --- FONT STYLES CATALOG (12 DIVERSE CATEGORIES) ---
  const DEFAULT_FONT_STACK = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const FONT_FAMILIES = [
    {
      key: 'sans',
      name: 'Modern Sans',
      category: 'Sans',
      badge: 'Modern',
      desc: 'Clean & crisp system aesthetic',
      family: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
    },
    {
      key: 'serif',
      name: 'Classic Serif',
      category: 'Serif',
      badge: 'Editorial',
      desc: 'Elegant editorial & book print',
      family: '"Playfair Display", "Georgia", "Baskerville", "Times New Roman", serif'
    },
    {
      key: 'mono',
      name: 'JetBrains Mono',
      category: 'Code',
      badge: 'Code',
      desc: 'Developer & technical monospaced',
      family: '"JetBrains Mono", "SF Mono", "Fira Code", "Consolas", "Courier New", monospace'
    },
    {
      key: 'rounded',
      name: 'Soft Rounded',
      category: 'Rounded',
      badge: 'Friendly',
      desc: 'Friendly curved modern sans',
      family: '"Quicksand", "Nunito", "Arial Rounded MT Bold", system-ui, sans-serif'
    },
    {
      key: 'handwriting',
      name: 'Casual Script',
      category: 'Script',
      badge: 'Script',
      desc: 'Flowing natural handwriting',
      family: '"Caveat", "Segoe Print", "Bradley Hand", "Chalkboard", cursive'
    },
    {
      key: 'display',
      name: 'Impact Poster',
      category: 'Display',
      badge: 'Poster',
      desc: 'Bold punchy headline callout',
      family: '"Impact", "Arial Black", "Montserrat Black", "Trebuchet MS", sans-serif'
    },
    {
      key: 'geometric',
      name: 'Futura Tech',
      category: 'Geometric',
      badge: 'Futura',
      desc: 'Minimalist Bauhaus geometric',
      family: '"Century Gothic", "Futura", "Montserrat", "Avenir", sans-serif'
    },
    {
      key: 'typewriter',
      name: 'Vintage Typewriter',
      category: 'Typewriter',
      badge: 'Retro',
      desc: 'Classic vintage mechanical type',
      family: '"American Typewriter", "Courier New", "Courier", monospace'
    },
    {
      key: 'marker',
      name: 'Sketch Marker',
      category: 'Marker',
      badge: 'Sketch',
      desc: 'Hand-drawn whiteboard marker',
      family: '"Marker Felt", "Comic Neue", "Architects Daughter", cursive, sans-serif'
    },
    {
      key: 'editorial',
      name: 'Luxury Garamond',
      category: 'Luxury',
      badge: 'Luxury',
      desc: 'High-fashion refined serif',
      family: '"Garamond", "Palatino Linotype", "Book Antiqua", "Georgia", serif'
    },
    {
      key: 'humanist',
      name: 'Humanist Clean',
      category: 'Humanist',
      badge: 'Humanist',
      desc: 'Warm organic typography',
      family: '"Optima", "Candara", "Segoe UI", "Calibri", sans-serif'
    },
    {
      key: 'comic',
      name: 'Playful Cartoon',
      category: 'Cartoon',
      badge: 'Fun',
      desc: 'Playful cartoon comic style',
      family: '"Comic Sans MS", "Chalkboard SE", "Comic Neue", cursive'
    }
  ];

  function getFontObjByKey(key) {
    if (!key) return FONT_FAMILIES[0];
    const found = FONT_FAMILIES.find(f => f.key === key);
    return found || FONT_FAMILIES[0];
  }

  function getFontFamilyByKey(key) {
    return getFontObjByKey(key).family;
  }

  // Pre-load web fonts with graceful fallback for offline / restricted CSP pages
  function injectGoogleFontsHead() {
    try {
      if (document.getElementById('df-google-fonts')) return;
      const link = document.createElement('link');
      link.id = 'df-google-fonts';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=JetBrains+Mono:wght@600&family=Nunito:wght@700&family=Playfair+Display:wght@700&family=Quicksand:wght@600&display=swap';
      (document.head || document.documentElement).appendChild(link);
    } catch (_) {}
  }
  injectGoogleFontsHead();

  // --- SVG LAYER MANAGEMENT ---
  // Attaches SVG directly inside document.body or persistent scroll container.
  // The GPU compositor scrolls this SVG simultaneously with the content: 0ms latency, zero jitter!
  const savedLayers = new Set();
  let scrollDimRaf = null;

  function getActiveSvgLayers() {
    const main = document.getElementById('drawflow-svg-layer');
    if (main) savedLayers.add(main);
    const result = [];
    savedLayers.forEach(l => {
      if (l && l.isConnected) {
        result.push(l);
      } else if (l && l.id !== 'drawflow-svg-layer' && (!l._dfContainer || !l._dfContainer.isConnected)) {
        savedLayers.delete(l);
      }
    });
    return result;
  }

  function getContainerSelector(el) {
    if (!el || el === document.body || el === document.documentElement) return null;
    try {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const tag = el.tagName.toLowerCase();
      const classes = Array.from(el.classList || [])
        .filter(c => c && !c.startsWith('df-') && !c.startsWith('drawflow'))
        .slice(0, 3)
        .map(c => `.${CSS.escape(c)}`)
        .join('');
      return classes ? `${tag}${classes}` : null;
    } catch (_) {
      return null;
    }
  }

  function updateLayerDimensions(layer) {
    if (!layer) return;
    if (checkIsNativePdf() && layer.id === 'drawflow-svg-layer') return; // Native PDF uses 100vw x 100vh fixed layer
    if (layer.classList && layer.classList.contains('drawflow-inner-svg')) {
      const container = layer.parentElement || layer._dfContainer;
      if (container && container.isConnected) {
        if (!container._dfPosChecked) {
          container._dfPosChecked = true;
          if (window.getComputedStyle(container).position === 'static') {
            container.style.setProperty('position', 'relative', 'important');
          }
        }
        const w = Math.max(container.scrollWidth || 0, container.clientWidth || 0, layer._dfMaxW || 0);
        const h = Math.max(container.scrollHeight || 0, container.clientHeight || 0, layer._dfMaxH || 0);
        if (w > 0 && w !== layer._dfAppliedW) {
          layer._dfMaxW = w;
          layer._dfAppliedW = w;
          layer.style.width = `${w}px`;
        }
        if (h > 0 && h !== layer._dfAppliedH) {
          layer._dfMaxH = h;
          layer._dfAppliedH = h;
          layer.style.height = `${h}px`;
        }
      }
      return;
    }
    if (document.body && !checkIsNativePdf() && !document.body._dfPosChecked) {
      document.body._dfPosChecked = true;
      if (window.getComputedStyle(document.body).position === 'static') {
        document.body.style.setProperty('position', 'relative', 'important');
      }
    }
    const docWidth = Math.max(
      document.documentElement.scrollWidth || 0,
      document.body ? document.body.scrollWidth : 0,
      window.innerWidth || 0,
      layer._dfMaxW || 0
    );
    const docHeight = Math.max(
      document.documentElement.scrollHeight || 0,
      document.body ? document.body.scrollHeight : 0,
      window.innerHeight || 0,
      layer._dfMaxH || 0
    );
    if (docWidth > 0 && docWidth !== layer._dfAppliedW) {
      layer._dfMaxW = docWidth;
      layer._dfAppliedW = docWidth;
      layer.style.width = `${docWidth}px`;
    }
    if (docHeight > 0 && docHeight !== layer._dfAppliedH) {
      layer._dfMaxH = docHeight;
      layer._dfAppliedH = docHeight;
      layer.style.height = `${docHeight}px`;
    }
  }

  function ensureSavedLayersConnected() {
    Array.from(savedLayers).forEach(layer => {
      if (!layer) return;
      if (layer.id === 'drawflow-svg-layer') {
        if (!layer.isConnected && layer.childElementCount > 0) {
          (document.body || document.documentElement)?.appendChild(layer);
        }
      } else {
        // Inner scroll container layer:
        if (!layer._dfContainer || !layer._dfContainer.isConnected) {
          // 1. Try to reconnect if identical container exists in DOM (e.g. reader re-rendered)
          if (layer._dfContainerSelector) {
            try {
              const reconnected = document.querySelector(layer._dfContainerSelector);
              if (reconnected && reconnected.isConnected) {
                layer._dfContainer = reconnected;
                reconnected._dfInnerSvgLayer = layer;
                if (!reconnected._dfPosChecked) {
                  reconnected._dfPosChecked = true;
                  if (window.getComputedStyle(reconnected).position === 'static') {
                    reconnected.style.setProperty('position', 'relative', 'important');
                  }
                }
                reconnected.appendChild(layer);
                updateLayerDimensions(layer);
                return;
              }
            } catch (_) {}
          }
          // 2. NEVER delete user drawings! Rescue shapes to mainLayer if container is disconnected
          if (layer.childElementCount > 0) {
            const mainLayer = getOrCreateSvgLayer(null);
            const mainTarget = getDrawingTarget(mainLayer);
            if (mainTarget) {
              Array.from(layer.children).forEach(child => {
                if (child.nodeType === 1 && child.tagName.toLowerCase() !== 'defs') {
                  mainTarget.appendChild(child);
                }
              });
            }
          }
          if (selectedShape && layer.contains(selectedShape)) {
            deselectShape();
          }
          try { layer.remove(); } catch (_) {}
          savedLayers.delete(layer);
          return;
        }
        if (!layer.isConnected && layer.childElementCount > 0) {
          if (!layer._dfContainer._dfPosChecked) {
            layer._dfContainer._dfPosChecked = true;
            if (window.getComputedStyle(layer._dfContainer).position === 'static') {
              layer._dfContainer.style.setProperty('position', 'relative', 'important');
            }
          }
          layer._dfContainer.appendChild(layer);
        }
      }
      if (layer.isConnected) {
        updateLayerDimensions(layer);
        try { if (typeof dfPersistObserveLayer === 'function') dfPersistObserveLayer(layer); } catch (_) {}
      }
    });
  }

  function getLayerClassForCurrentTool() {
    if (state.tool === 'cursor' || !checkIsNativePdf()) return 'df-layer-passthrough';
    let cls = 'df-layer-active';
    if (state.tool === 'eraser') cls += ' df-cursor-eraser';
    else if (state.tool === 'highlighter') cls += ' df-cursor-highlighter';
    else if (state.tool === 'text') cls += ' df-cursor-text';
    else if (state.tool === 'star' || state.tool === 'stamp') cls += ' df-cursor-star';
    else if (state.tool === 'laser') cls += ' df-cursor-laser';
    return cls;
  }

  // Activate an SVG layer for drawing AND apply tool-specific cursor class
  function activateLayerWithCursor(layer) {
    if (!layer || !checkIsNativePdf()) return;
    layer.classList.add('df-layer-active');
    layer.classList.remove('df-layer-passthrough');
    // Apply the correct cursor class for the current tool
    layer.classList.remove('df-cursor-eraser', 'df-cursor-highlighter', 'df-cursor-text', 'df-cursor-star', 'df-cursor-laser');
    if (state.tool === 'eraser') layer.classList.add('df-cursor-eraser');
    else if (state.tool === 'highlighter') layer.classList.add('df-cursor-highlighter');
    else if (state.tool === 'text') layer.classList.add('df-cursor-text');
    else if (state.tool === 'star' || state.tool === 'stamp') layer.classList.add('df-cursor-star');
    else if (state.tool === 'laser') layer.classList.add('df-cursor-laser');
  }

  function updateAllLayersClass() {
    const layers = getActiveSvgLayers();
    const cls = getLayerClassForCurrentTool();
    const isNative = checkIsNativePdf();
    layers.forEach(l => {
      if (!l) return;
      const nextCls = (l.id === 'drawflow-svg-layer')
        ? `${cls}${isNative ? ' df-native-pdf-layer' : ''}`
        : `drawflow-inner-svg ${cls}`;
      try {
        if (l.getAttribute('class') !== nextCls) {
          l.setAttribute('class', nextCls);
        }
      } catch (_) {}
    });
  }

  function getOrCreateSvgLayer(container) {
    // 1. If a persistent inner scrollable container is detected,
    // attach layer directly INSIDE the scroll container and size to full scrollHeight!
    if (container && container !== document.body && container !== document.documentElement) {
      if (!container._dfPosChecked) {
        container._dfPosChecked = true;
        const computed = window.getComputedStyle(container);
        if (computed.position === 'static') {
          container.style.setProperty('position', 'relative', 'important');
        }
      }
      let layer = (container._dfInnerSvgLayer && container._dfInnerSvgLayer.parentElement === container)
        ? container._dfInnerSvgLayer
        : container.querySelector(':scope > .drawflow-inner-svg');
      if (!layer) {
        layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        layer.setAttribute('class', `drawflow-inner-svg ${getLayerClassForCurrentTool()}`);
        layer.style.cssText = 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; min-width: 100%; min-height: 100%; z-index: 2147483645; overflow: visible; pointer-events: none;';
        layer._dfContainer = container;
        layer._dfContainerSelector = getContainerSelector(container);
        container._dfInnerSvgLayer = layer;
        container.appendChild(layer);
      } else {
        container._dfInnerSvgLayer = layer;
        layer._dfContainer = container;
        layer._dfContainerSelector = layer._dfContainerSelector || getContainerSelector(container);
        if (state.active && layer.style.display === 'none') {
          layer.style.display = '';
        }
      }
      savedLayers.add(layer);
      updateLayerDimensions(layer);
      try { if (typeof dfPersistObserveLayer === 'function') dfPersistObserveLayer(layer); } catch (_) {}
      return layer;
    }

    // 2. MAIN DOCUMENT LAYER (Attached to document.body)
    let mainLayer = document.getElementById('drawflow-svg-layer');
    const isNative = checkIsNativePdf();
    if (document.body && !isNative && !document.body._dfPosChecked) {
      document.body._dfPosChecked = true;
      const bodyComp = window.getComputedStyle(document.body);
      if (bodyComp.position === 'static') {
        document.body.style.setProperty('position', 'relative', 'important');
      }
    }

    if (!mainLayer) {
      mainLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      mainLayer.id = 'drawflow-svg-layer';
      const cls = getLayerClassForCurrentTool();
      mainLayer.setAttribute('class', `${cls}${isNative ? ' df-native-pdf-layer' : ''}`);

      if (isNative) {
        mainLayer.style.cssText = 'position: fixed !important; top: 0 !important; left: 0 !important; width: 100vw !important; height: 100vh !important; z-index: 2147483645; overflow: visible; pointer-events: none;';
      } else {
        mainLayer.style.cssText = 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; min-width: 100%; min-height: 100%; z-index: 40; overflow: visible; pointer-events: none;';
      }

      (document.body || document.documentElement).appendChild(mainLayer);
    } else {
      if (document.body && mainLayer.parentElement !== document.body) {
        document.body.appendChild(mainLayer);
      }
      if (state.active && mainLayer.style.display === 'none') {
        mainLayer.style.display = '';
      }
    }

    savedLayers.add(mainLayer);
    if (!isNative) {
      updateLayerDimensions(mainLayer);
    }
    try { if (typeof dfPersistObserveLayer === 'function') dfPersistObserveLayer(mainLayer); } catch (_) {}
    return mainLayer;
  }

  // --- DOCUMENT-LEVEL STYLES FOR SVG LAYERS & VANISHING INK ---
  {
    let globalSvgStyle = document.getElementById('drawflow-svg-global-styles');
    if (!globalSvgStyle) {
      globalSvgStyle = document.createElement('style');
      globalSvgStyle.id = 'drawflow-svg-global-styles';
      (document.head || document.documentElement).appendChild(globalSvgStyle);
    }
    globalSvgStyle.textContent = `
      :root {
        --df-cur-pencil: url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIj48cGF0aCBkPSJNMSAyMyBMNiAyMiBMMjIgNiBMMTggMiBMMiAxOCBaIiBmaWxsPSJyZ2JhKDAsMCwwLDAuNCkiIGZpbHRlcj0iYmx1cigwLjhweCkiIHRyYW5zZm9ybT0idHJhbnNsYXRlKDEsMSkiLz48cG9seWdvbiBwb2ludHM9IjEsMjMgMywxOCA2LDIxIiBmaWxsPSIjMGYxNzJhIiBzdHJva2U9IiMwMDAiIHN0cm9rZS13aWR0aD0iMC42IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+PHBvbHlnb24gcG9pbnRzPSIzLDE4IDYsMjEgOCwxOSA1LDE2IiBmaWxsPSIjZmVkN2FhIiBzdHJva2U9IiMwMDAiIHN0cm9rZS13aWR0aD0iMC42IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+PHBvbHlnb24gcG9pbnRzPSI1LDE2IDgsMTkgMTcsMTAgMTQsNyIgZmlsbD0iI2Y1OWUwYiIgc3Ryb2tlPSIjMDAwIiBzdHJva2Utd2lkdGg9IjAuNiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPjxwb2x5Z29uIHBvaW50cz0iNywxNCA4LDE5IDE3LDEwIDE2LDUiIGZpbGw9IiNmY2QzNGQiIGZpbGwtb3BhY2l0eT0iMC42Ii8+PHBvbHlnb24gcG9pbnRzPSIxNCw3IDE3LDEwIDE5LDggMTYsNSIgZmlsbD0iI2NiZDVlMSIgc3Ryb2tlPSIjMDAwIiBzdHJva2Utd2lkdGg9IjAuNiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPjxwb2x5Z29uIHBvaW50cz0iMTYsNSAxOSw4IDIxLDYgMTgsMyIgZmlsbD0iI2Y0M2Y1ZSIgc3Ryb2tlPSIjMDAwIiBzdHJva2Utd2lkdGg9IjAuNiIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPjwvc3ZnPg==') 1 23, crosshair;
        --df-cur-highlighter: url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIj48cGF0aCBkPSJNMSAyMyBMNyAyMSBMMjEgNyBMMTcgMyBMMyAxNyBaIiBmaWxsPSJyZ2JhKDAsMCwwLDAuNCkiIGZpbHRlcj0iYmx1cigwLjhweCkiIHRyYW5zZm9ybT0idHJhbnNsYXRlKDEsMSkiLz48cG9seWdvbiBwb2ludHM9IjEsMjMgMywxNyA3LDIwIDQsMjMiIGZpbGw9IiNmYWNjMTUiIHN0cm9rZT0iIzg1NGQwZSIgc3Ryb2tlLXdpZHRoPSIwLjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz48cG9seWdvbiBwb2ludHM9IjMsMTcgNywyMCA5LDE4IDUsMTUiIGZpbGw9IiMzMzQxNTUiIHN0cm9rZT0iIzBmMTcyYSIgc3Ryb2tlLXdpZHRoPSIwLjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz48cG9seWdvbiBwb2ludHM9IjUsMTUgOSwxOCAxOCw5IDE0LDYiIGZpbGw9IiNmZWYwOGEiIHN0cm9rZT0iIzg1NGQwZSIgc3Ryb2tlLXdpZHRoPSIwLjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz48cG9seWdvbiBwb2ludHM9IjYsMTQgOSwxOCAxOCw5IDE1LDUiIGZpbGw9IiNmZGUwNDciIGZpbGwtb3BhY2l0eT0iMC43Ii8+PHBvbHlnb24gcG9pbnRzPSIxNCw2IDE4LDkgMjAsNyAxNiw0IiBmaWxsPSIjNDc1NTY5IiBzdHJva2U9IiMwZjE3MmEiIHN0cm9rZS13aWR0aD0iMC42IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+Cjwvc3ZnPg==') 1 23, crosshair;
        --df-cur-eraser: url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIj48cG9seWdvbiBwb2ludHM9IjEzLjYsNy4wIDE4LjgsMTEuNiA4LjQsMjMuMiAzLjIsMTguNSIgZmlsbD0icmdiYSgwLDAsMCwwLjQpIiBmaWx0ZXI9ImJsdXIoMC44cHgpIi8+PHBvbHlnb24gcG9pbnRzPSIxMi42LDYuMCAxNy44LDEwLjYgMTIuNCwxNi42IDcuMiwxMS45IiBmaWxsPSIjMDI4NGM3IiBzdHJva2U9IiMwZjE3MmEiIHN0cm9rZS13aWR0aD0iMC42IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+PHBvbHlnb24gcG9pbnRzPSI3LjIsMTEuOSAxMi40LDE2LjYgMTEuMSwxOC4xIDUuOSwxMy40IiBmaWxsPSIjZmZmZmZmIiBzdHJva2U9IiMwZjE3MmEiIHN0cm9rZS13aWR0aD0iMC42IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+PHBvbHlnb24gcG9pbnRzPSI1LjksMTMuNCAxMS4xLDE4LjEgNy40LDIyLjIgMi4yLDE3LjUiIGZpbGw9IiNmNDNmNWUiIHN0cm9rZT0iIzBmMTcyYSIgc3Ryb2tlLXdpZHRoPSIwLjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz48bGluZSB4MT0iNy40IiB5MT0iMjIuMiIgeDI9IjE5IiB5Mj0iMjIuMiIgc3Ryb2tlPSIjMzhiZGY4IiBzdHJva2Utd2lkdGg9IjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjwvc3ZnPg==') 7 22, cell;
        --df-cur-text: url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIj48cmVjdCB4PSIyLjUiIHk9IjIuNSIgd2lkdGg9IjE5IiBoZWlnaHQ9IjE5IiByeD0iNC41IiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iMi42IiBzdHJva2UtZGFzaGFycmF5PSIyLjggMi4yIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNIDguNSA3IEwgMTUuNSA3IE0gMTIgNyBMIDEyIDE3IE0gOC41IDE3IEwgMTUuNSAxNyBNIDguNSA2LjggTCA4LjUgOC4yIE0gMTUuNSA2LjggTCAxNS41IDguMiBNIDguNSAxNS44IEwgOC41IDE3LjIgTSAxNS41IDE1LjggTCAxNS41IDE3LjIiIHN0cm9rZT0iI2ZmZmZmZiIgc3Ryb2tlLXdpZHRoPSIyLjYiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPjxyZWN0IHg9IjIuNSIgeT0iMi41IiB3aWR0aD0iMTkiIGhlaWdodD0iMTkiIHJ4PSI0LjUiIHN0cm9rZT0iIzE4MTgxYiIgc3Ryb2tlLXdpZHRoPSIxLjMiIHN0cm9rZS1kYXNoYXJyYXk9IjIuOCAyLjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0gOC41IDcgTCAxNS41IDcgTSAxMiA3IEwgMTIgMTcgTSA4LjUgMTcgTCAxNS41IDE3IE0gOC41IDYuOCBMIDguNSA4LjIgTSAxNS41IDYuOCBMIDE1LjUgOC4yIE0gOC41IDE1LjggTCA4LjUgMTcuMiBNIDE1LjUgMTUuOCBMIDE1LjUgMTcuMiIgc3Ryb2tlPSIjMTgxODFiIiBzdHJva2Utd2lkdGg9IjEuMyIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+PC9zdmc+') 12 12, text;
        --df-cur-grab: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACBklEQVR4nO1XPa8SQRQ9M7NATDA2hFAQIAECwYaCiAm1FZF/YPEsLK20EWOwsNFQ+AP0NfyETWzobemgmMSGCsOXIRiX2R0zoxuJ+mCWtzwaTnNPNpdzz3Dv3cmSfD6PU4KetDrOBnBuAa47hO8jkYgE8PYmh/AOgMcAXtVqtafD4RCVSuU5gBcALgDcPqYBRildcM4/pFKp1+l0Wj9MJpPIZDJvOOcfCSHfAFgAyDEMxLPZrCbtdhvz+Vzz1WqFbrereSKRUGHDGPsB4P4+QSugAc91XU1msxkYY5qrOJlMNN9sNuCcKxopFoufpZQk1Bkg5JeeX9xHNBrVMRaL/RGn9OZfxVKqpTAHDahPtk+33QL/tNunNjFDDQur/1VVc/wHagAXi4XmKqqZUFiv1/+0a+eJ8vuv42Y8Hrcdx4HjOBe5XO6y3+9fmTwej+GvZ6lUguu65FpbQAixB4OB5oVC4dLzvJ35fnFT0H0JUspP/oq1Wi0sl0uECWLQgluWZa1Ho1FgcZMWUAOd70KIh51OB8cANcyze73el6DiJltAA+jV6/V6IANCiHmYBr5Op9OXtm0bJTcaDRXuhTGEfxt2f182V0IIgXK53APwKOxXsQfgbrPZ3JlUrVZVeGIiSA78MHnGGHv3v9tOXdee5z0A0D+mgdBAw5M6GzgM9MDfhYaTG/gJfOicBMvDCdwAAAAASUVORK5CYII=') 16 16, grab;
        --df-cur-grabbing: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAByElEQVR4nO2Wv0sCYRjHv+97idygi6t2oJK0SIuBQYvdIg62BAbuDdLYEo1Gzk3hP9DYEoKQUxC01OAgeWIGtuSgXkP+ODXel4og8u7szOU+y33veN7n+b73/iSBQACLhC60OmwDsIcA9iSk9jLE3zimlE4A7P/nRhQnhCgA7sPh8GG1WoUkSacAbgkhDwCi8zQgut3ugqIoQVmW13w+H//o9XqRTqfXFUVZcTqdNwC2AWwZyU/NGvB4PFwkk0n0+32uR6MRf2e4XC7EYrGLbDZ7BeDSKgNLH7FvrBij0Wig2+1yraoq6vU6171eD/l8HqlUCoIgxPUSEwPHcVwUxcJgMGA93ZUk6bxUKv0azIz4/X6uQ6EQa0P0ejYVSmmhXC5zHQwGz6dH46u4UahewHg8vtY0jWtZltHpdGAlxMAQuBwOh1qpVEwnNzIE1ECe1+FwuJPL5TAPiIk74VOtVltexB/4JBKNmtrkWPFHvRhqIt9Lq9U6KhaLhoIjkQh7bFppgHGSyWSgR7PZRLvdZufDs9UGxgBWE4nE1CC2XAEcWD0Jv7MnCMIZpT/9a5rWn0wmGwDuMEcDlkGtS2UbmA06YzvLWLiBd6YPjeORVh8cAAAAAElFTkSuQmCC') 16 16, grabbing;
      }
      #drawflow-overlay-root {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        pointer-events: none !important;
        z-index: 2147483647 !important;
        overflow: visible !important;
        cursor: default;
      }
      html.df-toolbar-dragging,
      html.df-toolbar-dragging * {
        cursor: -webkit-grabbing !important;
        cursor: grabbing !important;
        cursor: var(--df-cur-grabbing, grabbing) !important;
      }
      #drawflow-svg-layer,
      .drawflow-inner-svg,
      #drawflow-svg-layer.df-layer-passthrough,
      .drawflow-inner-svg.df-layer-passthrough {
        pointer-events: none !important;
      }
      #drawflow-svg-layer.df-layer-active,
      .drawflow-inner-svg.df-layer-active {
        pointer-events: auto !important;
      }
      #drawflow-svg-layer.df-layer-active.df-cursor-text,
      .drawflow-inner-svg.df-layer-active.df-cursor-text {
        cursor: var(--df-cur-text) !important;
      }
      @keyframes df-neon-glow-pulse {
        0%, 100% {
          opacity: 0.93;
        }
        50% {
          opacity: 1;
        }
      }
      .df-vanishing-stroke {
        animation: df-neon-glow-pulse 1.6s ease-in-out infinite !important;
        pointer-events: none !important;
        will-change: opacity;
      }
      /* Active drawing state: 100% 0ms latency synchronous tracking under pen tip */
      .df-vanishing-stroke.df-vanishing-drawing {
        animation: none !important;
        will-change: auto !important;
      }
      .df-vanishing-stroke.df-fading-out {
        animation: none !important;
        transition: none !important;
      }
      .df-highlighter-stroke {
        mix-blend-mode: normal !important;
      }
      html.df-draw-active,
      html.df-draw-active body {
        cursor: var(--df-cur-pencil) !important;
      }
      html.df-draw-vanishing,
      html.df-draw-vanishing body {
        cursor: var(--df-cur-vanishing, var(--df-cur-pencil)) !important;
      }
      html.df-draw-highlighter,
      html.df-draw-highlighter body {
        cursor: var(--df-cur-highlighter) !important;
      }
      html.df-draw-eraser,
      html.df-draw-eraser body {
        cursor: var(--df-cur-eraser) !important;
      }
      html.df-draw-star,
      html.df-draw-star body {
        cursor: var(--df-cur-star) !important;
      }
      html.df-draw-text,
      html.df-draw-text body {
        cursor: var(--df-cur-text) !important;
      }
      :is(html.df-draw-active, html.df-draw-vanishing, html.df-draw-highlighter, html.df-draw-eraser, html.df-draw-text, html.df-draw-star, html.df-draw-laser) :where(*:not(.df-text-input-box):not(.df-text-input-box *):not(#drawflow-overlay-root):not(#drawflow-overlay-root *)) {
        cursor: inherit !important;
        user-select: none !important;
        -webkit-user-select: none !important;
        -webkit-user-drag: none !important;
      }
      :is(html.df-draw-active, html.df-draw-vanishing, html.df-draw-highlighter, html.df-draw-eraser, html.df-draw-text, html.df-draw-star, html.df-draw-laser) :is(
        input:not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="hidden"]):not([type="file"]):not([type="image"]):not([type="color"]),
        textarea, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], [role="textbox"], [role="searchbox"], [role="combobox"],
        #searchform, #searchform *, form#tsf, form#tsf *, form[role="search"], form[role="search"] *, search, search *,
        .RNNXgb, .RNNXgb *, .SDkEP, .SDkEP *, .a4bIc, .a4bIc *, .A8SBwf, .A8SBwf *, .minidiv, .minidiv *, .gLFyf, .gLFyf *,
        ytd-searchbox, ytd-searchbox *, .cdx-text-input, .cdx-text-input *
      ) {
        cursor: text !important;
        user-select: text !important;
        -webkit-user-select: text !important;
        pointer-events: auto !important;
      }
      :is(html.df-draw-active, html.df-draw-vanishing, html.df-draw-highlighter, html.df-draw-eraser, html.df-draw-text, html.df-draw-star, html.df-draw-laser) :is(
        select, option, optgroup, button, button *, summary, summary *, a[href], a[href] *, label[for],
        input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"], input[type="range"],
        .cdx-radio, .cdx-radio *, .cdx-checkbox, .cdx-checkbox *, .cdx-button, .vector-pinnable-header-toggle-button,
        [role="button"], [role="button"] *, [role="tab"], [role="tab"] *, [role="menuitem"], [role="switch"], [role="checkbox"], [role="radio"],
        [role="combobox"], [role="listbox"], [role="option"], [aria-expanded], [aria-expanded] *, [data-state="open"], [data-state="closed"],
        .cursor-pointer, .cursor-pointer *, [style*="cursor: pointer"], [style*="cursor:pointer"],
        .XDyW0e, .XDyW0e *, .BKRPfd, .BKRPfd *, .Gdd5U, .Gdd5U *, .dRYYxd, .dRYYxd *, .iblpc, .iblpc *,
        viewer-toolbar, viewer-page-selector, #toolbarViewer, #toolbarContainer
      ) {
        cursor: pointer !important;
        pointer-events: auto !important;
      }
    `;
  }

  // --- SETUP SHADOW DOM ROOT FOR TOOLBAR (Z-Index: 2147483647) ---

  const host = document.createElement('div');
  host.id = 'drawflow-overlay-root';
  host.classList.add('df-theme-light');
  host.style.cssText = 'position: fixed !important; top: 0 !important; left: 0 !important; width: 100vw !important; height: 100vh !important; pointer-events: none !important; z-index: 2147483647 !important; overflow: visible !important;';
  const shadow = host.attachShadow({ mode: 'open' });
  const initialHostParent = document.body || document.documentElement;
  if (initialHostParent) {
    try { initialHostParent.appendChild(host); } catch (_) {}
  }

  // --- SHADOW DOM STYLES ---
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    :host {
      --df-cur-grab: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACBklEQVR4nO1XPa8SQRQ9M7NATDA2hFAQIAECwYaCiAm1FZF/YPEsLK20EWOwsNFQ+AP0NfyETWzobemgmMSGCsOXIRiX2R0zoxuJ+mCWtzwaTnNPNpdzz3Dv3cmSfD6PU4KetDrOBnBuAa47hO8jkYgE8PYmh/AOgMcAXtVqtafD4RCVSuU5gBcALgDcPqYBRildcM4/pFKp1+l0Wj9MJpPIZDJvOOcfCSHfAFgAyDEMxLPZrCbtdhvz+Vzz1WqFbrereSKRUGHDGPsB4P4+QSugAc91XU1msxkYY5qrOJlMNN9sNuCcKxopFoufpZQk1Bkg5JeeX9xHNBrVMRaL/RGn9OZfxVKqpTAHDahPtk+33QL/tNunNjFDDQur/1VVc/wHagAXi4XmKqqZUFiv1/+0a+eJ8vuv42Y8Hrcdx4HjOBe5XO6y3+9fmTwej+GvZ6lUguu65FpbQAixB4OB5oVC4dLzvJ35fnFT0H0JUspP/oq1Wi0sl0uECWLQgluWZa1Ho1FgcZMWUAOd70KIh51OB8cANcyze73el6DiJltAA+jV6/V6IANCiHmYBr5Op9OXtm0bJTcaDRXuhTGEfxt2f182V0IIgXK53APwKOxXsQfgbrPZ3JlUrVZVeGIiSA78MHnGGHv3v9tOXdee5z0A0D+mgdBAw5M6GzgM9MDfhYaTG/gJfOicBMvDCdwAAAAASUVORK5CYII=') 16 16, grab;
      --df-cur-grabbing: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAByElEQVR4nO2Wv0sCYRjHv+97idygi6t2oJK0SIuBQYvdIg62BAbuDdLYEo1Gzk3hP9DYEoKQUxC01OAgeWIGtuSgXkP+ODXel4og8u7szOU+y33veN7n+b73/iSBQACLhC60OmwDsIcA9iSk9jLE3zimlE4A7P/nRhQnhCgA7sPh8GG1WoUkSacAbgkhDwCi8zQgut3ugqIoQVmW13w+H//o9XqRTqfXFUVZcTqdNwC2AWwZyU/NGvB4PFwkk0n0+32uR6MRf2e4XC7EYrGLbDZ7BeDSKgNLH7FvrBij0Wig2+1yraoq6vU6171eD/l8HqlUCoIgxPUSEwPHcVwUxcJgMGA93ZUk6bxUKv0azIz4/X6uQ6EQa0P0ejYVSmmhXC5zHQwGz6dH46u4UahewHg8vtY0jWtZltHpdGAlxMAQuBwOh1qpVEwnNzIE1ECe1+FwuJPL5TAPiIk74VOtVltexB/4JBKNmtrkWPFHvRhqIt9Lq9U6KhaLhoIjkQh7bFppgHGSyWSgR7PZRLvdZufDs9UGxgBWE4nE1CC2XAEcWD0Jv7MnCMIZpT/9a5rWn0wmGwDuMEcDlkGtS2UbmA06YzvLWLiBd6YPjeORVh8cAAAAAElFTkSuQmCC') 16 16, grabbing;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      user-select: none !important;
      -webkit-user-select: none !important;
      -webkit-user-drag: none !important;
    }

    .df-toolbar-wrapper {
      position: fixed;
      top: 16px;
      left: 50%;
      transform-origin: 0 0;
      transform: scale(var(--df-ui-scale, 1));
      z-index: 2147483647 !important;
      pointer-events: auto !important;
      display: flex;
      flex-direction: column;
      align-items: center;
      transition: opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      will-change: transform, opacity;
      cursor: pointer !important;
      background: transparent !important;
      border: none !important;
      outline: none !important;
      box-shadow: none !important;
    }

    .df-toolbar-wrapper:not([style*="left"]):not(.df-vertical) {
      left: 50% !important;
      transform: translateX(-50%) scale(var(--df-ui-scale, 1)) !important;
    }
    .df-toolbar-wrapper:not([style*="left"]).df-vertical:not(.df-dock-right) {
      left: 12px !important;
      top: 50% !important;
      transform: translateY(-50%) scale(var(--df-ui-scale, 1)) !important;
    }
    .df-toolbar-wrapper:not([style*="left"]).df-vertical.df-dock-right {
      right: 12px !important;
      left: auto !important;
      top: 50% !important;
      transform: translateY(-50%) scale(var(--df-ui-scale, 1)) !important;
    }

    .df-toolbar-wrapper.df-no-transition:not(.df-revealed),
    .df-toolbar-wrapper.df-no-transition:not(.df-revealed) *,
    .df-toolbar-wrapper.dragging,
    .df-toolbar-wrapper.dragging * {
      transition: none !important;
      animation: none !important;
    }

    .df-toolbar-wrapper.df-morphing {
      transition: left 0.28s cubic-bezier(0.16, 1, 0.3, 1), top 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1), transform 0.24s cubic-bezier(0.16, 1, 0.3, 1) !important;
    }

    /* Apple-Grade Silk Spring Entrance Animation (Zero Glitch / FOUC) */
    .df-toolbar-wrapper.df-revealed:not(.df-vertical):not(.dragging):not(.df-morphing) .df-toolbar {
      animation: dfAppleSpringEnter 0.32s cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    .df-toolbar-wrapper.df-revealed.df-vertical:not(.df-dock-right):not(.dragging):not(.df-morphing) .df-toolbar {
      animation: dfAppleSpringEnterVerticalLeft 0.32s cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    .df-toolbar-wrapper.df-revealed.df-vertical.df-dock-right:not(.dragging):not(.df-morphing) .df-toolbar {
      animation: dfAppleSpringEnterVerticalRight 0.32s cubic-bezier(0.16, 1, 0.3, 1) both;
    }

    @keyframes dfAppleSpringEnter {
      0% {
        opacity: 0;
        filter: blur(8px);
        transform: translateY(-10px) scale(0.97);
      }
      60% {
        opacity: 1;
        filter: blur(0px);
        transform: translateY(1.5px) scale(1.008);
      }
      100% {
        opacity: 1;
        filter: blur(0px);
        transform: translateY(0) scale(1);
      }
    }

    @keyframes dfAppleSpringEnterVerticalLeft {
      0% {
        opacity: 0;
        filter: blur(8px);
        transform: translateX(-10px) scale(0.97);
      }
      60% {
        opacity: 1;
        filter: blur(0px);
        transform: translateX(1.5px) scale(1.008);
      }
      100% {
        opacity: 1;
        filter: blur(0px);
        transform: translateX(0) scale(1);
      }
    }

    @keyframes dfAppleSpringEnterVerticalRight {
      0% {
        opacity: 0;
        filter: blur(8px);
        transform: translateX(10px) scale(0.97);
      }
      60% {
        opacity: 1;
        filter: blur(0px);
        transform: translateX(-1.5px) scale(1.008);
      }
      100% {
        opacity: 1;
        filter: blur(0px);
        transform: translateX(0) scale(1);
      }
    }

    /* Smart Responsive Compact Mode (Automatically adapts to split-screen & smaller windows) */
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-toolbar {
      padding: 4px 8px !important;
      gap: 3px !important;
      border-radius: 14px !important;
      height: 42px !important;
    }
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-draw-text {
      display: none !important;
    }
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-color-main-btn,
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-highlighter-main-btn,
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-draw-main-btn,
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-shape-main-btn,
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-stamp-main-btn,
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-laser-main-btn,
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-spotlight-main-btn {
      width: 44px !important;
      min-width: 0 !important;
      max-width: 44px !important;
      height: 32px !important;
      padding: 0 0 0 5px !important;
      gap: 1px !important;
      justify-content: space-between !important;
    }
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-draw-chevron-trigger {
      margin-left: 0 !important;
    }
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-btn:not(.df-color-main-btn):not(.df-highlighter-main-btn):not(.df-draw-main-btn):not(.df-shape-main-btn):not(.df-stamp-main-btn):not(.df-laser-main-btn):not(.df-spotlight-main-btn) {
      width: 32px !important;
      height: 32px !important;
    }
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-divider {
      margin: 0 2.5px !important;
      height: 18px !important;
    }
    .df-toolbar-wrapper.df-compact:not(.df-vertical) .df-drag-handle {
      padding: 4px 4px !important;
      margin-right: 2px !important;
      width: 18px !important;
      height: 32px !important;
    }

    /* Smart Responsive Compact Vertical Mode (Adapts to shorter split-screen & zoomed windows) */
    .df-toolbar-wrapper.df-vertical.df-compact .df-toolbar {
      padding: 5px 4px !important;
      gap: 2px !important;
      border-radius: 14px !important;
      width: 46px !important;
    }
    .df-toolbar-wrapper.df-vertical.df-compact .df-color-picker-wrapper,
    .df-toolbar-wrapper.df-vertical.df-compact .df-highlighter-picker-wrapper,
    .df-toolbar-wrapper.df-vertical.df-compact .df-draw-picker-wrapper,
    .df-toolbar-wrapper.df-vertical.df-compact .df-shape-picker-wrapper,
    .df-toolbar-wrapper.df-vertical.df-compact .df-stamp-picker-wrapper,
    .df-toolbar-wrapper.df-vertical.df-compact .df-laser-picker-wrapper,
    .df-toolbar-wrapper.df-vertical.df-compact .df-spotlight-picker-wrapper {
      width: 38px !important;
    }
    .df-toolbar-wrapper.df-vertical.df-compact .df-color-main-btn,
    .df-toolbar-wrapper.df-vertical.df-compact .df-highlighter-main-btn,
    .df-toolbar-wrapper.df-vertical.df-compact .df-draw-main-btn,
    .df-toolbar-wrapper.df-vertical.df-compact .df-shape-main-btn,
    .df-toolbar-wrapper.df-vertical.df-compact .df-stamp-main-btn,
    .df-toolbar-wrapper.df-vertical.df-compact .df-laser-main-btn,
    .df-toolbar-wrapper.df-vertical.df-compact .df-spotlight-main-btn {
      width: 38px !important;
      min-width: 0 !important;
      max-width: 38px !important;
      height: 30px !important;
      padding: 0 0 0 4px !important;
      justify-content: space-between !important;
    }
    .df-toolbar-wrapper.df-vertical.df-compact .df-draw-chevron-trigger {
      margin-left: 0 !important;
    }
    .df-toolbar-wrapper.df-vertical.df-compact .df-btn:not(.df-color-main-btn):not(.df-highlighter-main-btn):not(.df-draw-main-btn):not(.df-shape-main-btn):not(.df-stamp-main-btn):not(.df-laser-main-btn):not(.df-spotlight-main-btn) {
      width: 38px !important;
      height: 30px !important;
    }
    .df-toolbar-wrapper.df-vertical.df-compact .df-divider {
      width: 22px !important;
      margin: 2px 0 !important;
    }
    .df-toolbar-wrapper.df-vertical.df-compact .df-drag-handle {
      width: 30px !important;
      height: 18px !important;
    }

    /* Viewport-Safe Studio Popouts & Overlays */
    .df-popout,
    .df-draw-popout,
    .df-highlighter-popout,
    .df-shapes-popout,
    .df-stamp-popout,
    .df-laser-popout,
    .df-spotlight-popout {
      max-height: calc(100vh - 24px);
      overflow-y: auto;
      overflow-x: hidden;
    }
    .df-shot-preview-card,
    .df-toast {
      max-width: calc(100vw - 24px);
    }

    .df-toolbar-wrapper.df-snap-preview .df-toolbar {
      border-color: rgba(255, 255, 255, 0.42) !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 20px 48px rgba(0, 0, 0, 0.65), 0 0 0 2px rgba(255, 255, 255, 0.22), 0 0 18px rgba(52, 199, 89, 0.35) !important;
    }

    /* Vertical Orientation Dock (Apple iPadOS / macOS Side Dock) */
    .df-toolbar-wrapper.df-vertical {
      flex-direction: row !important;
      align-items: flex-start !important;
    }

    .df-toolbar-wrapper.df-vertical .df-toolbar {
      flex-direction: column !important;
      align-items: center !important;
      padding: 8px 6px !important;
      gap: 4px !important;
      border-radius: 16px !important;
      height: auto !important;
      width: 52px !important;
      box-sizing: border-box !important;
    }

    .df-toolbar-wrapper.df-vertical .df-divider {
      width: 28px !important;
      height: 1px !important;
      margin: 3px 0 !important;
    }

    .df-toolbar-wrapper.df-vertical .df-color-picker-wrapper,
    .df-toolbar-wrapper.df-vertical .df-highlighter-picker-wrapper,
    .df-toolbar-wrapper.df-vertical .df-draw-picker-wrapper,
    .df-toolbar-wrapper.df-vertical .df-shape-picker-wrapper,
    .df-toolbar-wrapper.df-vertical .df-stamp-picker-wrapper,
    .df-toolbar-wrapper.df-vertical .df-laser-picker-wrapper,
    .df-toolbar-wrapper.df-vertical .df-spotlight-picker-wrapper {
      margin-right: 0 !important;
      margin-bottom: 0 !important;
      width: 42px !important;
      justify-content: center !important;
    }

    .df-toolbar-wrapper.df-vertical .df-draw-text,
    .df-toolbar-wrapper.df-vertical * .df-draw-text {
      display: none !important;
      visibility: hidden !important;
      width: 0 !important;
      height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      opacity: 0 !important;
      position: absolute !important;
      pointer-events: none !important;
    }

    /* Uniform 42x36 split buttons in Vertical Dock with visible side-pointing chevrons */
    .df-toolbar-wrapper.df-vertical .df-color-main-btn,
    .df-toolbar-wrapper.df-vertical .df-highlighter-main-btn,
    .df-toolbar-wrapper.df-vertical .df-draw-main-btn,
    .df-toolbar-wrapper.df-vertical .df-shape-main-btn,
    .df-toolbar-wrapper.df-vertical .df-stamp-main-btn,
    .df-toolbar-wrapper.df-vertical .df-laser-main-btn,
    .df-toolbar-wrapper.df-vertical .df-spotlight-main-btn {
      width: 42px !important;
      min-width: 42px !important;
      max-width: 42px !important;
      height: 36px !important;
      padding: 0 0 0 6px !important;
      gap: 1px !important;
      justify-content: space-between !important;
      box-sizing: border-box !important;
      overflow: hidden !important;
    }
    .df-toolbar-wrapper.df-vertical .df-draw-chevron-trigger {
      margin-left: 0 !important;
      margin-right: 0 !important;
    }
    .df-toolbar-wrapper.df-vertical #df-draw-active-icon {
      margin: 0 !important;
      flex-shrink: 0 !important;
    }

    .df-toolbar-wrapper.df-vertical .df-btn:not(.df-color-main-btn):not(.df-highlighter-main-btn):not(.df-draw-main-btn):not(.df-shape-main-btn):not(.df-stamp-main-btn):not(.df-laser-main-btn):not(.df-spotlight-main-btn) {
      width: 42px !important;
      height: 36px !important;
    }

    /* Side-pointing chevron arrows in Vertical Dock */
    .df-toolbar-wrapper.df-vertical:not(.df-dock-right) .df-chevron-icon {
      transform: rotate(-90deg);
    }
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-chevron-icon {
      transform: rotate(90deg);
    }
    .df-toolbar-wrapper.df-vertical:not(.df-dock-right) .df-color-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical:not(.df-dock-right) .df-draw-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical:not(.df-dock-right) .df-highlighter-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical:not(.df-dock-right) .df-shape-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical:not(.df-dock-right) .df-stamp-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical:not(.df-dock-right) .df-laser-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical:not(.df-dock-right) .df-spotlight-picker-wrapper.open .df-chevron-icon {
      transform: rotate(90deg) !important;
    }
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-color-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-draw-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-highlighter-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-shape-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-stamp-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-laser-picker-wrapper.open .df-chevron-icon,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-spotlight-picker-wrapper.open .df-chevron-icon {
      transform: rotate(-90deg) !important;
    }

    .df-toolbar-wrapper.df-vertical .df-drag-handle {
      margin-right: 0 !important;
      margin-bottom: 2px !important;
      width: 36px !important;
      height: 20px !important;
      padding: 1px 0 !important;
    }
    .df-toolbar-wrapper.df-vertical .df-drag-handle svg {
      transform: rotate(90deg);
    }
    .df-toolbar-wrapper.df-vertical .df-drag-handle:hover svg {
      transform: rotate(90deg) scale(1.08);
    }

    /* Popouts in vertical mode open to the side with clean lateral fly-in */
    .df-toolbar-wrapper.df-vertical .df-popout,
    .df-toolbar-wrapper.df-vertical .df-draw-popout,
    .df-toolbar-wrapper.df-vertical .df-shapes-popout,
    .df-toolbar-wrapper.df-vertical .df-highlighter-popout,
    .df-toolbar-wrapper.df-vertical .df-stamp-popout,
    .df-toolbar-wrapper.df-vertical .df-laser-popout,
    .df-toolbar-wrapper.df-vertical .df-spotlight-popout {
      top: var(--df-vpop-top, 0px) !important;
      bottom: auto !important;
      left: calc(100% + 10px) !important;
      right: auto !important;
      transform: none !important;
      animation: dfPopoutFlyInVertical 0.18s cubic-bezier(0.16, 1, 0.3, 1) !important;
    }

    .df-toolbar-wrapper.df-vertical.df-dock-right .df-popout,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-draw-popout,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-shapes-popout,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-highlighter-popout,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-stamp-popout,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-laser-popout,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-spotlight-popout {
      left: auto !important;
      right: calc(100% + 10px) !important;
      animation: dfPopoutFlyInVerticalRight 0.18s cubic-bezier(0.16, 1, 0.3, 1) !important;
    }

    /* Tooltips in vertical mode open to the side so they never overlap buttons below */
    .df-toolbar-wrapper.df-vertical:not(.df-dock-right) .df-btn[data-tip]:hover::after,
    .df-toolbar-wrapper.df-vertical:not(.df-dock-right) .df-drag-handle[data-tip]:hover::after {
      bottom: auto !important;
      top: 50% !important;
      left: calc(100% + 10px) !important;
      right: auto !important;
      transform: translateY(-50%) !important;
      animation: none !important;
    }
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-btn[data-tip]:hover::after,
    .df-toolbar-wrapper.df-vertical.df-dock-right .df-drag-handle[data-tip]:hover::after {
      bottom: auto !important;
      top: 50% !important;
      left: auto !important;
      right: calc(100% + 10px) !important;
      transform: translateY(-50%) !important;
      animation: none !important;
    }

    @keyframes dfPopoutFlyInVertical {
      from {
        opacity: 0;
        transform: translateX(-6px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateX(0) scale(1);
      }
    }

    @keyframes dfPopoutFlyInVerticalRight {
      from {
        opacity: 0;
        transform: translateX(6px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateX(0) scale(1);
      }
    }

    .df-toolbar-wrapper.hidden {
      display: none !important;
      visibility: hidden !important;
      pointer-events: none !important;
      opacity: 0 !important;
    }

    :host(:has(#df-min-badge.open)) .df-toolbar-wrapper,
    :host(:has(.df-minimized-badge.open)) .df-toolbar-wrapper {
      display: none !important;
      visibility: hidden !important;
      pointer-events: none !important;
      opacity: 0 !important;
    }

    /* Floating Toolbar (Apple Dark Frosted Glass) */
    .df-toolbar {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 6px 12px;
      background: rgba(22, 22, 26, 0.90);
      backdrop-filter: blur(32px) saturate(190%);
      -webkit-backdrop-filter: blur(32px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 16px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 20px 52px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(0, 0, 0, 0.35);
      color: #f5f5f7;
      pointer-events: auto !important;
      box-sizing: border-box;
      height: 50px;
      cursor: pointer !important;
    }

    .df-toolbar,
    .df-toolbar *,
    .df-toolbar .df-btn,
    .df-toolbar .df-btn *,
    .df-toolbar .df-divider,
    .df-toolbar [class*="-picker-wrapper"],
    .df-toolbar [class*="-picker-wrapper"] *,
    .df-toolbar [class*="-main-btn"],
    .df-toolbar [class*="-main-btn"] *,
    .df-toolbar [class*="-chevron-trigger"],
    .df-toolbar [class*="-chevron-trigger"] *,
    .df-toolbar .df-orient-btn,
    .df-toolbar .df-orient-btn *,
    .df-toolbar .df-exit-btn,
    .df-toolbar .df-exit-btn *,
    .df-toolbar svg,
    .df-toolbar svg * {
      cursor: pointer !important;
    }

    .df-btn svg,
    .df-btn svg * {
      pointer-events: none !important;
    }

    .df-toolbar .df-drag-handle,
    .df-toolbar .df-drag-handle *,
    .df-drag-handle,
    .df-drag-handle *,
    #df-drag-handle,
    #df-drag-handle * {
      cursor: -webkit-grab !important;
      cursor: grab !important;
      cursor: var(--df-cur-grab, grab) !important;
      touch-action: none !important;
    }

    .df-drag-handle svg,
    .df-drag-handle svg * {
      pointer-events: none !important;
    }
    .df-drag-handle {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 4px 6px;
      margin-right: 3px;
      width: 22px;
      height: 36px;
      box-sizing: border-box;
      color: rgba(255, 255, 255, 0.55);
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.10);
      border-radius: 9px;
      transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      position: relative;
      user-select: none !important;
      flex-shrink: 0;
    }
    .df-drag-handle:hover {
      color: #ffffff;
      background: rgba(255, 255, 255, 0.15);
      border-color: rgba(255, 255, 255, 0.25);
      box-shadow: 0 0 12px rgba(255, 255, 255, 0.18);
      transform: scale(1.04);
    }
    .df-toolbar-wrapper.dragging,
    .df-toolbar-wrapper.dragging * {
      cursor: -webkit-grabbing !important;
      cursor: grabbing !important;
      cursor: var(--df-cur-grabbing, grabbing) !important;
    }
    .df-toolbar-wrapper.dragging {
      background: transparent !important;
      border: none !important;
      outline: none !important;
      box-shadow: none !important;
    }
    .df-toolbar .df-drag-handle.dragging,
    .df-toolbar .df-drag-handle:active,
    .df-toolbar .df-drag-handle.dragging *,
    .df-toolbar .df-drag-handle:active *,
    .df-drag-handle.dragging,
    .df-drag-handle:active,
    .df-drag-handle.dragging *,
    .df-drag-handle:active *,
    #df-drag-handle.dragging,
    #df-drag-handle:active,
    #df-drag-handle.dragging *,
    #df-drag-handle:active * {
      cursor: -webkit-grabbing !important;
      cursor: grabbing !important;
      cursor: var(--df-cur-grabbing, grabbing) !important;
    }
    .df-drag-handle.dragging,
    .df-drag-handle:active {
      transform: scale(0.95);
      background: rgba(255, 255, 255, 0.20);
      border-color: rgba(255, 255, 255, 0.30);
      color: #ffffff;
    }
    .df-drag-handle svg {
      transition: transform 0.18s ease;
    }
    .df-drag-handle:hover svg {
      transform: scale(1.08);
    }

    /* Apple Unified Color Studio Button */
    .df-color-picker-wrapper {
      display: flex;
      align-items: center;
      position: relative;
    }

    .df-color-main-btn {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 2px !important;
      width: 50px !important;
      height: 36px !important;
      padding: 0 0 0 7px !important;
      overflow: hidden !important;
      border-radius: 9px !important;
      box-sizing: border-box !important;
    }

    .df-color-active-swatch {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.85);
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), inset 0 0 0 1px rgba(0, 0, 0, 0.2);
      box-sizing: border-box;
      transition: transform 0.15s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.15s ease, box-shadow 0.15s ease;
      flex-shrink: 0;
      pointer-events: none;
    }
    .df-color-main-btn:hover .df-color-active-swatch {
      transform: scale(1.08);
      border-color: #ffffff;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.5);
    }
    .df-color-main-btn:active .df-color-active-swatch {
      transform: scale(0.96);
    }

    .df-color-picker-wrapper.open .df-color-main-btn,
    .df-color-main-btn.active {
      background: rgba(255, 255, 255, 0.15) !important;
      border: 1px solid rgba(255, 255, 255, 0.25) !important;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.20) !important;
      transform: translateY(-1px);
    }

    .df-color-picker-wrapper.open .df-color-chevron-trigger .df-chevron-icon,
    #df-toolbar-wrapper:has(#df-popout.open) .df-color-chevron-trigger .df-chevron-icon {
      transform: rotate(180deg);
    }

    .df-divider {
      width: 1px;
      height: 22px;
      background: rgba(255, 255, 255, 0.18);
      margin: 0 4px;
      flex-shrink: 0;
    }

    /* Buttons (Apple Tactile Spring Physics) */
    .df-btn,
    .df-btn * {
      cursor: pointer !important;
    }
    .df-btn {
      position: relative;
      width: 36px;
      height: 36px;
      border: 1px solid transparent;
      background: transparent;
      color: rgba(255, 255, 255, 0.75);
      border-radius: 9px;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      outline: none;
      pointer-events: auto !important;
      flex-shrink: 0;
      box-sizing: border-box;
    }

    .df-btn:hover {
      background: rgba(255, 255, 255, 0.11);
      color: #ffffff;
      transform: translateY(-1px);
    }

    .df-btn:active {
      transform: scale(0.93) translateY(0);
    }

    /* Clean Apple Subtle Glass Highlight (Zero Heavy Blue Blotch, No Bottom Border Line) */
    .df-btn.active {
      background: rgba(255, 255, 255, 0.12) !important;
      border: 1px solid rgba(255, 255, 255, 0.20) !important;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.15) !important;
      transform: translateY(-1px);
    }

    /* Distinctive Vibrant Active Colors for Selected Tool Icons */
    /* 1. Highlighter: Dynamic Active Color from currently selected palette */
    #df-highlighter-btn.active {
      color: var(--df-hl-color, #FFE600) !important;
    }
    #df-highlighter-btn.active svg {
      filter: drop-shadow(0 0 6px var(--df-hl-color, #FFE600));
    }

    /* 2. Draw: Dynamic Active Color from selected palette */
    #df-draw-btn.active {
      color: var(--df-pen-color, #FFE600) !important;
    }
    #df-draw-btn.active svg {
      filter: drop-shadow(0 0 6px var(--df-pen-color, #FFE600));
    }
    #df-draw-btn.active.df-mode-vanishing {
      color: var(--df-pen-color, #FFE600) !important;
    }
    #df-draw-btn.active.df-mode-vanishing svg {
      filter: drop-shadow(0 0 6px var(--df-pen-color, #FFE600)) !important;
    }
    #df-draw-btn.active .df-draw-text {
      color: #ffffff !important;
      font-weight: 600;
    }

    /* 2.5 Shapes: Outlined 4-Shapes in Normal State, Vibrant Colorful Split-Tone 4-Shapes on Active */
    .df-shapes-main-svg .df-sh-outline {
      display: block;
    }
    .df-shapes-main-svg .df-sh-colorful {
      display: none;
    }
    #df-shape-btn.active {
      color: #FFFFFF !important;
      background: rgba(255, 255, 255, 0.16) !important;
      border: 1px solid rgba(255, 255, 255, 0.28) !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.38), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }
    #df-shape-btn.active .df-shapes-main-svg .df-sh-outline {
      display: none !important;
    }
    #df-shape-btn.active .df-shapes-main-svg .df-sh-colorful {
      display: block !important;
    }
    #df-shape-btn.active #df-shape-active-icon svg {
      stroke: none !important;
      filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.35)) !important;
    }

    /* 3. Eraser: Vibrant Colorful Vector Matching Reference Image */
    #df-eraser-btn.active {
      background: rgba(255, 255, 255, 0.12) !important;
      border: 1px solid rgba(255, 255, 255, 0.20) !important;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.15) !important;
    }
    #df-eraser-btn.active .df-eraser-sleeve {
      fill: #0284C7 !important;
      fill-opacity: 1 !important;
    }
    #df-eraser-btn.active .df-eraser-band {
      fill: #FFFFFF !important;
      fill-opacity: 1 !important;
    }
    #df-eraser-btn.active .df-eraser-rubber {
      fill: #F43F5E !important;
      fill-opacity: 1 !important;
    }
    #df-eraser-btn.active .df-eraser-outline {
      stroke: rgba(255, 255, 255, 0.45) !important;
      stroke-width: 0.9px !important;
    }
    #df-eraser-btn.active .df-eraser-seam1,
    #df-eraser-btn.active .df-eraser-seam2 {
      stroke: rgba(0, 0, 0, 0.16) !important;
      stroke-width: 0.8px !important;
      stroke-opacity: 1 !important;
    }
    #df-eraser-btn.active .df-eraser-wipe {
      stroke: #38BDF8 !important;
      stroke-width: 2.4px !important;
      stroke-opacity: 1 !important;
      filter: drop-shadow(0 0 3px rgba(56, 189, 248, 0.85)) !important;
    }
    #df-eraser-btn.active svg {
      filter: drop-shadow(0 2px 7px rgba(2, 132, 199, 0.55)) drop-shadow(0 0 8px rgba(244, 63, 94, 0.45)) !important;
    }

    /* 5. Review Stamps & Stickers: Monochrome Normal, Vibrant Colorful on Active & Header */
    .df-st-left-bg,
    .df-st-right-bg,
    .df-st-center-bg,
    .df-st-center-shade {
      fill: none;
      stroke: none;
    }
    .df-st-arc,
    .df-st-ray,
    .df-st-wink,
    .df-st-thumb,
    .df-st-mouth,
    .df-st-heart,
    .df-st-cursor {
      fill: none;
      stroke: currentColor;
    }
    .df-st-arc { stroke-width: 1.5px; }
    .df-st-ray { stroke-width: 1.5px; }
    .df-st-wink { stroke-width: 1.3px; }
    .df-st-thumb { stroke-width: 1.2px; }
    .df-st-mouth { stroke-width: 1.2px; }
    .df-st-heart { stroke-width: 1.5px; }
    .df-st-cursor { stroke-width: 1.4px; }

    #df-stamp-btn.active,
    #df-star-btn.active {
      color: #FFFFFF !important;
      background: rgba(255, 255, 255, 0.16) !important;
      border: 1px solid rgba(255, 255, 255, 0.28) !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.38), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }
    #df-stamp-btn.active svg,
    .df-stamp-header-title svg {
      filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.35)) drop-shadow(0 0 5px rgba(242, 107, 107, 0.45)) !important;
    }
    #df-stamp-btn.active .df-st-left-bg,
    .df-stamp-header-title .df-st-left-bg {
      fill: #DCF3FA !important;
      stroke: none !important;
    }
    #df-stamp-btn.active .df-st-right-bg,
    .df-stamp-header-title .df-st-right-bg {
      fill: #FFE86B !important;
      stroke: none !important;
    }
    #df-stamp-btn.active .df-st-center-bg,
    .df-stamp-header-title .df-st-center-bg {
      fill: #F26B6B !important;
      stroke: none !important;
    }
    #df-stamp-btn.active .df-st-center-shade,
    .df-stamp-header-title .df-st-center-shade {
      fill: #E05656 !important;
      stroke: none !important;
    }
    #df-stamp-btn.active .df-st-arc,
    .df-stamp-header-title .df-st-arc {
      stroke: #18181B !important;
      stroke-width: 1.5px !important;
    }
    #df-stamp-btn.active .df-st-thumb,
    .df-stamp-header-title .df-st-thumb {
      fill: #FAD2B8 !important;
      stroke: #18181B !important;
      stroke-width: 1.2px !important;
    }
    #df-stamp-btn.active .df-st-wink,
    .df-stamp-header-title .df-st-wink {
      stroke: #18181B !important;
      stroke-width: 1.3px !important;
    }
    #df-stamp-btn.active .df-st-mouth,
    .df-stamp-header-title .df-st-mouth {
      fill: #F26B6B !important;
      stroke: #18181B !important;
      stroke-width: 1.2px !important;
    }
    #df-stamp-btn.active .df-st-heart,
    .df-stamp-header-title .df-st-heart {
      fill: #FFFFFF !important;
      stroke: #18181B !important;
      stroke-width: 1.5px !important;
    }
    #df-stamp-btn.active .df-st-cursor,
    .df-stamp-header-title .df-st-cursor {
      fill: #5596E6 !important;
      stroke: #18181B !important;
      stroke-width: 1.4px !important;
    }
    #df-stamp-btn.active .df-st-ray,
    .df-stamp-header-title .df-st-ray {
      stroke: #FFFFFF !important;
      stroke-width: 1.5px !important;
    }

    /* 6. Text Note: Classic Apple White Frosted Glass */
    .df-btn[data-tool="text"].active,
    #df-text-btn.active {
      color: #FFFFFF !important;
      background: rgba(255, 255, 255, 0.18) !important;
      border: 1px solid rgba(255, 255, 255, 0.28) !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.38), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }
    .df-btn[data-tool="text"].active svg,
    #df-text-btn.active svg {
      filter: drop-shadow(0 0 6px rgba(255, 255, 255, 0.75));
    }

    /* 7. Pointer Trail: Rocket Arrow Flame (Monochrome Normal, Vibrant Colorful on Active) */
    .df-trail-flame-glow {
      display: none;
    }
    .df-trail-flame-body {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.4px;
    }
    .df-trail-stem-body {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.4px;
    }
    .df-trail-stem-stripe {
      fill: none;
      stroke: currentColor;
      stroke-width: 0.9px;
    }
    .df-trail-arrow-head {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5px;
    }
    .df-trail-specular {
      stroke: currentColor;
      stroke-width: 1.1px;
      opacity: 0.45;
    }
    .df-trail-speed-tick {
      stroke: currentColor;
      stroke-width: 1.2px;
    }

    /* Pointer Trail: Active Colorful State (Apple Classic Frosted Glass Harmony) */
    #df-laser-btn.active {
      color: #FFFFFF !important;
      background: rgba(255, 255, 255, 0.16) !important;
      border: 1px solid rgba(255, 255, 255, 0.28) !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.38), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }
    #df-laser-btn.active svg,
    .df-laser-header-icon svg {
      filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.35)) drop-shadow(0 0 3px rgba(122, 115, 255, 0.4)) !important;
    }
    .df-trail-flame-glow {
      display: none !important;
    }
    #df-laser-btn.active .df-trail-flame-body,
    .df-laser-header-icon .df-trail-flame-body {
      fill: #4CB8E8 !important;
      stroke: #18181B !important;
      stroke-width: 1.3px !important;
    }
    #df-laser-btn.active .df-trail-stem-body,
    .df-laser-header-icon .df-trail-stem-body {
      fill: #FFFFFF !important;
      stroke: #18181B !important;
      stroke-width: 1.3px !important;
    }
    #df-laser-btn.active .df-trail-stem-stripe,
    .df-laser-header-icon .df-trail-stem-stripe {
      fill: #18181B !important;
      stroke: #18181B !important;
      stroke-width: 0.4px !important;
    }
    #df-laser-btn.active .df-trail-arrow-head,
    .df-laser-header-icon .df-trail-arrow-head {
      fill: #7A73FF !important;
      stroke: #18181B !important;
      stroke-width: 1.5px !important;
    }
    #df-laser-btn.active .df-trail-specular,
    .df-laser-header-icon .df-trail-specular {
      stroke: #FFFFFF !important;
      stroke-width: 1.2px !important;
      opacity: 0.95 !important;
    }
    #df-laser-btn.active .df-trail-speed-tick,
    .df-laser-header-icon .df-trail-speed-tick {
      stroke: #18181B !important;
      stroke-width: 1.3px !important;
    }

    /* 8. Spotlight Stage Lamp: Monochrome Normal, Vibrant Colorful on Active */
    .df-spot-lamp-base,
    .df-spot-lamp-neck,
    .df-spot-lamp-body,
    .df-spot-lamp-bezel,
    .df-spot-lamp-lens,
    .df-spot-lamp-ray,
    .df-spot-lamp-sparkle {
      stroke: currentColor;
      fill: none;
    }
    .df-spot-lamp-base { stroke-width: 1.2px; }
    .df-spot-lamp-neck { stroke-width: 1.1px; }
    .df-spot-lamp-body { stroke-width: 1.2px; }
    .df-spot-lamp-bezel { stroke-width: 1.2px; }
    .df-spot-lamp-lens { stroke-width: 1px; fill: currentColor; fill-opacity: 0.15; }
    .df-spot-lamp-shine { display: none; }
    .df-spot-lamp-ray { stroke-width: 1.3px; }
    .df-spot-lamp-sparkle { stroke-width: 0.5px; fill: currentColor; fill-opacity: 0.8; }

    #df-spotlight-btn.active {
      color: #FFFFFF !important;
      background: rgba(255, 255, 255, 0.16) !important;
      border: 1px solid rgba(255, 255, 255, 0.28) !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.38), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }
    #df-spotlight-btn.active svg,
    .df-spotlight-header-icon svg {
      filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.35)) drop-shadow(0 0 6px rgba(255, 214, 0, 0.7)) !important;
    }
    #df-spotlight-btn.active .df-spot-lamp-base,
    .df-spotlight-header-icon .df-spot-lamp-base {
      fill: #CCE4FC !important;
      stroke: #18181B !important;
      stroke-width: 1.1px !important;
    }
    #df-spotlight-btn.active .df-spot-lamp-neck,
    .df-spotlight-header-icon .df-spot-lamp-neck {
      fill: #8B5CF6 !important;
      stroke: #18181B !important;
      stroke-width: 1px !important;
    }
    #df-spotlight-btn.active .df-spot-lamp-body,
    .df-spotlight-header-icon .df-spot-lamp-body {
      fill: #DCEBFE !important;
      stroke: #18181B !important;
      stroke-width: 1.1px !important;
    }
    #df-spotlight-btn.active .df-spot-lamp-bezel,
    .df-spotlight-header-icon .df-spot-lamp-bezel {
      fill: #8B5CF6 !important;
      stroke: #18181B !important;
      stroke-width: 1.1px !important;
    }
    #df-spotlight-btn.active .df-spot-lamp-lens,
    .df-spotlight-header-icon .df-spot-lamp-lens {
      fill: #FFD600 !important;
      fill-opacity: 1 !important;
      stroke: #18181B !important;
      stroke-width: 0.9px !important;
    }
    #df-spotlight-btn.active .df-spot-lamp-shine,
    .df-spotlight-header-icon .df-spot-lamp-shine {
      display: block !important;
      stroke: #FFFDE7 !important;
      stroke-width: 0.9px !important;
      stroke-linecap: round !important;
      fill: none !important;
    }
    #df-spotlight-btn.active .df-spot-lamp-ray,
    .df-spotlight-header-icon .df-spot-lamp-ray {
      stroke: #F59E0B !important;
      stroke-width: 1.4px !important;
      stroke-linecap: round !important;
    }
    #df-spotlight-btn.active .df-spot-lamp-sparkle,
    .df-spotlight-header-icon .df-spot-lamp-sparkle {
      fill: #FACC15 !important;
      fill-opacity: 1 !important;
      stroke: #18181B !important;
      stroke-width: 0.4px !important;
    }

    /* Tooltip (Apple Floating Glass Label) */
    @keyframes dfTooltipFade {
      from { opacity: 0; transform: translateX(-50%) translateY(-2px); }
      to { opacity: 1; transform: translateX(-50%) translateY(0); }
    }
    .df-btn[data-tip]:hover::after,
    .df-drag-handle[data-tip]:hover::after {
      content: attr(data-tip);
      position: absolute;
      bottom: -32px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(18, 18, 22, 0.92);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      color: #ffffff;
      font-size: 11px;
      font-weight: 500;
      letter-spacing: -0.1px;
      white-space: nowrap !important;
      word-break: keep-all !important;
      max-width: none !important;
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      pointer-events: none;
      z-index: 20;
      box-shadow: 0 4px 14px rgba(0,0,0,0.45);
      animation: dfTooltipFade 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .df-drag-handle:active::after,
    #df-toolbar-wrapper:has(.open) .df-btn[data-tip]:hover::after,
    #df-toolbar-wrapper:has(.open) .df-drag-handle[data-tip]:hover::after {
      display: none !important;
    }

    .df-btn.df-orient-btn {
      color: rgba(255, 255, 255, 0.68);
      transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .df-btn.df-orient-btn:hover {
      background: rgba(255, 255, 255, 0.14) !important;
      color: #ffffff !important;
      border: 1px solid rgba(255, 255, 255, 0.24) !important;
      transform: translateY(-1px) scale(1.04);
    }
    .df-btn.df-orient-btn.active {
      color: #ffffff !important;
      background: rgba(255, 255, 255, 0.14) !important;
      border: 1px solid rgba(255, 255, 255, 0.24) !important;
    }

    #df-trash-btn:hover {
      background: linear-gradient(135deg, rgba(255, 69, 58, 0.16), rgba(244, 63, 94, 0.22)) !important;
      color: #ff6961 !important;
      border: 1px solid rgba(255, 69, 58, 0.30) !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.20), inset 0 1px 0 rgba(255, 255, 255, 0.14) !important;
      transform: translateY(-1px);
    }

    .df-btn.df-exit-btn {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      color: #ffffff !important;
      border: 1px solid rgba(255, 255, 255, 0.28) !important;
      box-shadow: 0 4px 12px rgba(244, 63, 94, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
      border-radius: 9px;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .df-btn.df-exit-btn svg {
      transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .df-btn.df-exit-btn:hover {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      color: #ffffff !important;
      border: 1px solid rgba(255, 255, 255, 0.28) !important;
      box-shadow: 0 4px 12px rgba(244, 63, 94, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
      transform: translateY(-1px) scale(1.04);
    }
    .df-btn.df-exit-btn:hover svg {
      transform: none !important;
    }
    .df-btn.df-exit-btn:active {
      transform: translateY(0) scale(0.93);
    }

    /* Apple Fluid Centered Popout Fly-In Animation (for Draw, Shapes, Highlighter, Laser, Spotlight) */
    @keyframes appleFlyIn {
      from {
        opacity: 0;
        transform: translateX(-50%) translateY(-6px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateX(-50%) translateY(0) scale(1);
      }
    }

    /* Apple Fluid Anchored Popout Fly-In Animation (for Color Studio - Zero Horizontal Shift) */
    @keyframes dfPopoutFadeIn {
      from {
        opacity: 0;
        transform: translateY(-6px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    /* Super Advanced Clean Presentation Spotlight */
    .df-spotlight-frame {
      position: fixed;
      z-index: 2147483640;
      pointer-events: none !important;
      display: none;
      box-sizing: border-box;
      box-shadow: 0 0 0 9999px rgba(10, 12, 18, var(--df-spot-dim, 0.78)),
                  inset 0 0 0 1.5px rgba(255, 255, 255, 0.85),
                  0 0 0 1px rgba(0, 0, 0, 0.4),
                  0 0 24px rgba(255, 255, 255, 0.18);
      border-radius: 50%;
      will-change: left, top, width, height, border-radius;
      transform: translateZ(0);
      transition: border-radius 0.18s ease, width 0.1s ease, height 0.1s ease;
    }
    .df-spotlight-frame.active {
      display: block;
    }
    .df-spotlight-frame.smooth-glide {
      transition: left 0.16s cubic-bezier(0.16, 1, 0.3, 1),
                  top 0.16s cubic-bezier(0.16, 1, 0.3, 1),
                  width 0.16s cubic-bezier(0.16, 1, 0.3, 1),
                  height 0.16s cubic-bezier(0.16, 1, 0.3, 1),
                  border-radius 0.2s ease;
    }
    .df-spotlight-frame.ruler-edge {
      border-top: 1.5px solid rgba(255, 255, 255, 0.85);
      border-bottom: 1.5px solid rgba(255, 255, 255, 0.85);
      border-left: none;
      border-right: none;
      box-shadow: 0 0 0 9999px rgba(10, 12, 18, var(--df-spot-dim, 0.78)),
                  0 0 16px rgba(255, 255, 255, 0.2);
    }

    /* Spotlight Studio Popout - Apple Frosted Glass */
    .df-spotlight-picker-wrapper {
      position: relative;
      display: flex;
      align-items: center;
    }
    .df-spotlight-main-btn {
      position: relative;
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 2px !important;
      width: 50px !important;
      height: 36px !important;
      padding: 0 0 0 7px !important;
      overflow: hidden !important;
      border-radius: 9px !important;
      box-sizing: border-box !important;
    }
    .df-spotlight-chevron {
      transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      align-items: center;
      pointer-events: none;
    }
    .df-spotlight-picker-wrapper.open .df-spotlight-chevron {
      transform: rotate(180deg);
    }
    .df-spotlight-popout {
      position: absolute;
      top: 50px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(24, 24, 28, 0.94);
      backdrop-filter: blur(32px) saturate(190%);
      -webkit-backdrop-filter: blur(32px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 12px 14px;
      width: 260px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 20px 48px rgba(0,0,0,0.55);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif;
      user-select: none;
      display: none;
      flex-direction: column;
      gap: 10px;
      z-index: 35;
      pointer-events: auto !important;
      box-sizing: border-box;
      animation: appleFlyIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .df-spotlight-popout.open {
      display: flex;
    }
    .df-spotlight-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .df-spotlight-header-title {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.5px;
      color: rgba(255, 255, 255, 0.92);
      text-transform: uppercase;
    }
    .df-spotlight-header-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
    }
    .df-spotlight-header-icon svg {
      width: 18px;
      height: 18px;
      overflow: visible;
    }
    /* Mode Segmented Row */
    .df-spotlight-mode-row {
      display: flex;
      gap: 4px;
    }
    .df-spotlight-mode-btn {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      padding: 6px 2px;
      border-radius: 7px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(255, 255, 255, 0.04);
      color: rgba(255, 255, 255, 0.6);
      font-size: 9px;
      font-weight: 600;
      letter-spacing: 0.2px;
      cursor: pointer;
      transition: all 0.16s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .df-spotlight-mode-btn:hover {
      background: rgba(255, 255, 255, 0.10);
      color: rgba(255, 255, 255, 0.85);
    }
    .df-spotlight-mode-btn.active {
      background: rgba(255, 255, 255, 0.18);
      border-color: rgba(255, 255, 255, 0.3);
      color: #ffffff;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.32), 0 2px 6px rgba(0, 0, 0, 0.2);
    }
    .df-spotlight-mode-btn svg {
      width: 13px;
      height: 13px;
    }
    /* Slider Controls */
    .df-spotlight-slider-group {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .df-spotlight-slider-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .df-spotlight-slider-label {
      font-size: 10px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.55);
      width: 32px;
      flex-shrink: 0;
      letter-spacing: 0.3px;
    }
    .df-spotlight-slider-val {
      font-size: 10.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.92);
      background: rgba(255, 255, 255, 0.10);
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15);
      min-width: 38px;
      text-align: center;
      display: inline-block;
      line-height: 1.4;
      flex-shrink: 0;
    }
    .df-spotlight-range {
      flex: 1;
      -webkit-appearance: none;
      appearance: none;
      height: 4px;
      border-radius: 2px;
      background: rgba(255, 255, 255, 0.12);
      outline: none;
      cursor: pointer;
    }
    .df-spotlight-range::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #ffffff;
      border: none;
      box-shadow: 0 1px 4px rgba(0,0,0,0.4);
      cursor: pointer;
    }

    /* Temporary Capture Hide */
    .df-capture-hide {
      opacity: 0 !important;
      pointer-events: none !important;
      transition: opacity 0.04s ease !important;
    }

    /* Screen Shutter Flash Effect */
    .df-shutter-flash {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(255, 255, 255, 0.7);
      z-index: 2147483647;
      pointer-events: none;
      animation: dfFlashAnim 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }
    @keyframes dfFlashAnim {
      0% { opacity: 0.75; }
      100% { opacity: 0; }
    }

    /* Floating macOS-Style Screenshot Preview Thumbnail Card */
    .df-shot-preview-card {
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 2147483647;
      background: rgba(24, 24, 28, 0.94);
      backdrop-filter: blur(32px) saturate(190%);
      -webkit-backdrop-filter: blur(32px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 14px;
      padding: 10px 12px;
      display: flex;
      align-items: center;
      gap: 12px;
      box-shadow: 0 18px 45px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.15);
      animation: dfPreviewSlideIn 0.32s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      max-width: 340px;
      user-select: none;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif;
    }
    @keyframes dfPreviewSlideIn {
      0% { transform: translateY(30px) scale(0.92); opacity: 0; }
      100% { transform: translateY(0) scale(1); opacity: 1; }
    }
    .df-shot-thumb {
      width: 68px;
      height: 48px;
      border-radius: 8px;
      object-fit: cover;
      background: #111;
      border: 1px solid rgba(255, 255, 255, 0.15);
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      flex-shrink: 0;
    }
    .df-shot-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      flex: 1;
    }
    .df-shot-title {
      font-size: 11.5px;
      font-weight: 700;
      color: #ffffff;
      letter-spacing: 0.2px;
    }
    .df-shot-subtitle {
      font-size: 10px;
      color: rgba(255, 255, 255, 0.6);
    }
    .df-shot-btn-group {
      display: flex;
      align-items: center;
      gap: 5px;
      margin-top: 4px;
    }
    .df-shot-mini-btn {
      padding: 4px 8px;
      font-size: 10px;
      font-weight: 600;
      border-radius: 6px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.08);
      color: #ffffff;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
      transition: all 0.15s ease;
    }
    .df-shot-mini-btn:hover {
      background: rgba(255, 255, 255, 0.18);
    }
    .df-shot-mini-btn.active {
      background: rgba(255, 214, 0, 0.22);
      border-color: rgba(255, 214, 0, 0.55);
      color: #ffd600;
    }
    .df-shot-close-btn {
      width: 24px;
      height: 24px;
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border: 1px solid rgba(255, 255, 255, 0.28) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
      cursor: pointer;
      padding: 0;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      flex-shrink: 0;
    }
    .df-shot-close-btn svg {
      transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .df-shot-close-btn:hover {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border-color: rgba(255, 255, 255, 0.28) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
      transform: scale(1.08);
    }
    .df-shot-close-btn:hover svg {
      transform: none !important;
    }

    /* Ultra-Clean Apple-Style Color Studio Popout Anchored Directly Below Color Button */
    .df-popout {
      position: absolute;
      top: calc(100% + 8px);
      left: -4px;
      background: rgba(24, 24, 28, 0.95);
      backdrop-filter: blur(32px) saturate(190%);
      -webkit-backdrop-filter: blur(32px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 10px 12px 12px 12px;
      width: 242px;
      display: none;
      flex-direction: column;
      gap: 9px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 20px 48px rgba(0, 0, 0, 0.55);
      z-index: 36;
      pointer-events: auto !important;
      animation: dfPopoutFadeIn 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      transform-origin: top left;
      user-select: none;
      box-sizing: border-box;
      cursor: default !important;
    }

    .df-popout.open {
      display: flex;
    }

    .df-popout,
    .df-draw-popout,
    .df-stamp-popout,
    .df-spotlight-popout,
    .df-highlighter-popout,
    .df-shapes-popout,
    .df-laser-popout {
      cursor: default !important;
    }
    .df-popout *,
    .df-draw-popout *,
    .df-stamp-popout *,
    .df-spotlight-popout *,
    .df-highlighter-popout *,
    .df-shapes-popout *,
    .df-laser-popout * {
      cursor: default;
    }

    .df-color-seg-btn,
    .df-color-seg-btn *,
    .df-color-apply-btn,
    .df-color-apply-btn *,
    .df-color-copy-btn,
    .df-color-copy-btn *,
    .df-color-dot,
    .df-color-shade-dot,
    .df-draw-option-btn,
    .df-draw-option-btn *,
    .df-draw-preset-btn,
    .df-draw-preset-btn *,
    .df-shape-icon-btn,
    .df-shape-icon-btn *,
    .df-stamp-dot-btn,
    .df-stamp-dot-btn *,
    .df-stamp-size-btn,
    .df-stamp-size-btn *,
    .df-stamp-clear-btn,
    .df-stamp-clear-btn *,
    .df-spotlight-mode-btn,
    .df-spotlight-mode-btn *,
    .df-spotlight-range,
    .df-color-hue-slider,
    .df-color-shade-slider {
      cursor: pointer !important;
    }

    .df-color-hex-input {
      cursor: text !important;
    }

    /* Apple Segmented Switcher: Palette vs Custom */
    .df-color-segmented {
      display: flex;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 8px;
      padding: 2px;
      gap: 2px;
      position: relative;
      box-sizing: border-box;
    }

    .df-color-seg-btn {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 5px 8px;
      border-radius: 6px;
      border: none;
      background: transparent;
      color: rgba(255, 255, 255, 0.65);
      font-size: 11px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: all 0.16s cubic-bezier(0.16, 1, 0.3, 1);
      outline: none;
    }
    .df-color-seg-btn:hover {
      color: #ffffff;
    }
    .df-color-seg-btn.active {
      background: rgba(255, 255, 255, 0.16);
      color: #ffffff;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
    }

    .df-color-view {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }

    /* 4x4 Classic Palette Grid */
    .df-color-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      justify-items: center;
      padding: 2px 0;
    }

    .df-color-dot {
      width: 27px;
      height: 27px;
      border-radius: 50%;
      background-color: var(--df-dot-col);
      border: 1px solid rgba(255, 255, 255, 0.18);
      cursor: pointer;
      box-sizing: border-box;
      position: relative;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
      transition: transform 0.16s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.16s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.15s ease;
      outline: none;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .df-color-dot:hover {
      transform: scale(1.08);
      border-color: rgba(255, 255, 255, 0.65);
      z-index: 1;
    }
    .df-color-dot.selected {
      transform: scale(1.05);
      border-color: #ffffff;
      box-shadow: 0 0 0 1.5px rgba(20, 20, 24, 0.95), 0 0 0 2.8px #ffffff, 0 3px 8px rgba(0, 0, 0, 0.45);
      z-index: 2;
    }



    .df-color-wheel-circle {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: conic-gradient(from 180deg, #ff0000, #ff8000, #ffff00, #00ff00, #00ffff, #007aff, #7f00ff, #ff007f, #ff0000);
      border: 1px solid rgba(255, 255, 255, 0.4);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
      flex-shrink: 0;
    }

    /* ═══ VIEW 2: SMART PRO CUSTOM COLOR STUDIO ═══ */
    .df-color-custom-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 2px 0 4px 0;
    }

    .df-color-live-swatch {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.85);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4), inset 0 0 0 1px rgba(0, 0, 0, 0.2);
      flex-shrink: 0;
      transition: background-color 0.08s ease, transform 0.15s ease;
    }

    .df-color-hex-box {
      flex: 1;
      display: flex;
      align-items: center;
      gap: 4px;
      background: rgba(0, 0, 0, 0.35);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 8px;
      padding: 5px 8px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .df-color-hex-box:focus-within {
      border-color: rgba(255, 255, 255, 0.35);
      box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.1);
    }

    .df-color-hex-hash {
      font-size: 11px;
      font-weight: 700;
      color: rgba(255, 255, 255, 0.45);
      user-select: none;
    }

    .df-color-hex-input {
      width: 100%;
      background: transparent;
      border: none;
      outline: none;
      color: #ffffff;
      font-size: 11.5px;
      font-weight: 700;
      font-family: -apple-system, BlinkMacSystemFont, "SF Mono", Menlo, monospace;
      letter-spacing: 0.6px;
      text-transform: uppercase;
      padding: 0;
    }

    .df-color-copy-btn {
      width: 28px;
      height: 28px;
      border-radius: 7px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.10);
      color: rgba(255, 255, 255, 0.75);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: all 0.16s ease;
      outline: none;
      flex-shrink: 0;
    }
    .df-color-copy-btn:hover {
      background: rgba(255, 255, 255, 0.14);
      color: #ffffff;
      border-color: rgba(255, 255, 255, 0.22);
    }
    .df-color-copy-btn:active {
      transform: scale(0.95);
    }

    /* Sliders */
    .df-color-slider-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .df-color-slider-label-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.6);
      text-transform: uppercase;
      letter-spacing: 0.5px;
      padding: 0 1px;
    }

    .df-color-slider-val-hint {
      font-size: 10.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.92);
      background: rgba(255, 255, 255, 0.10);
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15);
      min-width: 38px;
      text-align: center;
      display: inline-block;
      line-height: 1.4;
    }

    /* Spectrum Hue Range Slider */
    .df-color-hue-slider {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 12px;
      border-radius: 6px;
      outline: none;
      margin: 0;
      cursor: pointer;
      background: linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #007aff 67%, #ff00ff 83%, #ff0000 100%);
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.4), 0 1px 0 rgba(255, 255, 255, 0.12);
    }
    .df-color-hue-slider::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #ffffff;
      border: 2px solid rgba(20, 20, 24, 0.8);
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.8);
      cursor: pointer;
      transition: transform 0.1s ease;
    }
    .df-color-hue-slider::-webkit-slider-thumb:hover {
      transform: scale(1.12);
    }

    /* Shade & Tint Range Slider */
    .df-color-shade-slider {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 12px;
      border-radius: 6px;
      outline: none;
      margin: 0;
      cursor: pointer;
      background: linear-gradient(to right, #000000 0%, #FFE600 50%, #ffffff 100%);
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.4), 0 1px 0 rgba(255, 255, 255, 0.12);
    }
    .df-color-shade-slider::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #ffffff;
      border: 2px solid rgba(20, 20, 24, 0.8);
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.8);
      cursor: pointer;
      transition: transform 0.1s ease;
    }
    .df-color-shade-slider::-webkit-slider-thumb:hover {
      transform: scale(1.12);
    }

    /* Quick Shade Dots */
    .df-color-quick-shades {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 3px 1px;
    }
    .df-color-shade-dot {
      width: 17px;
      height: 17px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.25);
      box-shadow: 0 1px 3px rgba(0,0,0,0.3);
      cursor: pointer;
      transition: transform 0.15s ease, border-color 0.15s ease;
      padding: 0;
      outline: none;
    }
    .df-color-shade-dot:hover {
      transform: scale(1.2);
      border-color: #ffffff;
    }

    /* Apply Action Button */
    .df-color-apply-btn {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 12px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.18);
      color: #ffffff;
      font-size: 11px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      transition: all 0.16s ease;
      outline: none;
      margin-top: 2px;
    }
    .df-color-apply-btn:hover {
      background: rgba(255, 255, 255, 0.22);
      border-color: rgba(255, 255, 255, 0.3);
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
      transform: translateY(-1px);
    }
    .df-color-apply-btn:active {
      transform: scale(0.98);
    }

    .df-slider-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .df-slider {
      flex: 1;
      -webkit-appearance: none;
      appearance: none;
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.18);
      outline: none;
      cursor: pointer;
    }
    .df-slider::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      cursor: pointer;
      transition: transform 0.12s ease;
    }
    .df-slider::-webkit-slider-thumb:hover {
      transform: scale(1.2);
    }
    .df-slider::-moz-range-thumb {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #ffffff;
      cursor: pointer;
      border: none;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.9);
    }
    .df-size-preview {
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .df-size-dot {
      background: #ffffff;
      border-radius: 50%;
    }

    .df-toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      color: #e2e8f0;
    }

    .df-switch {
      position: relative;
      display: inline-block;
      width: 36px;
      height: 20px;
    }
    .df-switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }
    .df-slider-round {
      position: absolute;
      cursor: pointer;
      inset: 0;
      background-color: rgba(255, 255, 255, 0.2);
      transition: .2s;
      border-radius: 20px;
    }
    .df-slider-round:before {
      position: absolute;
      content: "";
      height: 14px;
      width: 14px;
      left: 3px;
      bottom: 3px;
      background-color: white;
      transition: .2s;
      border-radius: 50%;
    }
    .df-switch input:checked + .df-slider-round {
      background-color: #34C759;
    }
    .df-switch input:checked + .df-slider-round:before {
      transform: translateX(16px);
    }

    /* Magic Stardust Burst & Slash */
    .df-stardust-burst {
      pointer-events: none !important;
      filter: drop-shadow(0 0 6px rgba(251, 191, 36, 0.9));
    }

    .df-stardust-slash-path {
      pointer-events: none !important;
      fill: none;
      stroke: #fbbf24;
      stroke-width: 3.5px;
      stroke-linecap: round;
      stroke-linejoin: round;
      filter: drop-shadow(0 0 8px #f59e0b) drop-shadow(0 0 16px rgba(251, 191, 36, 0.7));
      opacity: 0.92;
      transition: opacity 0.18s ease-out;
    }

    /* Primary Inking Pickers: Highlighter & Draw */
    .df-highlighter-picker-wrapper,
    .df-draw-picker-wrapper {
      position: relative;
      display: flex;
      align-items: center;
    }

    .df-highlighter-main-btn {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 2px !important;
      width: 50px !important;
      height: 36px !important;
      padding: 0 0 0 7px !important;
      overflow: hidden !important;
      border-radius: 9px !important;
      box-sizing: border-box !important;
    }

    #df-highlighter-active-icon {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      width: 18px !important;
      height: 18px !important;
      line-height: 0 !important;
      flex-shrink: 0 !important;
    }

    #df-highlighter-active-icon svg {
      display: block !important;
      width: 17px !important;
      height: 17px !important;
      margin: 0 !important;
    }

    .df-toolbar-wrapper:not(.df-vertical):not(.df-compact) .df-draw-main-btn {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: flex-start !important;
      gap: 5px !important;
      width: auto !important;
      min-width: 82px !important;
      height: 36px !important;
      padding: 0 0 0 8px !important;
      overflow: hidden !important;
      border-radius: 9px !important;
      box-sizing: border-box !important;
    }

    .df-toolbar-wrapper:not(.df-vertical):not(.df-compact) .df-draw-chevron-trigger {
      margin-left: auto !important;
    }

    #df-draw-active-icon {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      width: 17px !important;
      height: 17px !important;
      line-height: 0 !important;
      flex-shrink: 0 !important;
    }

    #df-draw-active-icon svg {
      display: block !important;
      width: 16px !important;
      height: 16px !important;
      margin: 0 !important;
    }

    .df-toolbar-wrapper:not(.df-vertical):not(.df-compact) .df-draw-text {
      font-size: 13px !important;
      font-weight: 600 !important;
      letter-spacing: -0.2px !important;
      color: #f5f5f7 !important;
      line-height: 1 !important;
      user-select: none !important;
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      height: 16px !important;
      margin: 0 !important;
      padding: 0 !important;
      position: relative !important;
      top: 0.5px !important;
    }

    .df-toolbar-wrapper:not(.df-vertical):not(.df-compact) .df-btn.active .df-draw-text,
    .df-toolbar-wrapper:not(.df-vertical):not(.df-compact) #df-draw-btn.active .df-draw-text {
      color: #ffffff !important;
      display: inline-flex !important;
    }

    .df-toolbar-wrapper.df-vertical .df-draw-text,
    .df-toolbar-wrapper.df-vertical * .df-draw-text,
    .df-toolbar-wrapper.df-compact .df-draw-text,
    .df-toolbar-wrapper.df-compact * .df-draw-text {
      display: none !important;
      visibility: hidden !important;
      width: 0 !important;
      height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      position: absolute !important;
      pointer-events: none !important;
    }

    .df-chevron-trigger,
    .df-chevron-trigger * {
      cursor: pointer !important;
    }
    .df-chevron-trigger {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 100%;
      padding: 0 2px;
      margin: 0;
      border-radius: 0 8px 8px 0;
      color: rgba(255, 255, 255, 0.7) !important;
      opacity: 0.75;
      transition: background-color 0.15s ease, opacity 0.15s ease, color 0.15s ease;
      z-index: 2;
      flex-shrink: 0;
      box-sizing: border-box;
    }
    .df-chevron-trigger:hover {
      opacity: 1;
      color: #ffffff !important;
      background: rgba(255, 255, 255, 0.18);
    }
    .df-btn.active .df-chevron-trigger {
      opacity: 0.85;
      color: rgba(255, 255, 255, 0.85) !important;
    }
    .df-btn.active .df-chevron-trigger:hover {
      background: rgba(255, 255, 255, 0.25);
      color: #ffffff !important;
    }

    .df-chevron-icon {
      transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      align-items: center;
      pointer-events: none;
    }
    .df-draw-picker-wrapper.open .df-chevron-icon,
    .df-highlighter-picker-wrapper.open .df-chevron-icon,
    .df-shape-picker-wrapper.open .df-chevron-icon,
    .df-stamp-picker-wrapper.open .df-chevron-icon,
    .df-laser-picker-wrapper.open .df-chevron-icon,
    .df-spotlight-picker-wrapper.open .df-chevron-icon,
    #df-toolbar-wrapper:has(#df-highlighter-popout.open) .df-highlighter-chevron,
    .df-highlighter-popout.open ~ .df-highlighter-picker-wrapper .df-highlighter-chevron,
    .df-highlighter-picker-wrapper.open .df-highlighter-chevron {
      transform: rotate(180deg);
    }

    /* Draw Styles Popout (Apple Glass) */
    .df-draw-popout {
      position: absolute;
      top: 50px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(24, 24, 28, 0.95);
      backdrop-filter: blur(32px) saturate(190%);
      -webkit-backdrop-filter: blur(32px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 12px 14px 14px 14px;
      width: 232px;
      display: none;
      flex-direction: column;
      gap: 10px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 20px 48px rgba(0, 0, 0, 0.55);
      z-index: 36;
      pointer-events: auto !important;
      animation: appleFlyIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      user-select: none;
      box-sizing: border-box;
    }
    .df-draw-popout.open {
      display: flex;
    }

    .df-draw-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .df-draw-header-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      color: rgba(255, 255, 255, 0.7);
    }

    .df-draw-slider-val {
      font-size: 10.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.92);
      background: rgba(255, 255, 255, 0.10);
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15);
      min-width: 38px;
      text-align: center;
      display: inline-block;
      line-height: 1.4;
    }

    /* Pen Mode Toggle (Smooth vs Vanishing) */
    .df-draw-mode-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
    }

    .df-draw-option-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 7px 8px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: rgba(255, 255, 255, 0.8);
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.16s ease;
    }
    .df-draw-option-btn:hover {
      background: rgba(255, 255, 255, 0.12);
      color: #ffffff;
      transform: translateY(-1px);
    }
    .df-draw-option-btn.active {
      background: rgba(255, 255, 255, 0.20) !important;
      border-color: rgba(255, 255, 255, 0.32) !important;
      color: #ffffff !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.40), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }

    /* Live Preview Ribbon */
    .df-draw-preview-container {
      width: 100%;
      height: 38px;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.08);
      overflow: hidden;
    }

    .df-draw-preview-svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    #df-draw-preview-path {
      transition: stroke 0.15s ease, stroke-width 0.15s ease, filter 0.15s ease;
    }

    /* Preset Thickness Buttons */
    .df-draw-presets-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 5px;
    }

    .df-draw-preset-btn {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 6px 2px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: rgba(255, 255, 255, 0.75);
      font-size: 10px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.16s ease;
    }

    .df-draw-preset-btn:hover {
      background: rgba(255, 255, 255, 0.12);
      color: #ffffff;
      transform: translateY(-1px);
    }

    .df-draw-preset-btn.active {
      background: rgba(255, 255, 255, 0.20) !important;
      border-color: rgba(255, 255, 255, 0.32) !important;
      color: #ffffff !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.40), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }

    .df-draw-preset-dot {
      border-radius: 50%;
      background: currentColor;
      box-shadow: 0 0 4px currentColor;
    }

    /* Slider Box */
    .df-draw-slider-box {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding-top: 6px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    .df-draw-slider-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.65);
    }

    .df-draw-slider-range-hint {
      font-size: 9.5px;
      color: rgba(255, 255, 255, 0.4);
    }

    .df-draw-range-input {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 4px;
      border-radius: 2px;
      background: rgba(255, 255, 255, 0.18);
      outline: none;
      cursor: pointer;
      margin: 4px 0 2px 0;
      padding: 0;
    }

    .df-draw-range-input::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #ffffff;
      cursor: pointer;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      transition: transform 0.12s ease;
    }

    .df-draw-range-input::-webkit-slider-thumb:hover {
      transform: scale(1.2);
    }

    .df-draw-range-input::-moz-range-thumb {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #ffffff;
      cursor: pointer;
      border: none;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.9);
    }

    .df-highlighter-popout {
      position: absolute;
      top: 50px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(24, 24, 28, 0.95);
      backdrop-filter: blur(32px) saturate(190%);
      -webkit-backdrop-filter: blur(32px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 12px 14px 14px 14px;
      width: 232px;
      display: none;
      flex-direction: column;
      gap: 10px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 20px 48px rgba(0, 0, 0, 0.55);
      z-index: 36;
      pointer-events: auto !important;
      animation: appleFlyIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      user-select: none;
      box-sizing: border-box;
    }

    .df-highlighter-popout.open {
      display: flex;
    }

    .df-hl-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .df-hl-header-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      color: rgba(255, 255, 255, 0.7);
    }

    .df-hl-slider-val {
      font-size: 10.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.92);
      background: rgba(255, 255, 255, 0.10);
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15);
      min-width: 38px;
      text-align: center;
      display: inline-block;
      line-height: 1.4;
    }

    .df-hl-preview-container {
      width: 100%;
      height: 38px;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.08);
      overflow: hidden;
    }

    .df-hl-preview-svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    #df-hl-preview-path {
      transition: stroke 0.15s ease, stroke-width 0.15s ease;
    }

    .df-hl-presets-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 5px;
    }

    .df-hl-preset-btn {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 6px 2px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.08);
      color: rgba(255, 255, 255, 0.75);
      font-size: 10px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.16s ease;
    }

    .df-hl-preset-btn:hover {
      background: rgba(255, 255, 255, 0.12);
      color: #ffffff;
      transform: translateY(-1px);
    }

    .df-hl-preset-btn.active {
      background: rgba(255, 255, 255, 0.20) !important;
      border-color: rgba(255, 255, 255, 0.32) !important;
      color: #ffffff !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.40), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }

    .df-hl-preset-dot {
      border-radius: 50%;
      background: currentColor;
      box-shadow: 0 0 4px currentColor;
    }

    .df-hl-slider-box {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding-top: 6px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    .df-hl-slider-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.65);
    }

    .df-hl-slider-range-hint {
      font-size: 9.5px;
      color: rgba(255, 255, 255, 0.4);
    }

    .df-hl-range-input {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 4px;
      border-radius: 2px;
      background: rgba(255, 255, 255, 0.18);
      outline: none;
      cursor: pointer;
      margin: 4px 0 2px 0;
      padding: 0;
    }

    .df-hl-range-input::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #ffffff;
      cursor: pointer;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      transition: transform 0.12s ease;
    }

    .df-hl-range-input::-webkit-slider-thumb:hover {
      transform: scale(1.2);
    }

    .df-hl-range-input::-moz-range-thumb {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #ffffff;
      cursor: pointer;
      border: none;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.9);
    }

    /* Highlighter Stroke Classes */
    .df-highlighter-stroke {
      mix-blend-mode: normal !important;
      pointer-events: auto;
    }
    .df-highlighter-stroke.df-hl-text-only {
      stroke-linecap: square !important;
      stroke-linejoin: miter !important;
    }
    .df-highlighter-stroke.df-hl-freehand {
      stroke-linecap: round !important;
      stroke-linejoin: round !important;
    }

    /* Advanced Presenter Laser Studio Popout & Cursor */
    .df-draw-laser, .df-draw-laser * {
      cursor: var(--df-cur-laser), default !important;
    }
    .df-spotlight-popout {
      cursor: default;
    }
    /* Laser Tool Picker, Chevron & Glowing Dot */
    .df-laser-picker-wrapper {
      position: relative;
      display: flex;
      align-items: center;
    }

    .df-laser-main-btn {
      position: relative;
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 2px !important;
      width: 50px !important;
      height: 36px !important;
      padding: 0 0 0 7px !important;
      overflow: hidden !important;
      border-radius: 9px !important;
      box-sizing: border-box !important;
    }

    .df-laser-chevron {
      transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      align-items: center;
      pointer-events: none;
    }
    #df-toolbar-wrapper:has(#df-laser-popout.open) .df-laser-chevron,
    .df-laser-popout.open ~ .df-laser-picker-wrapper .df-laser-chevron,
    .df-laser-picker-wrapper.open .df-laser-chevron {
      transform: rotate(180deg);
    }

    /* Apple Classic Laser Studio Popout */
    .df-laser-popout {
      position: absolute;
      top: 50px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(24, 24, 28, 0.94);
      backdrop-filter: blur(32px) saturate(190%);
      -webkit-backdrop-filter: blur(32px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 12px 14px;
      width: 250px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 20px 48px rgba(0,0,0,0.55);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif;
      user-select: none;
      display: none;
      flex-direction: column;
      gap: 10px;
      z-index: 35;
      pointer-events: auto !important;
      box-sizing: border-box;
      animation: appleFlyIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .df-laser-popout.open {
      display: flex;
    }
    .df-laser-top-bar {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      padding: 1px 0;
    }
    .df-laser-header-title {
      font-size: 12px;
      font-weight: 600;
      color: #ffffff;
      display: flex;
      align-items: center;
      gap: 7px;
      letter-spacing: 0.2px;
    }
    .df-laser-header-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #10b981;
      transition: color 0.18s ease;
    }

    /* Live Laser Ribbon Preview Container */
    .df-laser-preview-container {
      width: 100%;
      height: 38px;
      background: rgba(0, 0, 0, 0.35);
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      box-shadow: inset 0 1px 3px rgba(0,0,0,0.4);
    }
    .df-laser-preview-svg {
      width: 100%;
      height: 100%;
    }

    /* Laser Mode Row (Segmented Pills: Beam, Dot, Aura) */
    .df-laser-mode-row {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 4px;
      background: rgba(255, 255, 255, 0.05);
      padding: 3px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.06);
    }
    .df-laser-mode-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 6px 2px;
      border-radius: 6px;
      background: transparent;
      border: none;
      color: rgba(255, 255, 255, 0.65);
      font-size: 11px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.16s ease;
      outline: none;
    }
    .df-laser-mode-btn:hover {
      color: #ffffff;
      background: rgba(255, 255, 255, 0.08);
    }
    .df-laser-mode-btn.active {
      background: rgba(255, 255, 255, 0.20) !important;
      border: 1px solid rgba(255, 255, 255, 0.32) !important;
      color: #ffffff !important;
      font-weight: 600 !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.40), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }

    /* Executive Laser Swatches (Clean Apple Concentric Ring Selection) */
    .df-laser-palette-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 6px;
    }
    .df-laser-theme-swatch {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.22);
      cursor: pointer;
      background: var(--swatch-col);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
      transition: transform 0.14s ease, box-shadow 0.14s ease;
      padding: 0;
      outline: none;
      flex-shrink: 0;
      position: relative;
    }
    .df-laser-theme-swatch:hover {
      transform: scale(1.08);
      box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.3);
    }
    .df-laser-theme-swatch.active {
      transform: none;
      border-color: transparent;
      box-shadow: 0 0 0 2px #18181b, 0 0 0 3.5px rgba(255, 255, 255, 0.95);
    }

    /* Single Precision Apple Slider */
    .df-laser-slider-box {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 2px;
    }
    .df-laser-slider-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10.5px;
      color: rgba(255, 255, 255, 0.6);
      font-weight: 500;
    }
    .df-laser-slider-val {
      font-size: 10.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.92);
      background: rgba(255, 255, 255, 0.10);
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15);
      min-width: 38px;
      text-align: center;
      display: inline-block;
      line-height: 1.4;
    }
    .df-laser-range-input {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 4px;
      background: rgba(255, 255, 255, 0.14);
      border-radius: 2px;
      outline: none;
      cursor: pointer;
    }
    .df-laser-range-input::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      cursor: pointer;
      transition: transform 0.1s ease;
    }
    .df-laser-range-input::-webkit-slider-thumb:hover {
      transform: scale(1.25);
    }
    .df-laser-range-input::-moz-range-thumb {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      cursor: pointer;
      border: none;
    }

    /* Shapes Tool & Popout Flyout */
    .df-shape-picker-wrapper {
      position: relative;
      display: flex;
      align-items: center;
    }

    .df-shape-main-btn {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 2px !important;
      width: 50px !important;
      height: 36px !important;
      padding: 0 0 0 7px !important;
      overflow: hidden !important;
      border-radius: 9px !important;
      box-sizing: border-box !important;
    }

    .df-shape-chevron {
      transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      align-items: center;
      pointer-events: none;
    }
    #df-shapes-popout.open ~ .df-shape-picker-wrapper .df-shape-chevron,
    #df-toolbar-wrapper:has(#df-shapes-popout.open) .df-shape-chevron,
    .df-shape-picker-wrapper.open .df-shape-chevron {
      transform: rotate(180deg);
    }

    /* Ultra-Clean Modern Apple Shapes Popout */
    .df-shapes-popout {
      position: absolute;
      top: 50px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(22, 22, 26, 0.94);
      backdrop-filter: blur(32px) saturate(190%);
      -webkit-backdrop-filter: blur(32px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 10px 12px;
      width: 216px;
      display: none;
      flex-direction: column;
      gap: 10px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 20px 48px rgba(0, 0, 0, 0.55);
      z-index: 35;
      pointer-events: auto !important;
      animation: appleFlyIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      user-select: none;
      box-sizing: border-box;
    }

    .df-shapes-popout.open {
      display: flex;
    }

    /* Style Mode: Apple Segmented Pill Switch (Outline / Fill) */
    .df-shapes-segmented {
      display: flex;
      background: rgba(255, 255, 255, 0.07);
      border-radius: 8px;
      padding: 2.5px;
      gap: 2px;
    }

    .df-shapes-seg-btn {
      flex: 1;
      padding: 4px 0;
      border: none;
      background: transparent;
      color: rgba(255, 255, 255, 0.6);
      font-size: 11px;
      font-weight: 600;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      text-align: center;
    }

    .df-shapes-seg-btn:hover {
      color: #ffffff;
    }

    .df-shapes-seg-btn.active {
      background: rgba(255, 255, 255, 0.16);
      color: #ffffff;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
    }

    /* Clean Shapes Icon Grid (5x2 in Outline mode, 3x2 in Fill mode without lines/arrows/curves) */
    .df-shapes-icon-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 4px;
    }

    .df-shapes-popout.df-fill-mode .df-shapes-icon-grid {
      grid-template-columns: repeat(3, 1fr);
    }

    .df-shapes-popout.df-fill-mode .df-shape-icon-btn[data-shape-id="arrow"],
    .df-shapes-popout.df-fill-mode .df-shape-icon-btn[data-shape-id="double-arrow"],
    .df-shapes-popout.df-fill-mode .df-shape-icon-btn[data-shape-id="line"],
    .df-shapes-popout.df-fill-mode .df-shape-icon-btn[data-shape-id="curve"] {
      display: none !important;
    }

    .df-shapes-popout.df-fill-mode .df-shape-icon-btn svg rect,
    .df-shapes-popout.df-fill-mode .df-shape-icon-btn svg circle,
    .df-shapes-popout.df-fill-mode .df-shape-icon-btn svg polygon,
    .df-shapes-popout.df-fill-mode .df-shape-icon-btn svg path {
      fill: currentColor;
      fill-opacity: 0.25;
    }

    .df-shape-icon-btn {
      width: 100%;
      height: 36px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 9px;
      background: transparent;
      border: 1px solid transparent;
      color: rgba(255, 255, 255, 0.72);
      cursor: pointer;
      transition: all 0.15s cubic-bezier(0.16, 1, 0.3, 1);
      padding: 0;
      margin: 0;
      box-sizing: border-box;
    }

    .df-shape-icon-btn:hover {
      background: rgba(255, 255, 255, 0.09);
      color: #ffffff;
      transform: translateY(-1px);
    }

    .df-shape-icon-btn.active-shape {
      background: rgba(255, 255, 255, 0.20) !important;
      border: 1px solid rgba(255, 255, 255, 0.32) !important;
      color: #ffffff !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.42), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }

    .df-shape-icon-btn svg {
      width: 18px;
      height: 18px;
      transition: transform 0.15s ease;
      stroke-width: 2px;
    }

    .df-shape-icon-btn:hover svg {
      transform: scale(1.12);
    }

    /* Sleek Thickness Row */
    .df-shapes-thickness-box {
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding-top: 7px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    .df-shapes-slider-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.65);
    }

    .df-shapes-slider-val {
      font-size: 10.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.92);
      background: rgba(255, 255, 255, 0.10);
      padding: 2px 8px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15);
      min-width: 38px;
      text-align: center;
      display: inline-block;
      line-height: 1.4;
    }

    .df-shapes-range-input {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 4px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.18);
      outline: none;
      cursor: pointer;
      margin: 3px 0 1px 0;
      padding: 0;
    }

    .df-shapes-range-input::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 13px;
      height: 13px;
      border-radius: 50%;
      background: #ffffff;
      cursor: pointer;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      transition: transform 0.12s ease;
    }

    .df-shapes-range-input::-webkit-slider-thumb:hover {
      transform: scale(1.2);
    }

    .df-shapes-range-input::-moz-range-thumb {
      width: 13px;
      height: 13px;
      border-radius: 50%;
      background: #ffffff;
      cursor: pointer;
      border: none;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), 0 0 1px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.9);
    }

    /* Review Stamps & Stickers Tool & Popout */
    .df-stamp-picker-wrapper {
      position: relative;
      display: flex;
      align-items: center;
    }

    .df-stamp-main-btn {
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 2px !important;
      width: 50px !important;
      height: 36px !important;
      padding: 0 0 0 7px !important;
      overflow: hidden !important;
      border-radius: 9px !important;
      box-sizing: border-box !important;
    }

    .df-stamp-active-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      pointer-events: none !important;
    }

    .df-stamp-active-icon svg {
      width: 19px;
      height: 19px;
      pointer-events: none !important;
    }

    .df-stamp-chevron {
      transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      display: flex;
      align-items: center;
      pointer-events: none;
    }
    #df-stamp-popout.open ~ .df-stamp-picker-wrapper .df-stamp-chevron,
    #df-toolbar-wrapper:has(#df-stamp-popout.open) .df-stamp-chevron,
    .df-stamp-picker-wrapper.open .df-stamp-chevron {
      transform: rotate(180deg);
    }

    /* Ultra-Clean Modern Apple Stamps Popout */
    .df-stamp-popout {
      position: absolute;
      top: calc(100% + 8px);
      left: 50%;
      transform: translateX(-50%);
      background: rgba(22, 22, 26, 0.95);
      backdrop-filter: blur(32px) saturate(190%);
      -webkit-backdrop-filter: blur(32px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 11px 13px;
      width: 220px;
      display: none;
      flex-direction: column;
      gap: 9px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 20px 48px rgba(0, 0, 0, 0.55);
      z-index: 35;
      pointer-events: auto !important;
      animation: appleFlyIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      user-select: none;
      box-sizing: border-box;
    }

    .df-stamp-popout.open {
      display: flex;
    }

    .df-stamp-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .df-stamp-header-title {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.6px;
      color: rgba(255, 255, 255, 0.85);
      text-transform: uppercase;
    }

    .df-stamp-clear-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 10px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.72);
      background: rgba(255, 255, 255, 0.05);
      border: 0.5px solid rgba(255, 255, 255, 0.10);
      padding: 2.5px 8px;
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .df-stamp-clear-btn:hover {
      color: #ff6961;
      background: rgba(255, 59, 48, 0.14);
      border-color: rgba(255, 59, 48, 0.32);
      transform: translateY(-0.5px);
    }

    .df-stamp-clear-btn:active {
      transform: scale(0.95);
    }

    /* 4x3 Reactions Grid */
    .df-stamp-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 6px;
    }

    .df-stamp-dot-btn {
      width: 44px;
      height: 40px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.03);
      border: 0.5px solid rgba(255, 255, 255, 0.06);
      cursor: pointer;
      transition: all 0.15s cubic-bezier(0.16, 1, 0.3, 1);
      padding: 0;
      margin: 0;
      box-sizing: border-box;
    }

    .df-stamp-dot-btn:hover {
      background: rgba(255, 255, 255, 0.09);
      border-color: rgba(255, 255, 255, 0.14);
      transform: translateY(-1px);
    }

    .df-stamp-dot-btn.active-stamp {
      background: rgba(255, 255, 255, 0.13) !important;
      border: 1px solid rgba(255, 255, 255, 0.34) !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 2px 6px rgba(0, 0, 0, 0.20) !important;
      transform: none;
    }

    .df-stamp-dot-btn svg {
      width: 22px;
      height: 22px;
      transition: transform 0.15s ease;
    }

    .df-stamp-dot-btn:hover svg {
      transform: scale(1.1);
    }

    /* Stamp Size Segmented Bar */
    .df-stamp-size-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 6px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
    }

    .df-stamp-size-label {
      font-size: 10.5px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.65);
    }

    .df-stamp-size-segmented {
      display: flex;
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 7px;
      padding: 2px;
      gap: 2px;
    }

    .df-stamp-size-btn {
      padding: 2px 10px;
      border-radius: 5px;
      border: none;
      background: transparent;
      color: rgba(255, 255, 255, 0.65);
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .df-stamp-size-btn:hover {
      color: #ffffff;
    }

    .df-stamp-size-btn.active {
      background: rgba(255, 255, 255, 0.18);
      color: #ffffff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
    }

    /* Spring Stamp Drop Animation on Canvas */
    @keyframes dfStampDrop {
      0% {
        transform: scale(0.35);
        opacity: 0;
      }
      65% {
        transform: scale(1.12);
        opacity: 1;
      }
      100% {
        transform: scale(1);
        opacity: 1;
      }
    }

    .df-stamp-item {
      animation: dfStampDrop 0.22s cubic-bezier(0.175, 0.885, 0.32, 1.275);
      transform-box: fill-box;
      transform-origin: center center;
    }

    /* Minimized Badge (Apple Dynamic Island Capsule) */
    @keyframes df-capsule-pop {
      0% {
        opacity: 0;
        transform: scale(0.88) translateY(-4px);
      }
      100% {
        opacity: 1;
        transform: scale(1) translateY(0);
      }
    }

    .df-minimized-badge {
      position: fixed;
      top: 18px;
      left: 20px;
      z-index: 2147483647 !important;
      pointer-events: auto !important;
      background: rgba(18, 18, 22, 0.88);
      backdrop-filter: blur(28px) saturate(190%);
      -webkit-backdrop-filter: blur(28px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: #ffffff;
      padding: 4px 6px 4px 5px;
      height: 38px;
      box-sizing: border-box;
      border-radius: 999px;
      cursor: -webkit-grab !important;
      cursor: grab !important;
      cursor: var(--df-cur-grab, grab) !important;
      touch-action: none !important;
      display: none;
      align-items: center;
      gap: 0px;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
      box-shadow: 0 12px 32px -4px rgba(0, 0, 0, 0.55), 0 4px 12px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.22);
      user-select: none !important;
      -webkit-user-select: none !important;
      transition: box-shadow 0.2s ease, background 0.2s ease, border-color 0.2s ease, transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .df-minimized-badge:hover {
      background: rgba(24, 24, 30, 0.94);
      border-color: rgba(255, 255, 255, 0.22);
      box-shadow: 0 16px 40px -4px rgba(0, 0, 0, 0.65), 0 6px 16px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.3);
      transform: translateY(-1px);
    }
    .df-minimized-badge.dragging {
      cursor: -webkit-grabbing !important;
      cursor: grabbing !important;
      cursor: var(--df-cur-grabbing, grabbing) !important;
      transition: none !important;
      background: rgba(28, 28, 36, 0.98);
      border-color: rgba(255, 255, 255, 0.35);
      box-shadow: 0 20px 48px rgba(0, 0, 0, 0.75), inset 0 1px 1px rgba(255, 255, 255, 0.35);
      transform: scale(1.04) !important;
    }
    .df-minimized-badge.open {
      display: inline-flex;
      animation: df-capsule-pop 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }

    .df-min-expand-area {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      cursor: pointer;
      padding: 0 4px 0 1px;
    }

    .df-min-logo-chip {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      background: transparent !important;
      border: none !important;
      box-shadow: none !important;
      padding: 0;
      margin: 0;
    }
    .df-min-logo-img {
      width: 25px;
      height: 25px;
      border-radius: 50%;
      border: none !important;
      outline: none !important;
      box-shadow: none !important;
      pointer-events: none;
      filter: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.45));
      transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.22s ease;
    }
    .df-minimized-badge:hover .df-min-logo-img {
      transform: scale(1.08);
      filter: drop-shadow(0 2px 8px rgba(255, 59, 48, 0.45));
    }

    .df-min-info {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .df-min-title {
      font-size: 12.5px;
      font-weight: 650;
      color: #ffffff;
      letter-spacing: -0.2px;
      line-height: 1;
    }
    .df-min-pill-action {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2.5px 7px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: rgba(255, 255, 255, 0.72);
      font-size: 11px;
      font-weight: 500;
      line-height: 1;
      transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .df-minimized-badge:hover .df-min-pill-action {
      background: rgba(255, 255, 255, 0.16);
      border-color: rgba(255, 255, 255, 0.22);
      color: #ffffff;
    }
    .df-min-expand-icon {
      width: 9px;
      height: 9px;
      stroke-width: 2.5;
      transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .df-minimized-badge:hover .df-min-expand-icon {
      transform: scale(1.15) translate(0.5px, -0.5px);
    }

    .df-min-divider {
      width: 1px;
      height: 16px;
      background: rgba(255, 255, 255, 0.12);
      margin: 0 4px 0 2px;
      border-radius: 1px;
      flex-shrink: 0;
    }

    .df-min-close-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.10);
      color: rgba(255, 255, 255, 0.65);
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      box-sizing: border-box;
      flex-shrink: 0;
      padding: 0;
      outline: none;
    }
    .df-min-close-btn svg {
      width: 10px;
      height: 10px;
      transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .df-min-close-btn:hover {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border-color: rgba(255, 255, 255, 0.35) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
      transform: scale(1.1);
    }
    .df-min-close-btn:active {
      transform: scale(0.95);
    }
    /* Apple Floating Note Editor Card */
    .df-text-editor-card {
      position: absolute;
      background: rgba(20, 20, 24, 0.94);
      backdrop-filter: blur(28px) saturate(190%);
      -webkit-backdrop-filter: blur(28px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 12px;
      padding: 8px 10px 6px 10px;
      width: 280px;
      box-shadow: 0 20px 48px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.4);
      z-index: 2147483646;
      display: flex;
      flex-direction: column;
      gap: 6px;
      animation: dfPopoutFadeIn 0.16s cubic-bezier(0.16, 1, 0.3, 1);
      box-sizing: border-box;
      pointer-events: auto !important;
    }

    .df-text-textarea {
      width: 100%;
      min-height: 34px;
      max-height: 160px;
      background: transparent;
      border: none;
      outline: none;
      resize: none;
      padding: 0;
      margin: 0;
      color: #ffffff;
      font-size: 14px !important;
      font-weight: 500;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
      line-height: 1.4;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-word;
      pointer-events: auto !important;
      user-select: text !important;
      -webkit-user-select: text !important;
    }

    .df-text-textarea::placeholder {
      color: rgba(255, 255, 255, 0.35);
      font-size: 13px;
    }

    .df-text-card-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-top: 5px;
      border-top: 1px solid rgba(255, 255, 255, 0.10);
      user-select: none;
    }

    .df-text-card-hint {
      font-size: 9.5px;
      color: rgba(255, 255, 255, 0.45);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
      letter-spacing: -0.1px;
    }

    .df-text-card-actions {
      display: flex;
      align-items: center;
      gap: 5px;
    }

    .df-text-action-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.09);
      color: rgba(255, 255, 255, 0.82);
      cursor: pointer;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      padding: 0;
      box-sizing: border-box;
    }
    .df-text-action-btn svg {
      transition: transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1);
    }

    #df-text-cancel-btn {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border-color: rgba(255, 255, 255, 0.28) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
    }
    #df-text-cancel-btn:hover {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border-color: rgba(255, 255, 255, 0.28) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
      transform: scale(1.08);
    }
    #df-text-cancel-btn:hover svg {
      transform: none !important;
    }

    .df-text-action-btn.df-save-btn {
      background: linear-gradient(135deg, #34c759 0%, #10b981 100%) !important;
      border-color: rgba(255, 255, 255, 0.32) !important;
      color: #ffffff !important;
      box-shadow: 0 2px 8px rgba(16, 185, 129, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
    }
    .df-text-action-btn.df-save-btn:hover {
      background: linear-gradient(135deg, #30d158 0%, #059669 100%) !important;
      box-shadow: 0 4px 12px rgba(16, 185, 129, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.45) !important;
      transform: scale(1.08);
    }

    .df-text-font-pill-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 25px;
      padding: 0 8px 0 6px;
      border-radius: 7px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: rgba(255, 255, 255, 0.92);
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      user-select: none;
      outline: none;
      transition: all 0.16s ease;
      box-sizing: border-box;
      max-width: 175px;
    }

    .df-text-font-pill-btn:hover {
      background: rgba(255, 255, 255, 0.14);
      border-color: rgba(255, 255, 255, 0.28);
      color: #ffffff;
      transform: translateY(-0.5px);
    }

    .df-text-font-pill-btn:active,
    .df-text-font-pill-btn.active {
      background: rgba(10, 132, 255, 0.22);
      border-color: rgba(10, 132, 255, 0.45);
      color: #ffffff;
    }

    .df-text-font-pill-icon {
      font-size: 10px;
      font-weight: 700;
      color: #0a84ff;
      letter-spacing: -0.4px;
      line-height: 1;
      padding: 2px 4px;
      background: rgba(10, 132, 255, 0.15);
      border-radius: 4px;
      flex-shrink: 0;
    }

    .df-text-font-pill-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      line-height: 1;
      font-size: 11.5px;
      letter-spacing: -0.1px;
      flex: 1;
    }

    .df-text-font-pill-chevron {
      color: rgba(255, 255, 255, 0.5);
      flex-shrink: 0;
      transition: transform 0.16s ease;
    }

    .df-text-font-pill-btn.active .df-text-font-pill-chevron {
      transform: rotate(180deg);
      color: #0a84ff;
    }

    /* Floating Font Picker Popover attached to Note Editor Card */
    .df-text-card-font-popover {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      background: rgba(18, 18, 24, 0.96);
      backdrop-filter: blur(28px) saturate(190%);
      -webkit-backdrop-filter: blur(28px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 12px;
      padding: 5px;
      width: 250px;
      max-height: 230px;
      overflow-y: auto;
      overscroll-behavior: contain !important;
      overscroll-behavior-y: contain !important;
      -webkit-overflow-scrolling: touch;
      display: flex;
      flex-direction: column;
      gap: 3px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.18);
      z-index: 2147483647;
      pointer-events: auto !important;
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
      animation: dfPopoutFadeIn 0.15s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .df-text-card-font-popover.flipped-top {
      top: auto;
      bottom: calc(100% + 6px);
    }

    .df-text-card-font-popover::-webkit-scrollbar {
      width: 5px;
    }
    .df-text-card-font-popover::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.2);
      border-radius: 3px;
    }

    /* Fallback inline text box */
    .df-text-input-box {
      position: absolute;
      background: rgba(22, 22, 26, 0.94);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(255, 255, 255, 0.32);
      border-radius: 8px;
      padding: 6px 10px;
      color: #ffffff;
      outline: none;
      font-family: inherit;
      resize: both;
      overflow: hidden;
      min-width: 140px;
      min-height: 38px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.2), 0 0 0 1px rgba(255, 255, 255, 0.15);
      z-index: 2147483646;
      line-height: 1.4;
      pointer-events: auto !important;
      user-select: text !important;
      -webkit-user-select: text !important;
    }

    /* Toast (Apple Dynamic Island Capsule - Ultra-compact, Silky Spring Glide) */
    .df-toast {
      position: fixed;
      bottom: 22px;
      left: 50%;
      transform: translateX(-50%) translateY(22px) scale(0.92);
      opacity: 0;
      visibility: hidden;
      background: rgba(18, 18, 22, 0.88);
      backdrop-filter: blur(28px) saturate(190%);
      -webkit-backdrop-filter: blur(28px) saturate(190%);
      border: 0.5px solid rgba(255, 255, 255, 0.18);
      color: #f5f5f7;
      padding: 5px 14px;
      height: 28px;
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 999px;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif;
      font-size: 11.5px;
      font-weight: 500;
      letter-spacing: -0.05px;
      white-space: nowrap;
      box-shadow: 0 10px 28px -4px rgba(0, 0, 0, 0.45), 0 2px 6px rgba(0, 0, 0, 0.2), inset 0 0.5px 0.5px rgba(255, 255, 255, 0.28);
      transition: transform 0.24s cubic-bezier(0.4, 0, 1, 1), opacity 0.2s ease, visibility 0.24s;
      z-index: 2147483655 !important;
      pointer-events: none;
      user-select: none;
    }
    .df-toast.show {
      transform: translateX(-50%) translateY(0) scale(1);
      opacity: 1;
      visibility: visible;
      transition: transform 0.32s cubic-bezier(0.175, 0.885, 0.32, 1.15), opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1), visibility 0s;
    }


    /* ═══════════════════════════════════════════════════════════════════════
       SHAPE TRANSFORM OVERLAY & FLOATING ACTION BAR
       ═══════════════════════════════════════════════════════════════════════ */
    .df-transform-overlay {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
      z-index: 2147483646;
    }

    .df-selection-box {
      position: fixed;
      border: 1.5px solid rgba(255, 255, 255, 0.55);
      border-radius: 8px;
      background: transparent;
      box-sizing: border-box;
      pointer-events: none;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.45);
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
    }

    .df-selection-drag-area {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      cursor: move !important;
      pointer-events: auto !important;
    }

    .df-resize-handle {
      position: absolute;
      width: 8.5px;
      height: 8.5px;
      background: #ffffff;
      border: 1.5px solid #18181b;
      border-radius: 50%;
      pointer-events: auto !important;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
      transition: transform 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
      z-index: 10;
      box-sizing: border-box;
    }

    .df-resize-handle::before {
      content: '';
      position: absolute;
      top: -6px;
      left: -6px;
      right: -6px;
      bottom: -6px;
      border-radius: 50%;
    }

    .df-resize-handle:hover {
      transform: scale(1.28);
      background: #18181b;
      border-color: #ffffff;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
    }

    .df-handle-nw { top: -5px; left: -5px; cursor: nwse-resize !important; }
    .df-handle-n  { top: -5px; left: calc(50% - 4.25px); cursor: ns-resize !important; }
    .df-handle-ne { top: -5px; right: -5px; cursor: nesw-resize !important; }
    .df-handle-e  { top: calc(50% - 4.25px); right: -5px; cursor: ew-resize !important; }
    .df-handle-se { bottom: -5px; right: -5px; cursor: nwse-resize !important; }
    .df-handle-s  { bottom: -5px; left: calc(50% - 4.25px); cursor: ns-resize !important; }
    .df-handle-sw { bottom: -5px; left: -5px; cursor: nesw-resize !important; }
    .df-handle-w  { top: calc(50% - 4.25px); left: -5px; cursor: ew-resize !important; }

    /* Interactive 360° Rotation Handle & Stem */
    .df-rotate-handle {
      position: absolute;
      left: 50%;
      top: -27px;
      transform: translateX(-50%);
      display: flex;
      flex-direction: column;
      align-items: center;
      cursor: grab !important;
      z-index: 25;
      pointer-events: auto !important;
      user-select: none;
    }

    .df-rotate-handle:active,
    .df-rotate-handle.rotating {
      cursor: grabbing !important;
    }

    .df-rotate-knob {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #18181b;
      border: 1.8px solid #0A84FF;
      color: #0A84FF;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(10, 132, 255, 0.3);
      transition: transform 0.12s ease, background 0.12s ease, border-color 0.12s ease, color 0.12s ease, box-shadow 0.12s ease;
      box-sizing: border-box;
      pointer-events: auto !important;
      cursor: grab !important;
    }

    .df-rotate-knob svg {
      width: 10px;
      height: 10px;
      display: block;
      pointer-events: none;
    }

    .df-rotate-handle:hover .df-rotate-knob,
    .df-rotate-handle.rotating .df-rotate-knob {
      transform: scale(1.18);
      background: #0A84FF;
      border-color: #FFFFFF;
      color: #FFFFFF;
      box-shadow: 0 0 14px rgba(10, 132, 255, 0.95), 0 2px 8px rgba(0, 0, 0, 0.6);
    }

    .df-rotate-stem {
      width: 1.5px;
      height: 7px;
      background: #0A84FF;
      opacity: 0.85;
      pointer-events: none;
    }

    .df-selection-box.has-rotate .df-floating-action-bar {
      bottom: calc(100% + 40px);
    }

    .df-selection-box.has-rotate .df-floating-action-bar.flipped-bottom {
      bottom: auto;
      top: calc(100% + 14px);
    }

    .df-selection-box.popover-open #df-rotate-handle,
    .df-selection-box.popover-open .df-rotate-handle {
      display: none !important;
      visibility: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }

    /* Smart Quadratic Curve Dedicated Handles & Guide Line */
    .df-curve-bend-handle {
      position: fixed;
      width: 13px;
      height: 13px;
      border-radius: 50%;
      background: #0A84FF;
      border: 2.2px solid #FFFFFF;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.4), 0 2px 9px rgba(10, 132, 255, 0.7);
      cursor: crosshair !important;
      pointer-events: auto !important;
      transform: translate(-50%, -50%);
      z-index: 2147483647;
      transition: transform 0.12s ease, box-shadow 0.12s ease;
      box-sizing: border-box;
    }

    .df-curve-bend-handle:hover {
      transform: translate(-50%, -50%) scale(1.35);
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.5), 0 0 14px rgba(10, 132, 255, 0.95);
    }

    .df-curve-bend-handle::before,
    .df-curve-p0-handle::before,
    .df-curve-p1-handle::before {
      content: '';
      position: absolute;
      top: -8px;
      left: -8px;
      right: -8px;
      bottom: -8px;
      border-radius: 50%;
    }

    .df-curve-p0-handle,
    .df-curve-p1-handle {
      position: fixed;
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: #FFFFFF;
      border: 2.2px solid #0A84FF;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.4), 0 1px 4px rgba(0, 0, 0, 0.35);
      cursor: crosshair !important;
      pointer-events: auto !important;
      transform: translate(-50%, -50%);
      z-index: 2147483647;
      transition: transform 0.12s ease, box-shadow 0.12s ease, background 0.12s ease;
      box-sizing: border-box;
    }

    .df-curve-p0-handle:hover,
    .df-curve-p1-handle:hover {
      transform: translate(-50%, -50%) scale(1.35);
      background: #0A84FF;
      border-color: #FFFFFF;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.5), 0 0 10px rgba(10, 132, 255, 0.85);
    }

    /* Pro Interactive Vertex Anchor Handles (Polygon Direct-Selection) */
    .df-poly-vertices-layer {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
      z-index: 2147483647;
    }

    .df-poly-vertex-handle {
      position: fixed;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #FFFFFF;
      border: 2.2px solid #0A84FF;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35), 0 2px 7px rgba(10, 132, 255, 0.7);
      cursor: crosshair !important;
      pointer-events: auto !important;
      transform: translate(-50%, -50%);
      z-index: 2147483647;
      transition: transform 0.12s ease, box-shadow 0.12s ease, background 0.12s ease;
      box-sizing: border-box;
    }

    .df-poly-vertex-handle:hover,
    .df-poly-vertex-handle.dragging {
      transform: translate(-50%, -50%) scale(1.4);
      background: #34C759;
      border-color: #FFFFFF;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.4), 0 0 12px rgba(52, 199, 89, 0.95);
    }

    .df-poly-vertex-handle::before {
      content: '';
      position: absolute;
      top: -8px;
      left: -8px;
      right: -8px;
      bottom: -8px;
      border-radius: 50%;
    }

    /* Pro Floating Freeform Polygon Shape Actions (Micro-Sized at Origin) */
    .df-poly-done-pill {
      position: fixed;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2.5px 4px;
      background: rgba(18, 18, 24, 0.92);
      backdrop-filter: blur(18px) saturate(180%);
      -webkit-backdrop-filter: blur(18px) saturate(180%);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 999px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(0, 0, 0, 0.2);
      z-index: 2147483647;
      pointer-events: auto !important;
      animation: dfPolyPillPop 0.16s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      user-select: none;
      transition: left 0.1s ease, top 0.1s ease;
    }

    @keyframes dfPolyPillPop {
      from {
        opacity: 0;
        transform: scale(0.75);
      }
      to {
        opacity: 1;
        transform: scale(1);
      }
    }

    .df-poly-round-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      border: none;
      outline: none;
      cursor: pointer;
      padding: 0;
      transition: transform 0.12s ease, filter 0.12s ease, box-shadow 0.12s ease;
    }

    .df-poly-round-btn:hover {
      transform: scale(1.15);
    }

    .df-poly-round-btn:active {
      transform: scale(0.90);
    }

    .df-poly-btn-confirm {
      width: 22px;
      height: 22px;
      background: linear-gradient(135deg, #34C759 0%, #28A745 100%);
      box-shadow: 0 2px 6px rgba(52, 199, 89, 0.55), inset 0 1px 1px rgba(255, 255, 255, 0.4);
    }

    .df-poly-btn-confirm:hover {
      box-shadow: 0 3px 10px rgba(52, 199, 89, 0.8), inset 0 1px 1px rgba(255, 255, 255, 0.5);
      filter: brightness(1.1);
    }

    .df-poly-btn-cancel {
      width: 20px;
      height: 20px;
      background: linear-gradient(135deg, #FF3B30 0%, #E02828 100%);
      box-shadow: 0 2px 6px rgba(255, 59, 48, 0.55), inset 0 1px 1px rgba(255, 255, 255, 0.4);
    }

    .df-poly-btn-cancel:hover {
      box-shadow: 0 3px 10px rgba(255, 59, 48, 0.8), inset 0 1px 1px rgba(255, 255, 255, 0.5);
      filter: brightness(1.1);
    }

    .df-curve-guide-svg {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      pointer-events: none;
      z-index: 2147483645;
    }

    @keyframes df-action-bar-pop {
      0% {
        opacity: 0;
        transform: translate(-50%, 4px) scale(0.92);
      }
      100% {
        opacity: 1;
        transform: translate(-50%, 0) scale(1);
      }
    }

    .df-floating-action-bar {
      position: absolute;
      bottom: calc(100% + 10px);
      left: 50%;
      transform: translateX(-50%);
      background: rgba(20, 20, 25, 0.94);
      backdrop-filter: blur(30px) saturate(190%);
      -webkit-backdrop-filter: blur(30px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 999px;
      padding: 4px 8px;
      display: flex;
      align-items: center;
      gap: 4px;
      box-shadow: 0 14px 34px -4px rgba(0, 0, 0, 0.6), 0 4px 14px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.25);
      pointer-events: auto !important;
      z-index: 20;
      white-space: nowrap;
      user-select: none;
      animation: df-action-bar-pop 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      height: 38px;
      box-sizing: border-box;
    }

    .df-floating-action-bar.flipped-bottom {
      bottom: auto;
      top: calc(100% + 10px);
    }

    .df-action-btn {
      width: 30px;
      min-width: 30px;
      height: 30px;
      padding: 0;
      border-radius: 50%;
      border: 1px solid transparent;
      background: transparent;
      color: rgba(255, 255, 255, 0.85);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer !important;
      transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      outline: none;
      pointer-events: auto !important;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      box-sizing: border-box;
      flex-shrink: 0;
    }

    .df-action-btn:hover {
      background: rgba(255, 255, 255, 0.14);
      color: #ffffff;
      border-color: rgba(255, 255, 255, 0.24);
      transform: scale(1.08);
    }

    .df-action-btn:active {
      transform: scale(0.94);
      background: rgba(255, 255, 255, 0.22);
    }

    .df-stepper-group {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 999px;
      height: 28px;
      padding: 0 3px;
      box-sizing: border-box;
      flex-shrink: 0;
      gap: 1px;
      width: auto;
      min-width: unset;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .df-stepper-btn {
      width: 18px;
      min-width: 18px;
      height: 24px;
      border-radius: 4px;
      border: none;
      background: transparent;
      color: rgba(255, 255, 255, 0.80);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer !important;
      padding: 0;
      flex-shrink: 0;
      transition: all 0.15s ease;
    }

    .df-stepper-btn:hover {
      background: rgba(255, 255, 255, 0.18);
      color: #ffffff;
      transform: none;
    }

    .df-stepper-btn:active {
      background: rgba(255, 255, 255, 0.28);
      transform: scale(0.92);
    }

    .df-action-text-size-badge {
      font-size: 12px;
      font-weight: 700;
      color: rgba(255, 255, 255, 0.95);
      padding: 0 2px;
      border: none;
      border-radius: 4px;
      user-select: none;
      font-variant-numeric: tabular-nums;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: auto;
      min-width: 22px;
      height: 24px;
      flex-shrink: 0;
      cursor: default !important;
      pointer-events: none !important;
      text-align: center;
    }

    .df-stepper-group.df-polygon-ctrl .df-action-text-size-badge {
      min-width: 44px;
      padding: 0 4px;
      gap: 3px;
      font-size: 11.5px;
    }

    /* Custom Polygon Points Badge - Sleek & Compact */
    .df-stepper-group.df-custom-poly-mode {
      width: auto !important;
      min-width: unset !important;
      max-width: unset !important;
      height: 24px !important;
      padding: 0 6px !important;
      background: rgba(255, 255, 255, 0.10) !important;
      border: 1px solid rgba(255, 255, 255, 0.16) !important;
      border-radius: 999px !important;
      gap: 3px !important;
      justify-content: center !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
    }
    .df-stepper-group.df-custom-poly-mode .df-action-text-size-badge {
      width: auto !important;
      min-width: unset !important;
      max-width: unset !important;
      height: 100% !important;
      font-size: 11px !important;
      font-weight: 600 !important;
      color: rgba(255, 255, 255, 0.90) !important;
      letter-spacing: -0.1px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 0 !important;
    }
    .df-poly-node-svg {
      flex-shrink: 0;
      opacity: 0.85;
      stroke-width: 2.2;
    }

    .df-action-btn.danger {
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.10);
      color: #ff453a;
      margin-left: 1px;
    }
    .df-action-btn.danger svg {
      transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .df-action-btn.danger:hover {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border-color: rgba(255, 255, 255, 0.30) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
      transform: scale(1.1);
    }
    .df-action-btn.danger:hover svg {
      transform: scale(1.05);
    }

    .df-action-btn.active-fill {
      background: rgba(255, 255, 255, 0.22) !important;
      color: #ffffff !important;
      border: 1px solid rgba(255, 255, 255, 0.36) !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.32), 0 2px 6px rgba(0, 0, 0, 0.25);
    }

    .df-action-color-dot {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.95);
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
      box-sizing: border-box;
      transition: transform 0.18s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    #df-action-color-btn:hover .df-action-color-dot {
      transform: scale(1.12);
    }

    .df-action-divider {
      width: 1px;
      height: 16px;
      background: rgba(255, 255, 255, 0.16);
      margin: 0 2.5px;
      flex-shrink: 0;
    }

    .df-action-color-popover {
      position: absolute;
      bottom: calc(100% + 8px);
      left: 50%;
      transform: translateX(-50%);
      background: rgba(22, 22, 26, 0.96);
      backdrop-filter: blur(24px) saturate(190%);
      -webkit-backdrop-filter: blur(24px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 14px;
      padding: 7px;
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 6px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(255, 255, 255, 0.16);
      z-index: 30;
      pointer-events: auto !important;
    }

    .df-floating-action-bar.flipped-bottom .df-action-color-popover {
      bottom: auto;
      top: calc(100% + 8px);
    }

    #df-action-text-font-btn {
      width: 68px !important;
      min-width: 68px !important;
      max-width: 68px !important;
      height: 28px;
      padding: 0 6px !important;
      border-radius: 999px !important;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      font-size: 11.5px !important;
      font-weight: 600 !important;
      letter-spacing: -0.2px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: rgba(255, 255, 255, 0.90);
      box-sizing: border-box;
      flex-shrink: 0;
    }

    #df-action-text-font-btn:hover {
      background: rgba(255, 255, 255, 0.16);
      border-color: rgba(255, 255, 255, 0.22);
      color: #ffffff;
      transform: scale(1.04);
    }

    /* Apple Centered Popover Animations - Strict Zero Horizontal Drift */
    @keyframes dfPopoutFadeIn {
      from {
        opacity: 0;
        transform: translateY(-6px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }

    @keyframes dfActionFontPopoverFadeIn {
      from {
        opacity: 0;
        transform: translateX(-50%) translateY(4px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateX(-50%) translateY(0) scale(1);
      }
    }

    @keyframes dfActionFontPopoverFadeInFlipped {
      from {
        opacity: 0;
        transform: translateX(-50%) translateY(-4px) scale(0.98);
      }
      to {
        opacity: 1;
        transform: translateX(-50%) translateY(0) scale(1);
      }
    }

    .df-action-font-popover {
      position: absolute;
      bottom: calc(100% + 8px);
      left: 50%;
      transform: translateX(-50%);
      background: rgba(18, 18, 24, 0.96);
      backdrop-filter: blur(28px) saturate(190%);
      -webkit-backdrop-filter: blur(28px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 14px;
      padding: 6px;
      width: 250px;
      max-height: 290px;
      overflow-y: auto;
      overscroll-behavior: contain !important;
      overscroll-behavior-y: contain !important;
      -webkit-overflow-scrolling: touch;
      display: flex;
      flex-direction: column;
      gap: 3px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.18);
      z-index: 35;
      pointer-events: auto !important;
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.28) transparent;
      animation: dfActionFontPopoverFadeIn 0.15s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .df-action-font-popover.flipped-bottom-popover,
    .df-floating-action-bar.flipped-bottom .df-action-font-popover {
      bottom: auto !important;
      top: calc(100% + 8px) !important;
      animation: dfActionFontPopoverFadeInFlipped 0.15s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .df-action-font-popover::-webkit-scrollbar {
      width: 5px;
    }
    .df-action-font-popover::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.2);
      border-radius: 3px;
    }

    .df-font-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 9px;
      border-radius: 8px;
      cursor: pointer;
      user-select: none;
      transition: background-color 0.12s ease, transform 0.1s ease;
      gap: 8px;
    }

    .df-font-item:hover {
      background: rgba(255, 255, 255, 0.10);
    }

    .df-font-item.active {
      background: rgba(10, 132, 255, 0.22);
      border: 1px solid rgba(10, 132, 255, 0.45);
    }

    .df-font-item-left {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
      flex: 1;
    }

    .df-font-item-name {
      font-size: 13px;
      color: rgba(255, 255, 255, 0.95);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.25;
    }

    .df-font-item-desc {
      font-size: 9.5px;
      color: rgba(255, 255, 255, 0.48);
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
    }

    .df-font-item-badge {
      font-size: 9px;
      padding: 1.5px 5.5px;
      border-radius: 4px;
      background: rgba(255, 255, 255, 0.08);
      color: rgba(255, 255, 255, 0.65);
      text-transform: uppercase;
      letter-spacing: 0.3px;
      font-weight: 600;
      flex-shrink: 0;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif;
    }

    .df-font-item.active .df-font-item-badge {
      background: rgba(10, 132, 255, 0.35);
      color: #64b5f6;
    }

    .df-font-item-check {
      width: 14px;
      height: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #0a84ff;
      flex-shrink: 0;
    }

    .df-action-color-circle {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      cursor: pointer;
      border: 1.5px solid rgba(255, 255, 255, 0.26);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35), inset 0 0 0 0.5px rgba(0, 0, 0, 0.2);
      transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
      box-sizing: border-box;
    }

    .df-action-color-circle:hover,
    .df-action-color-circle.active-col {
      transform: scale(1.18);
      border-color: #ffffff !important;
      box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.45), 0 2px 6px rgba(0, 0, 0, 0.45) !important;
    }

    /* High-Contrast Visibility for Dark/Black Swatches in Dark Mode */
    .df-color-dot.df-swatch-dark,
    .df-color-dot[data-color="#000000" i],
    .df-color-dot[data-color="#1C1C1E" i],
    .df-color-dot[data-color="#111111" i],
    .df-action-color-circle.df-swatch-dark,
    .df-action-color-circle[data-col="#000000" i],
    .df-action-color-circle[data-col="#1C1C1E" i],
    .df-action-color-circle[data-col="#111111" i],
    .df-color-shade-dot.df-swatch-dark,
    .df-color-shade-dot[data-col="#000000" i] {
      border: 1.5px solid rgba(255, 255, 255, 0.78) !important;
      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.22), 0 2px 5px rgba(0, 0, 0, 0.55) !important;
    }

    .df-color-dot.df-swatch-dark.selected,
    .df-color-dot[data-color="#000000" i].selected,
    .df-color-dot[data-color="#1C1C1E" i].selected,
    .df-color-dot[data-color="#111111" i].selected {
      border-color: #ffffff !important;
      box-shadow: 0 0 0 1.5px rgba(20, 20, 24, 0.95), 0 0 0 2.8px #ffffff, 0 3px 8px rgba(0, 0, 0, 0.55) !important;
    }

    .df-color-active-swatch.df-swatch-dark,
    .df-color-live-swatch.df-swatch-dark,
    .df-action-color-dot.df-swatch-dark {
      border: 1.5px solid rgba(255, 255, 255, 0.92) !important;
      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.28), 0 1px 4px rgba(0, 0, 0, 0.55) !important;
    }

    .df-action-color-circle.none-fill {
      position: relative;
      background: rgba(255, 255, 255, 0.10);
      border: 1.5px solid rgba(255, 255, 255, 0.45);
      overflow: hidden;
    }

    .df-action-color-circle.none-fill::after {
      content: '';
      position: absolute;
      top: 50%;
      left: -1px;
      right: -1px;
      height: 1.8px;
      background: linear-gradient(90deg, #ff453a, #f43f5e);
      transform: translateY(-50%) rotate(-45deg);
      border-radius: 1px;
    }

    /* ═══════════════════════════════════════════════════════════════════════
       APPLE MACOS LIGHT FROSTED PEARL GLASS THEME (.df-theme-light)
       Controlled exclusively from the Extension Popup Box
       ═══════════════════════════════════════════════════════════════════════ */
    :host(.df-theme-light) .df-toolbar {
      background: rgba(248, 248, 252, 0.92) !important;
      border: 1px solid rgba(0, 0, 0, 0.11) !important;
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.95),
        0 18px 42px rgba(0, 0, 0, 0.16),
        0 0 0 1px rgba(0, 0, 0, 0.04) !important;
      color: #1d1d1f !important;
    }

    :host(.df-theme-light) .df-drag-handle {
      color: rgba(29, 29, 31, 0.48) !important;
      background: rgba(0, 0, 0, 0.04) !important;
      border-color: rgba(0, 0, 0, 0.08) !important;
    }
    :host(.df-theme-light) .df-drag-handle:hover {
      color: #1d1d1f !important;
      background: rgba(0, 0, 0, 0.08) !important;
      border-color: rgba(0, 0, 0, 0.16) !important;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08) !important;
    }
    :host(.df-theme-light) .df-drag-handle.dragging,
    :host(.df-theme-light) .df-drag-handle:active,
    :host(.df-theme-light) #df-drag-handle.dragging,
    :host(.df-theme-light) #df-drag-handle:active {
      color: #1d1d1f !important;
      background: rgba(0, 0, 0, 0.12) !important;
      border-color: rgba(0, 0, 0, 0.20) !important;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.10) !important;
      transform: scale(0.95);
    }
    :host(.df-theme-light) .df-drag-handle.dragging svg,
    :host(.df-theme-light) .df-drag-handle:active svg,
    :host(.df-theme-light) #df-drag-handle.dragging svg,
    :host(.df-theme-light) #df-drag-handle:active svg,
    :host(.df-theme-light) .df-drag-handle.dragging svg *,
    :host(.df-theme-light) .df-drag-handle:active svg *,
    :host(.df-theme-light) #df-drag-handle.dragging svg *,
    :host(.df-theme-light) #df-drag-handle:active svg * {
      color: #1d1d1f !important;
      fill: #1d1d1f !important;
    }

    :host(.df-theme-light) .df-divider {
      background: rgba(0, 0, 0, 0.12) !important;
    }

    :host(.df-theme-light) .df-btn {
      color: rgba(29, 29, 31, 0.72) !important;
    }
    :host(.df-theme-light) .df-btn:hover {
      background: rgba(0, 0, 0, 0.06) !important;
      color: #1d1d1f !important;
    }

    :host(.df-theme-light) .df-btn.active,
    :host(.df-theme-light) .df-color-picker-wrapper.open .df-color-main-btn,
    :host(.df-theme-light) .df-color-main-btn.active,
    :host(.df-theme-light) #df-shape-btn.active,
    :host(.df-theme-light) #df-eraser-btn.active,
    :host(.df-theme-light) #df-stamp-btn.active,
    :host(.df-theme-light) #df-laser-btn.active,
    :host(.df-theme-light) #df-spotlight-btn.active,
    :host(.df-theme-light) #df-text-btn.active {
      background: rgba(0, 0, 0, 0.08) !important;
      border: 1px solid rgba(0, 0, 0, 0.14) !important;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.85) !important;
      color: #1d1d1f !important;
    }

    :host(.df-theme-light) .df-toolbar-wrapper:not(.df-vertical):not(.df-compact) .df-draw-text,
    :host(.df-theme-light) .df-toolbar-wrapper:not(.df-vertical):not(.df-compact) #df-draw-btn.active .df-draw-text {
      color: #1d1d1f !important;
    }

    :host(.df-theme-light) .df-chevron-trigger {
      color: rgba(29, 29, 31, 0.62) !important;
    }
    :host(.df-theme-light) .df-chevron-trigger:hover,
    :host(.df-theme-light) .df-btn.active .df-chevron-trigger:hover {
      background: rgba(0, 0, 0, 0.09) !important;
      color: #1d1d1f !important;
    }

    :host(.df-theme-light) .df-color-active-swatch {
      border: 1.5px solid rgba(0, 0, 0, 0.28) !important;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.75), 0 1px 3px rgba(0, 0, 0, 0.2) !important;
    }
    :host(.df-theme-light) .df-color-active-swatch.df-swatch-light {
      border: 1.5px solid rgba(0, 0, 0, 0.52) !important;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22) !important;
    }

    :host(.df-theme-light) #df-highlighter-btn.active svg,
    :host(.df-theme-light) #df-draw-btn.active svg {
      filter: drop-shadow(0 1px 1.5px rgba(0, 0, 0, 0.55)) !important;
    }
    :host(.df-theme-light) #df-shape-btn.active #df-shape-active-icon svg {
      filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.22)) !important;
    }

    :host(.df-theme-light) .df-btn.df-orient-btn {
      color: rgba(29, 29, 31, 0.72) !important;
    }
    :host(.df-theme-light) .df-btn.df-orient-btn:hover,
    :host(.df-theme-light) .df-btn.df-orient-btn.active {
      background: rgba(0, 0, 0, 0.08) !important;
      color: #1d1d1f !important;
      border-color: rgba(0, 0, 0, 0.15) !important;
    }

    :host(.df-theme-light) #df-trash-btn:hover {
      background: linear-gradient(135deg, rgba(255, 59, 48, 0.14), rgba(244, 63, 94, 0.20)) !important;
      color: #e11d48 !important;
      border: 1px solid rgba(244, 63, 94, 0.30) !important;
      box-shadow: 0 3px 8px rgba(244, 63, 94, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.7) !important;
    }

    :host(.df-theme-light) .df-btn.df-exit-btn {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      color: #ffffff !important;
      border: 1px solid rgba(244, 63, 94, 0.45) !important;
      box-shadow: 0 4px 12px rgba(244, 63, 94, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.4) !important;
    }
    :host(.df-theme-light) .df-btn.df-exit-btn:hover {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      color: #ffffff !important;
      border: 1px solid rgba(244, 63, 94, 0.45) !important;
      box-shadow: 0 4px 12px rgba(244, 63, 94, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.4) !important;
    }

    :host(.df-theme-light) .df-btn[data-tip]:hover::after,
    :host(.df-theme-light) .df-drag-handle[data-tip]:hover::after {
      background: rgba(250, 250, 252, 0.96) !important;
      color: #1d1d1f !important;
      border: 1px solid rgba(0, 0, 0, 0.12) !important;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.14) !important;
    }

    /* All Studio Popouts, Color Popovers & Floating Cards in Light Mode */
    :host(.df-theme-light) .df-popout,
    :host(.df-theme-light) .df-draw-popout,
    :host(.df-theme-light) .df-highlighter-popout,
    :host(.df-theme-light) .df-shapes-popout,
    :host(.df-theme-light) .df-stamp-popout,
    :host(.df-theme-light) .df-laser-popout,
    :host(.df-theme-light) .df-spotlight-popout,
    :host(.df-theme-light) .df-action-color-popover,
    :host(.df-theme-light) .df-shot-preview-card,
    :host(.df-theme-light) .df-text-editor-card,
    :host(.df-theme-light) .df-text-input-box {
      background: rgba(248, 248, 252, 0.96) !important;
      border: 1px solid rgba(0, 0, 0, 0.12) !important;
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.95),
        0 20px 48px rgba(0, 0, 0, 0.18) !important;
      color: #1d1d1f !important;
    }

    :host(.df-theme-light) .df-draw-header-title,
    :host(.df-theme-light) .df-hl-header-title,
    :host(.df-theme-light) .df-stamp-header-title,
    :host(.df-theme-light) .df-laser-header-title,
    :host(.df-theme-light) .df-spotlight-header-title,
    :host(.df-theme-light) .df-shot-title,
    :host(.df-theme-light) .df-text-textarea {
      color: #1d1d1f !important;
    }

    :host(.df-theme-light) .df-text-textarea::placeholder {
      color: rgba(29, 29, 31, 0.42) !important;
    }

    :host(.df-theme-light) .df-text-card-footer,
    :host(.df-theme-light) .df-draw-slider-box,
    :host(.df-theme-light) .df-hl-slider-box,
    :host(.df-theme-light) .df-shapes-thickness-box,
    :host(.df-theme-light) .df-stamp-size-row {
      border-top-color: rgba(0, 0, 0, 0.09) !important;
    }

    :host(.df-theme-light) .df-text-card-hint {
      color: rgba(29, 29, 31, 0.55) !important;
    }

    :host(.df-theme-light) .df-text-action-btn,
    :host(.df-theme-light) .df-shot-mini-btn {
      background: rgba(0, 0, 0, 0.06) !important;
      border-color: rgba(0, 0, 0, 0.14) !important;
      color: #1d1d1f !important;
    }
    :host(.df-theme-light) .df-shot-mini-btn:hover {
      background: rgba(0, 0, 0, 0.12) !important;
      color: #1d1d1f !important;
    }
    :host(.df-theme-light) #df-text-cancel-btn:hover {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border-color: rgba(244, 63, 94, 0.45) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.4) !important;
    }
    :host(.df-theme-light) .df-text-action-btn.df-save-btn {
      background: linear-gradient(135deg, #34c759 0%, #10b981 100%) !important;
      border-color: rgba(16, 185, 129, 0.4) !important;
      color: #ffffff !important;
      box-shadow: 0 2px 8px rgba(16, 185, 129, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.4) !important;
    }
    :host(.df-theme-light) .df-text-action-btn.df-save-btn:hover {
      background: linear-gradient(135deg, #30d158 0%, #059669 100%) !important;
      box-shadow: 0 4px 12px rgba(16, 185, 129, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.5) !important;
    }
    :host(.df-theme-light) .df-shot-close-btn {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border-color: rgba(244, 63, 94, 0.45) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.4) !important;
    }
    :host(.df-theme-light) .df-shot-close-btn:hover {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border-color: rgba(244, 63, 94, 0.45) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.4) !important;
    }

    :host(.df-theme-light) .df-draw-slider-header,
    :host(.df-theme-light) .df-hl-slider-header,
    :host(.df-theme-light) .df-shapes-slider-header,
    :host(.df-theme-light) .df-stamp-size-label,
    :host(.df-theme-light) .df-laser-slider-header,
    :host(.df-theme-light) .df-spotlight-slider-label,
    :host(.df-theme-light) .df-color-slider-label-row,
    :host(.df-theme-light) .df-shot-subtitle {
      color: rgba(29, 29, 31, 0.65) !important;
    }

    :host(.df-theme-light) .df-draw-slider-val,
    :host(.df-theme-light) .df-hl-slider-val,
    :host(.df-theme-light) .df-shapes-slider-val,
    :host(.df-theme-light) .df-laser-slider-val,
    :host(.df-theme-light) #df-laser-slider-val,
    :host(.df-theme-light) .df-spotlight-slider-val,
    :host(.df-theme-light) .df-color-slider-val-hint {
      color: #1d1d1f !important;
      background: rgba(0, 0, 0, 0.06) !important;
      border: 1px solid rgba(0, 0, 0, 0.12) !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65) !important;
      border-radius: 999px !important;
      padding: 2px 8px !important;
      font-size: 10.5px !important;
      font-weight: 600 !important;
      min-width: 38px !important;
      text-align: center !important;
      display: inline-block !important;
      line-height: 1.4 !important;
    }

    :host(.df-theme-light) .df-color-segmented,
    :host(.df-theme-light) .df-shapes-segmented,
    :host(.df-theme-light) .df-stamp-size-segmented,
    :host(.df-theme-light) .df-laser-mode-row {
      background: rgba(0, 0, 0, 0.06) !important;
      border-color: rgba(0, 0, 0, 0.08) !important;
    }

    :host(.df-theme-light) .df-color-seg-btn,
    :host(.df-theme-light) .df-shapes-seg-btn,
    :host(.df-theme-light) .df-stamp-size-btn,
    :host(.df-theme-light) .df-laser-mode-btn {
      color: rgba(29, 29, 31, 0.65) !important;
    }

    :host(.df-theme-light) .df-color-seg-btn.active,
    :host(.df-theme-light) .df-shapes-seg-btn.active,
    :host(.df-theme-light) .df-stamp-size-btn.active,
    :host(.df-theme-light) .df-laser-mode-btn.active {
      background: #ffffff !important;
      color: #1d1d1f !important;
      border-color: rgba(0, 0, 0, 0.12) !important;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.10) !important;
    }

    :host(.df-theme-light) .df-draw-option-btn,
    :host(.df-theme-light) .df-draw-preset-btn,
    :host(.df-theme-light) .df-hl-preset-btn,
    :host(.df-theme-light) .df-spotlight-mode-btn,
    :host(.df-theme-light) .df-stamp-dot-btn,
    :host(.df-theme-light) .df-shape-icon-btn {
      background: rgba(0, 0, 0, 0.04) !important;
      border-color: rgba(0, 0, 0, 0.08) !important;
      color: rgba(29, 29, 31, 0.78) !important;
    }

    :host(.df-theme-light) .df-draw-option-btn:hover,
    :host(.df-theme-light) .df-draw-preset-btn:hover,
    :host(.df-theme-light) .df-hl-preset-btn:hover,
    :host(.df-theme-light) .df-spotlight-mode-btn:hover,
    :host(.df-theme-light) .df-stamp-dot-btn:hover,
    :host(.df-theme-light) .df-shape-icon-btn:hover {
      background: rgba(0, 0, 0, 0.08) !important;
      color: #1d1d1f !important;
    }

    :host(.df-theme-light) .df-draw-option-btn.active,
    :host(.df-theme-light) .df-draw-preset-btn.active,
    :host(.df-theme-light) .df-hl-preset-btn.active,
    :host(.df-theme-light) .df-spotlight-mode-btn.active,
    :host(.df-theme-light) .df-stamp-dot-btn.active-stamp,
    :host(.df-theme-light) .df-shape-icon-btn.active-shape {
      background: #ffffff !important;
      border-color: rgba(0, 0, 0, 0.22) !important;
      color: #1d1d1f !important;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12) !important;
    }

    :host(.df-theme-light) .df-draw-preview-container,
    :host(.df-theme-light) .df-hl-preview-container,
    :host(.df-theme-light) .df-laser-preview-container {
      background: rgba(0, 0, 0, 0.05) !important;
      border-color: rgba(0, 0, 0, 0.11) !important;
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.05) !important;
    }

    :host(.df-theme-light) .df-draw-range-input,
    :host(.df-theme-light) .df-hl-range-input,
    :host(.df-theme-light) .df-shapes-range-input,
    :host(.df-theme-light) .df-laser-range-input,
    :host(.df-theme-light) .df-spotlight-range {
      background: rgba(0, 0, 0, 0.14) !important;
    }

    :host(.df-theme-light) .df-color-hex-box {
      background: rgba(0, 0, 0, 0.05) !important;
      border-color: rgba(0, 0, 0, 0.14) !important;
    }
    :host(.df-theme-light) .df-color-hex-box:focus-within {
      border-color: rgba(0, 0, 0, 0.35) !important;
      box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.08) !important;
    }
    :host(.df-theme-light) .df-color-hex-hash {
      color: rgba(29, 29, 31, 0.72) !important;
    }
    :host(.df-theme-light) .df-color-hex-input {
      color: #1d1d1f !important;
    }
    :host(.df-theme-light) .df-color-live-swatch {
      border-color: rgba(0, 0, 0, 0.25) !important;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.16), inset 0 0 0 1px rgba(255, 255, 255, 0.7) !important;
    }
    :host(.df-theme-light) .df-color-live-swatch.df-swatch-light {
      border-color: rgba(0, 0, 0, 0.52) !important;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.18), inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important;
    }
    :host(.df-theme-light) .df-color-shade-dot {
      border-color: rgba(0, 0, 0, 0.22) !important;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14) !important;
    }
    :host(.df-theme-light) .df-draw-slider-range-hint,
    :host(.df-theme-light) .df-hl-slider-range-hint {
      color: rgba(29, 29, 31, 0.52) !important;
    }
    :host(.df-theme-light) .df-laser-theme-swatch {
      border-color: rgba(0, 0, 0, 0.22) !important;
    }
    :host(.df-theme-light) .df-laser-theme-swatch.active {
      box-shadow: 0 0 0 2px #ffffff, 0 0 0 3.5px #1d1d1f !important;
    }
    :host(.df-theme-light) .df-color-copy-btn,
    :host(.df-theme-light) .df-color-apply-btn,
    :host(.df-theme-light) .df-stamp-clear-btn {
      background: rgba(0, 0, 0, 0.06) !important;
      border-color: rgba(0, 0, 0, 0.12) !important;
      color: #1d1d1f !important;
    }
    :host(.df-theme-light) .df-color-copy-btn:hover,
    :host(.df-theme-light) .df-color-apply-btn:hover {
      background: rgba(0, 0, 0, 0.11) !important;
      border-color: rgba(0, 0, 0, 0.20) !important;
    }
    :host(.df-theme-light) .df-stamp-clear-btn:hover {
      background: rgba(244, 63, 94, 0.13) !important;
      border-color: rgba(244, 63, 94, 0.32) !important;
      color: #e11d48 !important;
    }

    /* High-Contrast Visibility for Light/White & Dark/Black Swatches in Light Mode */
    :host(.df-theme-light) .df-color-dot,
    :host(.df-theme-light) .df-action-color-circle {
      border: 1.5px solid rgba(0, 0, 0, 0.18) !important;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14), inset 0 0 0 0.5px rgba(255, 255, 255, 0.4) !important;
    }
    :host(.df-theme-light) .df-color-dot.df-swatch-light,
    :host(.df-theme-light) .df-color-dot[data-color="#FFFFFF" i],
    :host(.df-theme-light) .df-action-color-circle.df-swatch-light,
    :host(.df-theme-light) .df-action-color-circle[data-col="#FFFFFF" i],
    :host(.df-theme-light) .df-color-shade-dot.df-swatch-light,
    :host(.df-theme-light) .df-color-shade-dot[data-col="#FFFFFF" i] {
      border: 1.5px solid rgba(0, 0, 0, 0.50) !important;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.08), 0 1px 3px rgba(0, 0, 0, 0.18) !important;
    }
    :host(.df-theme-light) .df-color-dot.df-swatch-dark,
    :host(.df-theme-light) .df-color-dot[data-color="#000000" i],
    :host(.df-theme-light) .df-color-dot[data-color="#1C1C1E" i],
    :host(.df-theme-light) .df-action-color-circle.df-swatch-dark,
    :host(.df-theme-light) .df-action-color-circle[data-col="#000000" i],
    :host(.df-theme-light) .df-action-color-circle[data-col="#1C1C1E" i],
    :host(.df-theme-light) .df-color-shade-dot.df-swatch-dark,
    :host(.df-theme-light) .df-color-shade-dot[data-col="#000000" i] {
      border: 1.5px solid rgba(0, 0, 0, 0.35) !important;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22) !important;
    }
    :host(.df-theme-light) .df-action-color-circle:hover,
    :host(.df-theme-light) .df-action-color-circle.active-col {
      border-color: #1d1d1f !important;
      box-shadow: 0 0 0 1.5px #ffffff, 0 2px 6px rgba(0, 0, 0, 0.25) !important;
    }
    :host(.df-theme-light) .df-action-color-circle.none-fill {
      background: rgba(0, 0, 0, 0.05) !important;
      border: 1.5px solid rgba(0, 0, 0, 0.38) !important;
    }
    :host(.df-theme-light) .df-color-dot.selected,
    :host(.df-theme-light) .df-color-dot.df-swatch-light.selected,
    :host(.df-theme-light) .df-color-dot.df-swatch-dark.selected {
      border-color: #1d1d1f !important;
      box-shadow: 0 0 0 1.5px #ffffff, 0 0 0 2.8px #1d1d1f, 0 3px 8px rgba(0, 0, 0, 0.25) !important;
    }

    :host(.df-theme-light) .df-minimized-badge {
      background: rgba(255, 255, 255, 0.90) !important;
      border: 1px solid rgba(0, 0, 0, 0.12) !important;
      color: #1d1d1f !important;
      box-shadow: 0 10px 28px -4px rgba(0, 0, 0, 0.12), 0 3px 8px rgba(0, 0, 0, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.98) !important;
    }
    :host(.df-theme-light) .df-minimized-badge:hover {
      background: rgba(255, 255, 255, 0.98) !important;
      border-color: rgba(0, 0, 0, 0.20) !important;
      box-shadow: 0 14px 34px -4px rgba(0, 0, 0, 0.16), 0 4px 12px rgba(0, 0, 0, 0.08), inset 0 1px 0 rgba(255, 255, 255, 1) !important;
    }
    :host(.df-theme-light) .df-min-logo-img {
      filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.18));
    }
    :host(.df-theme-light) .df-min-title {
      color: #1d1d1f !important;
    }
    :host(.df-theme-light) .df-min-pill-action {
      background: rgba(0, 0, 0, 0.06) !important;
      border-color: rgba(0, 0, 0, 0.08) !important;
      color: #48484a !important;
    }
    :host(.df-theme-light) .df-minimized-badge:hover .df-min-pill-action {
      background: rgba(0, 0, 0, 0.10) !important;
      color: #1d1d1f !important;
    }
    :host(.df-theme-light) .df-min-divider {
      background: rgba(0, 0, 0, 0.10) !important;
    }
    :host(.df-theme-light) .df-min-close-btn {
      background: rgba(0, 0, 0, 0.06) !important;
      border-color: rgba(0, 0, 0, 0.10) !important;
      color: rgba(29, 29, 31, 0.65) !important;
    }
    :host(.df-theme-light) .df-min-close-btn:hover {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border-color: rgba(244, 63, 94, 0.45) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.4) !important;
    }
    :host(.df-theme-light) .df-floating-action-bar {
      background: rgba(255, 255, 255, 0.94) !important;
      border: 1px solid rgba(0, 0, 0, 0.10) !important;
      color: #1e293b !important;
      box-shadow: 0 10px 28px -4px rgba(0, 0, 0, 0.12), 0 3px 8px rgba(0, 0, 0, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.98) !important;
    }
    :host(.df-theme-light) .df-toast {
      background: rgba(255, 255, 255, 0.94) !important;
      border: 0.5px solid rgba(0, 0, 0, 0.12) !important;
      color: #1d1d1f !important;
      box-shadow: 0 10px 28px -4px rgba(0, 0, 0, 0.12), 0 2px 6px rgba(0, 0, 0, 0.05), inset 0 0.5px 0.5px rgba(255, 255, 255, 0.95) !important;
    }
    :host(.df-theme-light) .df-action-btn {
      color: #334155 !important;
    }
    :host(.df-theme-light) .df-action-btn:hover {
      background: rgba(15, 23, 42, 0.08) !important;
      color: #0f172a !important;
      border-color: rgba(15, 23, 42, 0.14) !important;
    }
    :host(.df-theme-light) #df-action-text-edit-btn {
      background: rgba(15, 23, 42, 0.09) !important;
      color: #1e293b !important;
    }
    :host(.df-theme-light) #df-action-text-edit-btn:hover {
      background: rgba(15, 23, 42, 0.16) !important;
      color: #0f172a !important;
      border-color: rgba(15, 23, 42, 0.22) !important;
    }
    :host(.df-theme-light) #df-action-text-font-btn {
      background: rgba(15, 23, 42, 0.05) !important;
      border-color: rgba(15, 23, 42, 0.12) !important;
      color: #1e293b !important;
    }
    :host(.df-theme-light) #df-action-text-font-btn:hover {
      background: rgba(15, 23, 42, 0.10) !important;
      color: #0f172a !important;
    }
    :host(.df-theme-light) .df-action-font-popover {
      background: rgba(252, 252, 255, 0.96) !important;
      border-color: rgba(0, 0, 0, 0.12) !important;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.9) !important;
    }
    :host(.df-theme-light) .df-font-item:hover {
      background: rgba(0, 0, 0, 0.06);
    }
    :host(.df-theme-light) .df-font-item.active {
      background: rgba(10, 132, 255, 0.12);
      border-color: rgba(10, 132, 255, 0.35);
    }
    :host(.df-theme-light) .df-font-item-name {
      color: #1d1d1f;
    }
    :host(.df-theme-light) .df-font-item-desc {
      color: rgba(0, 0, 0, 0.52);
    }
    :host(.df-theme-light) .df-font-item-badge {
      background: rgba(0, 0, 0, 0.06);
      color: rgba(0, 0, 0, 0.65);
    }
    :host(.df-theme-light) .df-text-font-pill-btn {
      background: rgba(0, 0, 0, 0.05) !important;
      border-color: rgba(0, 0, 0, 0.13) !important;
      color: #1d1d1f !important;
    }
    :host(.df-theme-light) .df-text-font-pill-btn:hover {
      background: rgba(0, 0, 0, 0.09) !important;
      border-color: rgba(0, 0, 0, 0.22) !important;
      color: #000000 !important;
    }
    :host(.df-theme-light) .df-text-font-pill-btn.active {
      background: rgba(10, 132, 255, 0.12) !important;
      border-color: rgba(10, 132, 255, 0.35) !important;
      color: #007aff !important;
    }
    :host(.df-theme-light) .df-text-font-pill-icon {
      background: rgba(10, 132, 255, 0.12) !important;
      color: #007aff !important;
    }
    :host(.df-theme-light) .df-text-font-pill-chevron {
      color: rgba(29, 29, 31, 0.55) !important;
    }
    :host(.df-theme-light) .df-text-card-font-popover {
      background: rgba(252, 252, 255, 0.96) !important;
      border-color: rgba(0, 0, 0, 0.12) !important;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.9) !important;
    }
    :host(.df-theme-light) .df-action-btn.active-fill {
      background: rgba(15, 23, 42, 0.11) !important;
      color: #0f172a !important;
      border-color: rgba(15, 23, 42, 0.22) !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 1px 3px rgba(15, 23, 42, 0.10) !important;
    }
    :host(.df-theme-light) .df-action-btn.danger {
      background: rgba(255, 59, 48, 0.08) !important;
      border-color: rgba(255, 59, 48, 0.16) !important;
      color: #ff3b30 !important;
    }
    :host(.df-theme-light) .df-action-btn.danger:hover {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border-color: rgba(244, 63, 94, 0.45) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.4) !important;
    }
    :host(.df-theme-light) .df-action-divider {
      background: rgba(15, 23, 42, 0.12) !important;
    }
    :host(.df-theme-light) .df-stepper-group {
      background: rgba(15, 23, 42, 0.05) !important;
      border-color: rgba(15, 23, 42, 0.12) !important;
    }
    :host(.df-theme-light) .df-stepper-btn {
      background: transparent !important;
      color: #334155 !important;
    }
    :host(.df-theme-light) .df-stepper-btn:hover {
      background: rgba(15, 23, 42, 0.10) !important;
      color: #0f172a !important;
    }
    :host(.df-theme-light) .df-action-text-size-badge {
      color: #1e293b !important;
    }
    :host(.df-theme-light) .df-stepper-group.df-custom-poly-mode {
      background: rgba(15, 23, 42, 0.06) !important;
      border-color: rgba(15, 23, 42, 0.10) !important;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9) !important;
    }
    :host(.df-theme-light) .df-stepper-group.df-custom-poly-mode .df-action-text-size-badge {
      color: #1e293b !important;
    }
    :host(.df-theme-light) .df-rotate-knob {
      background: #FFFFFF !important;
      border-color: #007AFF !important;
      color: #007AFF !important;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18), 0 0 0 1px rgba(0, 122, 255, 0.3) !important;
    }
    :host(.df-theme-light) .df-rotate-handle:hover .df-rotate-knob,
    :host(.df-theme-light) .df-rotate-handle.rotating .df-rotate-knob {
      background: #007AFF !important;
      border-color: #FFFFFF !important;
      color: #FFFFFF !important;
      box-shadow: 0 0 14px rgba(0, 122, 255, 0.85), 0 2px 8px rgba(0, 0, 0, 0.25) !important;
    }
    :host(.df-theme-light) .df-rotate-stem {
      background: #007AFF !important;
    }
    :host(.df-theme-light) .df-action-color-dot {
      border: 1.5px solid rgba(0, 0, 0, 0.28) !important;
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.75), 0 1px 3px rgba(0, 0, 0, 0.2) !important;
    }
    :host(.df-theme-light) .df-action-color-dot.df-swatch-light {
      border: 1.5px solid rgba(0, 0, 0, 0.52) !important;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22) !important;
    }

    /* ═══════════════════════════════════════════════════════════════════════
       INTERACTIVE SPOTLIGHT GUIDED TOUR SYSTEM (Apple Studio Luxury UX)
       ═══════════════════════════════════════════════════════════════════════ */
    .df-tour-root {
      position: fixed;
      inset: 0;
      z-index: 2147483650;
      pointer-events: none;
      font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, sans-serif;
      transition: opacity 0.25s ease, visibility 0.25s ease;
    }

    /* Ambient backdrop that softly dims the underlying webpage strictly behind the toolbar */
    .df-tour-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483640;
      background: rgba(0, 0, 0, 0.24);
      backdrop-filter: blur(1.5px);
      -webkit-backdrop-filter: blur(1.5px);
      pointer-events: auto;
      transition: opacity 0.28s ease;
    }

    /* Whole toolbar in tour mode: entire toolbar and ALL its children are strictly non-interactive */
    .df-toolbar-wrapper.df-tour-in-progress,
    .df-toolbar-wrapper.df-tour-in-progress *,
    .df-toolbar-wrapper.df-tour-in-progress .df-btn,
    .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle,
    .df-toolbar-wrapper.df-tour-in-progress .df-action-btn,
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool,
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-visited-tool {
      pointer-events: none !important;
      user-select: none !important;
      cursor: default !important;
    }

    /* Softly dim non-active toolbar buttons during feature tour (suru me dikkhe toolbar pura but sab dim rhe halka dikhe) */
    .df-toolbar-wrapper.df-tour-in-progress .df-btn:not(.df-tour-active-tool):not(.df-tour-visited-tool),
    .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle:not(.df-tour-active-tool):not(.df-tour-visited-tool),
    .df-toolbar-wrapper.df-tour-in-progress .df-divider:not(.df-tour-visited-divider) {
      opacity: 0.38 !important;
      filter: grayscale(45%) !important;
      transition: opacity 0.28s cubic-bezier(0.16, 1, 0.3, 1), filter 0.28s ease, transform 0.24s ease, box-shadow 0.24s ease !important;
    }

    /* Visited tools that user has already learned: unlocked, clearly visible */
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-visited-tool,
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-visited-tool .df-btn,
    .df-toolbar-wrapper.df-tour-in-progress .df-divider.df-tour-visited-divider {
      opacity: 0.72 !important;
      filter: none !important;
    }

    /* Elevate & pop currently highlighted toolbar tool (100% bright, NO inner borders, single spotlight bezel) */
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool,
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool.active,
    .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle.df-tour-active-tool,
    .df-toolbar-wrapper.df-tour-in-progress .df-btn.df-tour-active-tool,
    .df-toolbar-wrapper.df-tour-in-progress .df-btn.df-tour-active-tool.active,
    .df-tour-active-tool,
    .df-tour-active-tool.df-btn {
      position: relative !important;
      z-index: 2147483648 !important;
      opacity: 1 !important;
      filter: none !important;
      color: #ffffff !important;
      background: rgba(255, 255, 255, 0.08) !important;
      border: 1px solid transparent !important;
      border-color: transparent !important;
      box-shadow: none !important;
      outline: none !important;
      transform: translateY(-1px) scale(1.04) !important;
      transition: all 0.24s cubic-bezier(0.16, 1, 0.3, 1) !important;
    }
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool svg,
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool svg path,
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool svg circle,
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool svg rect,
    .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool svg line,
    .df-tour-active-tool svg,
    .df-tour-active-tool svg path,
    .df-tour-active-tool svg circle,
    .df-tour-active-tool svg rect,
    .df-tour-active-tool svg line {
      color: #ffffff !important;
    }

    /* Exit Button active highlight in tour: PRESERVE its vibrant Apple red gradient! */
    .df-toolbar-wrapper.df-tour-in-progress #df-exit-btn.df-tour-active-tool,
    .df-toolbar-wrapper.df-tour-in-progress .df-btn.df-exit-btn.df-tour-active-tool,
    .df-tour-active-tool#df-exit-btn,
    .df-tour-active-tool.df-exit-btn {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      color: #ffffff !important;
      border: 1px solid rgba(255, 255, 255, 0.35) !important;
      box-shadow: 0 4px 16px rgba(244, 63, 94, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
      transform: translateY(-1px) scale(1.05) !important;
    }

    /* Step 1: Drag handle active highlight (no duplicate border, pure white dots) */
    .df-toolbar-wrapper.df-tour-in-progress #df-drag-handle.df-tour-active-tool,
    .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle.df-tour-active-tool {
      opacity: 1 !important;
      filter: none !important;
      color: #ffffff !important;
      background: rgba(255, 255, 255, 0.08) !important;
      border: 1px solid transparent !important;
      border-color: transparent !important;
      box-shadow: none !important;
      outline: none !important;
      transform: translateY(-1px) scale(1.04) !important;
    }
    .df-toolbar-wrapper.df-tour-in-progress #df-drag-handle.df-tour-active-tool svg,
    .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle.df-tour-active-tool svg {
      color: #ffffff !important;
      fill: #ffffff !important;
      opacity: 1 !important;
    }
    .df-toolbar-wrapper.df-tour-in-progress #df-drag-handle.df-tour-active-tool svg circle,
    .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle.df-tour-active-tool svg circle {
      fill: #ffffff !important;
      opacity: 1 !important;
    }

    /* Precision Floating Focus Frame (Single Crisp Bezel - ZERO Glow) */
    .df-tour-spotlight-box {
      position: fixed;
      z-index: 2147483649;
      border-radius: 9px;
      pointer-events: auto !important;
      cursor: default !important;
      background: transparent !important;
      border: 2px solid #007AFF;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
      opacity: 1 !important;
      display: block !important;
      box-sizing: border-box;
      transition: top 0.28s cubic-bezier(0.16, 1, 0.3, 1),
                  left 0.28s cubic-bezier(0.16, 1, 0.3, 1),
                  width 0.28s cubic-bezier(0.16, 1, 0.3, 1),
                  height 0.28s cubic-bezier(0.16, 1, 0.3, 1),
                  border-radius 0.2s ease;
    }
    .df-tour-spotlight-box.df-spotlight-exit {
      border: 2px solid #ff453a !important;
      box-shadow: 0 0 16px rgba(255, 69, 58, 0.45), 0 4px 14px rgba(0, 0, 0, 0.35) !important;
    }

    /* Floating Tooltip Card (macOS Tahoe Frosted Glass) */
    .df-tour-card {
      position: fixed;
      z-index: 2147483650;
      width: 336px;
      max-width: calc(100vw - 32px);
      background: rgba(20, 20, 26, 0.96);
      backdrop-filter: blur(32px) saturate(200%);
      -webkit-backdrop-filter: blur(32px) saturate(200%);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 16px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72), 0 0 1px rgba(0, 122, 255, 0.35);
      padding: 16px 18px 15px;
      color: #ffffff;
      pointer-events: auto;
      box-sizing: border-box;
      transform-origin: center center;
      transition: top 0.28s cubic-bezier(0.16, 1, 0.3, 1), left 0.28s cubic-bezier(0.16, 1, 0.3, 1);
      will-change: top, left, transform;
    }
    .df-tour-card.df-card-entering {
      animation: dfTourCardPop 0.24s cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    @keyframes dfTourCardPop {
      from { opacity: 0; transform: scale(0.96) translateY(6px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }
    .df-tour-card.df-card-bounce {
      animation: dfCardCreamyJelly 0.68s cubic-bezier(0.22, 0.9, 0.32, 1) both !important;
    }
    @keyframes dfCardCreamyJelly {
      0% {
        transform: scale3d(1, 1, 1);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72), 0 0 1px rgba(0, 122, 255, 0.35);
      }
      26% {
        /* Soft fluid squash inward */
        transform: scale3d(0.965, 0.985, 1);
        box-shadow: 0 16px 38px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(0, 122, 255, 0.2);
      }
      55% {
        /* Smooth jelly stretch & royal blue ambient halo */
        transform: scale3d(1.022, 0.985, 1);
        box-shadow: 0 28px 65px rgba(0, 0, 0, 0.78), 0 0 0 2.5px rgba(0, 122, 255, 0.32), 0 0 22px rgba(0, 122, 255, 0.4);
      }
      75% {
        /* Fluid counter-balance */
        transform: scale3d(0.990, 1.012, 1);
        box-shadow: 0 26px 62px rgba(0, 0, 0, 0.74), 0 0 0 1.5px rgba(0, 122, 255, 0.2), 0 0 12px rgba(0, 122, 255, 0.2);
      }
      88% {
        /* Subtle dampening */
        transform: scale3d(1.004, 0.997, 1);
      }
      100% {
        transform: scale3d(1, 1, 1);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.72), 0 0 1px rgba(0, 122, 255, 0.35);
      }
    }

    /* Light Theme Card & Spotlight Overrides */
    :host(.df-theme-light) .df-tour-backdrop {
      background: rgba(15, 23, 42, 0.16);
    }
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-btn:not(.df-tour-active-tool):not(.df-tour-visited-tool),
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle:not(.df-tour-active-tool):not(.df-tour-visited-tool),
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-divider:not(.df-tour-visited-divider) {
      opacity: 0.40 !important;
      filter: grayscale(45%) !important;
    }
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-tour-visited-tool,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-tour-visited-tool .df-btn,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-divider.df-tour-visited-divider {
      opacity: 0.75 !important;
      filter: none !important;
    }
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool.active,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle.df-tour-active-tool,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-btn.df-tour-active-tool,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-btn.df-tour-active-tool.active,
    :host(.df-theme-light) .df-tour-active-tool {
      opacity: 1 !important;
      filter: none !important;
      color: #111113 !important;
      background: rgba(0, 0, 0, 0.05) !important;
      border: 1px solid transparent !important;
      border-color: transparent !important;
      box-shadow: none !important;
      outline: none !important;
    }
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool svg,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool svg path,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool svg circle,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool svg rect,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-tour-active-tool svg line,
    :host(.df-theme-light) .df-tour-active-tool svg,
    :host(.df-theme-light) .df-tour-active-tool svg path,
    :host(.df-theme-light) .df-tour-active-tool svg circle,
    :host(.df-theme-light) .df-tour-active-tool svg rect,
    :host(.df-theme-light) .df-tour-active-tool svg line {
      color: #111113 !important;
    }
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress #df-drag-handle.df-tour-active-tool,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle.df-tour-active-tool {
      opacity: 1 !important;
      filter: none !important;
      color: #111113 !important;
      background: rgba(0, 0, 0, 0.05) !important;
      border: 1px solid transparent !important;
      border-color: transparent !important;
      box-shadow: none !important;
      outline: none !important;
    }
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress #df-drag-handle.df-tour-active-tool svg,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle.df-tour-active-tool svg {
      color: #111113 !important;
      fill: #111113 !important;
      opacity: 1 !important;
    }
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress #df-drag-handle.df-tour-active-tool svg circle,
    :host(.df-theme-light) .df-toolbar-wrapper.df-tour-in-progress .df-drag-handle.df-tour-active-tool svg circle {
      fill: #111113 !important;
      opacity: 1 !important;
    }
    :host(.df-theme-light) .df-tour-spotlight-box {
      border: 2px solid #007AFF;
      background: transparent !important;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
    }
    :host(.df-theme-light) .df-tour-card {
      background: rgba(255, 255, 255, 0.98) !important;
      border: 1px solid rgba(0, 122, 255, 0.18) !important;
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.12), 0 0 1px rgba(0, 122, 255, 0.25) !important;
      color: #111113 !important;
    }

    .df-tour-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
      gap: 8px;
    }
    .df-tour-step-badge {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #60a5fa;
      background: rgba(0, 122, 255, 0.15);
      border: 1px solid rgba(0, 122, 255, 0.3);
      padding: 2.5px 8.5px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      gap: 3.5px;
      flex-shrink: 0;
    }
    :host(.df-theme-light) .df-tour-step-badge {
      color: #0066cc;
      background: rgba(0, 122, 255, 0.1);
      border-color: rgba(0, 122, 255, 0.22);
    }
    .df-tour-progress-dots {
      display: flex;
      align-items: center;
      gap: 3.5px;
      flex-wrap: nowrap;
      overflow-x: auto;
      max-width: 160px;
      padding: 2px 0;
    }
    .df-tour-progress-dots::-webkit-scrollbar {
      display: none;
    }
    .df-tour-dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.25);
      cursor: pointer;
      transition: all 0.2s ease;
      flex-shrink: 0;
    }
    :host(.df-theme-light) .df-tour-dot {
      background: rgba(0, 122, 255, 0.2);
    }
    .df-tour-dot.active {
      width: 14px;
      border-radius: 4px;
      background: #007AFF;
      box-shadow: 0 0 8px rgba(0, 122, 255, 0.7);
    }
    :host(.df-theme-light) .df-tour-dot.active {
      background: #007AFF;
      box-shadow: 0 0 8px rgba(0, 122, 255, 0.6);
    }
    .df-tour-close-btn {
      width: 22px;
      height: 22px;
      border-radius: 50%;
      border: none;
      background: rgba(255, 255, 255, 0.1);
      color: rgba(255, 255, 255, 0.65);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      cursor: pointer;
      transition: all 0.18s ease;
      padding: 0;
      flex-shrink: 0;
    }
    :host(.df-theme-light) .df-tour-close-btn {
      background: rgba(0, 122, 255, 0.06);
      color: rgba(0, 0, 0, 0.55);
    }
    .df-tour-close-btn:hover {
      background: rgba(0, 122, 255, 0.2);
      color: #60a5fa;
      transform: scale(1.08);
    }
    :host(.df-theme-light) .df-tour-close-btn:hover {
      background: rgba(0, 122, 255, 0.12);
      color: #007AFF;
    }
    .df-tour-title-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 7px;
    }
    .df-tour-icon {
      width: 28px;
      height: 28px;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.16);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #ffffff !important;
      flex-shrink: 0;
    }
    .df-tour-icon svg {
      width: 18px;
      height: 18px;
      color: #ffffff !important;
    }
    .df-tour-icon svg path,
    .df-tour-icon svg circle,
    .df-tour-icon svg rect,
    .df-tour-icon svg line,
    .df-tour-icon svg polygon {
      color: inherit !important;
    }
    :host(.df-theme-light) .df-tour-icon {
      background: rgba(0, 0, 0, 0.05);
      border: 1px solid rgba(0, 0, 0, 0.1);
      color: #111113 !important;
    }
    :host(.df-theme-light) .df-tour-icon svg {
      color: #111113 !important;
    }
    :host(.df-theme-light) .df-tour-icon svg path,
    :host(.df-theme-light) .df-tour-icon svg circle,
    :host(.df-theme-light) .df-tour-icon svg rect,
    :host(.df-theme-light) .df-tour-icon svg line,
    :host(.df-theme-light) .df-tour-icon svg polygon {
      color: inherit !important;
    }
    .df-tour-icon.df-exit-step-icon,
    :host(.df-theme-light) .df-tour-icon.df-exit-step-icon {
      background: linear-gradient(135deg, #ff453a 0%, #f43f5e 100%) !important;
      border: 1px solid rgba(255, 255, 255, 0.35) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 10px rgba(244, 63, 94, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
    }
    .df-tour-icon.df-exit-step-icon svg,
    :host(.df-theme-light) .df-tour-icon.df-exit-step-icon svg {
      color: #ffffff !important;
    }
    .df-tour-title {
      font-size: 14.5px;
      font-weight: 650;
      letter-spacing: -0.015em;
      margin: 0;
      color: #ffffff;
    }
    :host(.df-theme-light) .df-tour-title {
      color: #111113;
    }
    .df-tour-desc {
      font-size: 13px;
      line-height: 1.5;
      color: rgba(235, 235, 245, 0.88);
      margin: 0 0 15px;
      letter-spacing: -0.01em;
      font-weight: 450;
    }
    :host(.df-theme-light) .df-tour-desc {
      color: #4b5563;
    }
    .df-tour-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .df-tour-btn {
      font-family: inherit;
      font-size: 12px;
      font-weight: 600;
      border-radius: 9px;
      border: none;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      transition: all 0.18s ease;
      outline: none;
    }
    .df-tour-btn-skip {
      background: transparent;
      color: rgba(235, 235, 245, 0.55);
      padding: 6.5px 6px;
    }
    :host(.df-theme-light) .df-tour-btn-skip {
      color: #8e8e93;
    }
    .df-tour-btn-skip:hover {
      color: #60a5fa;
    }
    :host(.df-theme-light) .df-tour-btn-skip:hover {
      color: #007AFF;
    }
    .df-tour-nav-btns {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .df-tour-btn-back {
      background: rgba(255, 255, 255, 0.08);
      color: rgba(255, 255, 255, 0.88);
      border: 1px solid rgba(255, 255, 255, 0.14);
      padding: 6.5px 13px;
    }
    :host(.df-theme-light) .df-tour-btn-back {
      background: rgba(0, 122, 255, 0.05);
      color: #374151;
      border-color: rgba(0, 122, 255, 0.16);
    }
    .df-tour-btn-back:hover {
      background: rgba(0, 122, 255, 0.15);
      color: #60a5fa;
      border-color: rgba(0, 122, 255, 0.35);
    }
    :host(.df-theme-light) .df-tour-btn-back:hover {
      background: rgba(0, 122, 255, 0.12);
      color: #0066cc;
      border-color: rgba(0, 122, 255, 0.32);
    }
    .df-tour-btn-next {
      background: linear-gradient(135deg, #007AFF 0%, #0062D2 100%) !important;
      color: #ffffff !important;
      font-weight: 650;
      padding: 6.5px 15px;
      border-radius: 9px;
      border: 1px solid rgba(255, 255, 255, 0.18) !important;
      box-shadow: 0 3px 12px rgba(0, 122, 255, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.25) !important;
      transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1) !important;
    }
    .df-tour-btn-next:hover {
      background: linear-gradient(135deg, #0A84FF 0%, #0071E3 100%) !important;
      box-shadow: 0 5px 16px rgba(0, 122, 255, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important;
      transform: translateY(-1px);
    }
    .df-tour-btn-next:active {
      transform: scale(0.97);
      box-shadow: 0 2px 6px rgba(0, 122, 255, 0.35) !important;
    }
    :host(.df-theme-light) .df-tour-btn-next {
      background: linear-gradient(135deg, #007AFF 0%, #0062D2 100%) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 12px rgba(0, 122, 255, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.25) !important;
    }
    :host(.df-theme-light) .df-tour-btn-next:hover {
      background: linear-gradient(135deg, #0A84FF 0%, #0071E3 100%) !important;
      box-shadow: 0 5px 16px rgba(0, 122, 255, 0.5) !important;
    }
    .df-tour-btn-next.finish {
      background: linear-gradient(135deg, #007AFF 0%, #0056b3 100%) !important;
      color: #ffffff !important;
      box-shadow: 0 3px 14px rgba(0, 122, 255, 0.45) !important;
    }
    .df-tour-btn-next.finish:hover {
      background: linear-gradient(135deg, #0A84FF 0%, #0062D2 100%) !important;
    }
    :host(.df-theme-light) .df-tour-btn-next.finish {
      background: linear-gradient(135deg, #007AFF 0%, #0056b3 100%) !important;
      color: #ffffff !important;
    }
    /* Ultra-Specific Override: In Vertical Dock, ONLY the Pen icon and side-chevron are shown — ZERO text */
    .df-toolbar-wrapper.df-vertical .df-draw-text,
    .df-toolbar-wrapper.df-vertical .df-draw-main-btn .df-draw-text,
    .df-toolbar-wrapper.df-vertical #df-draw-btn .df-draw-text,
    .df-toolbar-wrapper.df-vertical #df-draw-btn.active .df-draw-text,
    .df-toolbar-wrapper.df-vertical .df-btn.active .df-draw-text,
    :host(.df-theme-light) .df-toolbar-wrapper.df-vertical .df-draw-text,
    :host(.df-theme-light) .df-toolbar-wrapper.df-vertical #df-draw-btn.active .df-draw-text {
      display: none !important;
      visibility: hidden !important;
      width: 0 !important;
      height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      position: absolute !important;
      pointer-events: none !important;
      opacity: 0 !important;
    }
    .df-toolbar-wrapper.df-vertical .df-draw-main-btn {
      width: 42px !important;
      min-width: 42px !important;
      max-width: 42px !important;
      height: 36px !important;
      padding: 0 0 0 6px !important;
      justify-content: space-between !important;
      gap: 1px !important;
      box-sizing: border-box !important;
      overflow: hidden !important;
    }
    .df-toolbar-wrapper.df-vertical .df-draw-main-btn #df-draw-active-icon {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      width: 17px !important;
      height: 17px !important;
      margin: 0 !important;
      flex-shrink: 0 !important;
    }
    .df-toolbar-wrapper.df-vertical .df-draw-main-btn .df-draw-chevron-trigger {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      width: 18px !important;
      height: 100% !important;
      margin: 0 !important;
      flex-shrink: 0 !important;
    }
  `;
  shadow.appendChild(styleEl);

  // Local customization: keep only Color, Pen, Sketch Board, Clear All and Close on the toolbar.
  const localTrimStyle = document.createElement('style');
  localTrimStyle.textContent = `
    #df-highlighter-picker-wrapper,
    #df-eraser-btn,
    #df-shape-picker-wrapper,
    #df-stamp-picker-wrapper,
    #df-text-btn,
    #df-laser-picker-wrapper,
    #df-spotlight-picker-wrapper,
    #df-undo-btn,
    #df-redo-btn,
    #df-camera-btn,
    #df-save-btn,
    #df-orient-btn,
    .df-divider.df-local-hidden {
      display: none !important;
    }
    #df-board-btn.df-board-on {
      background: rgba(10, 132, 255, 0.22) !important;
      border: 1px solid rgba(10, 132, 255, 0.55) !important;
      color: #0a84ff !important;
    }
    #df-board-btn.df-board-on svg {
      color: #0a84ff !important;
      stroke: #0a84ff !important;
    }
  `;
  shadow.appendChild(localTrimStyle);

  // --- BUILD TOOLBAR HTML ---
  const wrapper = document.createElement('div');
  wrapper.className = 'df-toolbar-wrapper hidden';
  wrapper.id = 'df-toolbar-wrapper';
  wrapper.innerHTML = `
    <div class="df-toolbar" id="df-toolbar" style="cursor: pointer !important; pointer-events: auto !important;">
      <div class="df-drag-handle" id="df-drag-handle" style="cursor: grab !important; cursor: var(--df-cur-grab, grab) !important; pointer-events: auto !important; touch-action: none !important;" data-tip="${i18n('drag_tip', 'Drag: Move • Click: Minimize • 2×Click: Vertical Dock')}">${ICONS.drag}</div>

      <div class="df-divider"></div>

      <!-- Apple Unified Color Studio Split Button & Popout -->
      <div class="df-color-picker-wrapper" id="df-color-picker-wrapper">
        <button class="df-btn df-color-main-btn" id="df-color-btn" data-tip="${i18n('tool_color_studio', 'Color Studio')}">
          <span class="df-color-active-swatch" id="df-color-active-chip" style="background-color: ${state.color || '#FFE600'};"></span>
          <span class="df-chevron-trigger df-color-chevron-trigger" id="df-color-chevron-trigger" title="${i18n('tool_color_studio', 'Color Studio')}">
            <span class="df-chevron-icon">${ICONS.chevron}</span>
          </span>
        </button>

        <!-- Ultra-Clean Apple-Style Color Studio Popout Anchored Directly Below Color Button -->
        <div class="df-popout" id="df-popout">
          <!-- Segmented Tab Switcher -->
          <div class="df-color-segmented">
            <button class="df-color-seg-btn active" id="df-color-tab-palette" type="button">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>
              <span>Palette</span>
            </button>
            <button class="df-color-seg-btn" id="df-color-tab-custom" type="button">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m9.17 14.83-4.24 4.24"/></svg>
              <span>Custom</span>
            </button>
          </div>

          <!-- VIEW 1: PALETTE -->
          <div class="df-color-view" id="df-color-view-palette">
            <div class="df-color-grid" id="df-color-grid"></div>
          </div>

          <!-- VIEW 2: CUSTOM STUDIO (Interactive Spectrum & Sliders) -->
          <div class="df-color-view" id="df-color-view-custom" style="display: none;">
            <div class="df-color-custom-header">
              <div class="df-color-live-swatch" id="df-custom-live-swatch" style="background-color: ${state.color || '#FFE600'};"></div>
              <div class="df-color-hex-box">
                <span class="df-color-hex-hash">#</span>
                <input type="text" class="df-color-hex-input" id="df-custom-hex-input" value="${(state.color || '#FFE600').replace('#', '').toUpperCase()}" maxlength="6" spellcheck="false">
              </div>
              <button class="df-color-copy-btn" id="df-custom-copy-btn" type="button" title="Copy Hex Code">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
              </button>
            </div>

            <div class="df-color-slider-group">
              <div class="df-color-slider-label-row">
                <span>Spectrum Hue</span>
                <span class="df-color-slider-val-hint" id="df-custom-hue-val">54°</span>
              </div>
              <input type="range" class="df-color-hue-slider" id="df-custom-hue-slider" min="0" max="360" value="54">
            </div>

            <div class="df-color-slider-group">
              <div class="df-color-slider-label-row">
                <span>Shade & Tint</span>
                <span class="df-color-slider-val-hint" id="df-custom-shade-val">50%</span>
              </div>
              <input type="range" class="df-color-shade-slider" id="df-custom-shade-slider" min="0" max="100" value="50">
            </div>

            <div class="df-color-quick-shades">
              <button class="df-color-shade-dot" data-col="#FF3B30" style="background: #FF3B30;" type="button" title="Vivid Red"></button>
              <button class="df-color-shade-dot" data-col="#FF9500" style="background: #FF9500;" type="button" title="Amber Orange"></button>
              <button class="df-color-shade-dot" data-col="#FFE600" style="background: #FFE600;" type="button" title="Sun Yellow"></button>
              <button class="df-color-shade-dot" data-col="#34C759" style="background: #34C759;" type="button" title="Neon Green"></button>
              <button class="df-color-shade-dot" data-col="#007AFF" style="background: #007AFF;" type="button" title="Apple Blue"></button>
              <button class="df-color-shade-dot" data-col="#AF52DE" style="background: #AF52DE;" type="button" title="Royal Purple"></button>
              <button class="df-color-shade-dot" data-col="#FFFFFF" style="background: #FFFFFF;" type="button" title="Pure White"></button>
              <button class="df-color-shade-dot" data-col="#000000" style="background: #000000;" type="button" title="Pure Black"></button>
            </div>

            <button class="df-color-apply-btn" id="df-custom-apply-btn" type="button">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
              <span>Apply & Add to Recents</span>
            </button>
          </div>
        </div>
      </div>

      <div class="df-divider"></div>

      <!-- 1st: Highlighter -->
      <div class="df-highlighter-picker-wrapper" id="df-highlighter-picker-wrapper">
        <button class="df-btn df-highlighter-main-btn" id="df-highlighter-btn" data-tool="highlighter" data-tip="${i18n('tool_highlighter', 'Highlighter')}">
          <span id="df-highlighter-active-icon">${ICONS.highlighter}</span>
          <span class="df-chevron-trigger df-highlighter-chevron-trigger" id="df-highlighter-chevron-trigger" title="${i18n('tool_highlighter', 'Highlighter')}">
            <span class="df-chevron-icon">${ICONS.chevron}</span>
          </span>
        </button>
      </div>

      <!-- 2nd: Draw (with Pen Tip + "Draw" text + Chevron) -->
      <div class="df-draw-picker-wrapper" id="df-draw-picker-wrapper">
        <button class="df-btn df-draw-main-btn" id="df-draw-btn" data-tool="pen" data-tip="${i18n('tool_pen', 'Draw Pen')}">
          <span id="df-draw-active-icon">${ICONS.pen}</span>
          <span class="df-draw-text">${i18n('label_draw', 'Draw')}</span>
          <span class="df-chevron-trigger df-draw-chevron-trigger" id="df-draw-chevron-trigger" title="${i18n('tool_pen', 'Draw Pen')}">
            <span class="df-chevron-icon">${ICONS.chevron}</span>
          </span>
        </button>
      </div>

      <!-- Local customization: semi-transparent sketch board toggle -->
      <button class="df-btn" id="df-board-btn" type="button" data-tip="画布（半透明草稿纸）"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="14" rx="2"/><path d="M7 13c2-3 4-4 6-2s3 0 4-2"/><path d="M8 21l4-4 4 4"/></svg></button>

      <!-- 3rd: Eraser -->
      <button class="df-btn" data-tool="eraser" id="df-eraser-btn" data-tip="${i18n('tool_eraser', 'Eraser')}">${ICONS.eraser}</button>

      <div class="df-divider df-local-hidden"></div>

      <!-- Unified Shapes Button -->
      <div class="df-shape-picker-wrapper" id="df-shape-picker-wrapper">
        <button class="df-btn df-shape-main-btn" id="df-shape-btn" data-tool-group="shapes" data-tip="${i18n('tool_shapes', 'Shapes')}">
          <span id="df-shape-active-icon">${ICONS.shapes}</span>
          <span class="df-chevron-trigger df-shape-chevron-trigger" id="df-shape-chevron-trigger" title="${i18n('tool_shapes', 'Shapes')}">
            <span class="df-chevron-icon">${ICONS.chevron}</span>
          </span>
        </button>
      </div>

      <!-- Quick Stickers Studio -->
      <div class="df-stamp-picker-wrapper" id="df-stamp-picker-wrapper">
        <button class="df-btn df-stamp-main-btn" id="df-stamp-btn" data-tool="stamp" type="button" data-tip="${i18n('tool_stickers', 'Stickers')}">
          <span class="df-stamp-active-icon" id="df-stamp-active-icon">${ICONS.stampBadge}</span>
          <span class="df-chevron-trigger df-stamp-chevron-trigger" id="df-stamp-chevron-trigger" title="${i18n('tool_stickers', 'Stickers')}">
            <span class="df-chevron-icon">${ICONS.chevron}</span>
          </span>
        </button>

        <!-- Apple-Grade Stickers Popout -->
        <div class="df-stamp-popout" id="df-stamp-popout">
          <div class="df-stamp-top-bar">
            <div class="df-stamp-header-title">
              ${ICONS.stampBadge}
              <span>${i18n('tool_stickers', 'Stickers').toUpperCase()}</span>
            </div>
            <button class="df-stamp-clear-btn" id="df-stamp-clear-btn" type="button" title="Clear all stickers on page (Single click a sticker to delete 1 | Double-click or Right-drag to delete mass)">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
              <span>Clear</span>
            </button>
          </div>

          <!-- 4x3 Clean Grid of 12 Curated Stamps -->
          <div class="df-stamp-grid" id="df-stamp-grid">
            <!-- Row 1: Tick, Cross, Star, Fire -->
            <button class="df-stamp-dot-btn" data-stamp="check" type="button" title="Checkmark (Approved)">${ICONS.stampCheck}</button>
            <button class="df-stamp-dot-btn" data-stamp="cross" type="button" title="Cross Mark (Rejected / Bug)">${ICONS.stampCross}</button>
            <button class="df-stamp-dot-btn" data-stamp="star" type="button" title="Star (Priority / Golden Star)">${ICONS.stampStar}</button>
            <button class="df-stamp-dot-btn" data-stamp="fire" type="button" title="Fire Flame (Hot / Urgent)">${ICONS.stampFire}</button>

            <!-- Row 2: Heart, Target, Thumbs Up, Thumbs Down -->
            <button class="df-stamp-dot-btn active-stamp" data-stamp="heart" type="button" title="Heart (Love / Like)">${ICONS.stampHeart}</button>
            <button class="df-stamp-dot-btn" data-stamp="target" type="button" title="Target (Bullseye / Spot-on)">${ICONS.stampTarget}</button>
            <button class="df-stamp-dot-btn" data-stamp="thumbsUp" type="button" title="Thumbs Up (Good / Agree)">${ICONS.stampThumbsUp}</button>
            <button class="df-stamp-dot-btn" data-stamp="thumbsDown" type="button" title="Thumbs Down (Needs Work / Disagree)">${ICONS.stampThumbsDown}</button>

            <!-- Row 3: Flag, Question, Warning, Clown -->
            <button class="df-stamp-dot-btn" data-stamp="flag" type="button" title="Flag (Milestone / Note)">${ICONS.stampFlag}</button>
            <button class="df-stamp-dot-btn" data-stamp="question" type="button" title="Question Mark (Query / Doubt)">${ICONS.stampQuestion}</button>
            <button class="df-stamp-dot-btn" data-stamp="warning" type="button" title="Warning (Caution / Alert)">${ICONS.stampWarning}</button>
            <button class="df-stamp-dot-btn" data-stamp="clown" type="button" title="Clown (Funny / Joke)">${ICONS.stampClown}</button>
          </div>

          <!-- Size Segmented Control: S (22px) | M (34px) | L (48px) -->
          <div class="df-stamp-size-row">
            <span class="df-stamp-size-label">Size</span>
            <div class="df-stamp-size-segmented">
              <button class="df-stamp-size-btn" data-size="S" type="button">S</button>
              <button class="df-stamp-size-btn active" data-size="M" type="button">M</button>
              <button class="df-stamp-size-btn" data-size="L" type="button">L</button>
            </div>
          </div>
        </div>
      </div>

      <!-- Text Note Button (Direct 1-Click Activate) -->
      <button class="df-btn" data-tool="text" id="df-text-btn" data-tip="${i18n('tool_text', 'Text')}">${ICONS.text}</button>

      <!-- Pointer Trail Unified Button -->
      <div class="df-laser-picker-wrapper" id="df-laser-picker-wrapper">
        <button class="df-btn df-laser-main-btn" id="df-laser-btn" data-tool="laser" data-tip="${i18n('tool_laser', 'Pointer Trail')}">
          <span id="df-laser-active-icon">${ICONS.laser}</span>
          <span class="df-chevron-trigger df-laser-chevron-trigger" id="df-laser-chevron-trigger" title="${i18n('tool_laser', 'Pointer Trail')}">
            <span class="df-chevron-icon">${ICONS.chevron}</span>
          </span>
        </button>
      </div>

      <!-- Spotlight Unified Button -->
      <div class="df-spotlight-picker-wrapper" id="df-spotlight-picker-wrapper">
        <button class="df-btn df-spotlight-main-btn" id="df-spotlight-btn" data-tip="${i18n('tool_spotlight', 'Spotlight')}">
          <span id="df-spotlight-active-icon">${ICONS.spotlight}</span>
          <span class="df-chevron-trigger df-spotlight-chevron-trigger" id="df-spotlight-chevron-trigger" title="${i18n('tool_spotlight', 'Spotlight')}">
            <span class="df-chevron-icon">${ICONS.chevron}</span>
          </span>
        </button>

        <!-- Apple Classic Spotlight Studio Popout -->
        <div class="df-spotlight-popout" id="df-spotlight-popout">
          <div class="df-spotlight-top-bar">
            <span class="df-spotlight-header-title">
              <span class="df-spotlight-header-icon" id="df-spotlight-header-icon">${ICONS.spotlight}</span>
              <span>${i18n('tool_spotlight', 'Spotlight')}</span>
            </span>
            <span class="df-spotlight-slider-val" id="df-spotlight-header-val">${state.spotlightRadius || 150}px</span>
          </div>

          <!-- Mode Segmented Row (3 Clean Modes: Circle, Ruler, Frame) -->
          <div class="df-spotlight-mode-row" id="df-spotlight-mode-row">
            <button class="df-spotlight-mode-btn ${(!state.spotlightMode || state.spotlightMode === 'circle') ? 'active' : ''}" data-mode="circle" title="Circle: Stage Follow-Spot">
              ${ICONS.spotlightCircle} <span>${i18n('spotlight_circle', 'Circle')}</span>
            </button>
            <button class="df-spotlight-mode-btn ${state.spotlightMode === 'ruler' ? 'active' : ''}" data-mode="ruler" title="Ruler: Reading Band">
              ${ICONS.spotlightRuler} <span>${i18n('spotlight_ruler', 'Ruler')}</span>
            </button>
            <button class="df-spotlight-mode-btn ${state.spotlightMode === 'frame' ? 'active' : ''}" data-mode="frame" title="Frame: Focus Capsule">
              ${ICONS.spotlightFrame} <span>${i18n('spotlight_frame', 'Frame')}</span>
            </button>
          </div>

          <!-- Precision Sliders -->
          <div class="df-spotlight-slider-group">
            <div class="df-spotlight-slider-row">
              <span class="df-spotlight-slider-label">${i18n('slider_size', 'Size')}</span>
              <input type="range" class="df-spotlight-range" id="df-spotlight-size-slider" min="60" max="320" value="${state.spotlightRadius || 150}" step="2">
              <span class="df-spotlight-slider-val" id="df-spotlight-size-val">${state.spotlightRadius || 150}px</span>
            </div>
            <div class="df-spotlight-slider-row">
              <span class="df-spotlight-slider-label">${i18n('slider_dim', 'Dim')}</span>
              <input type="range" class="df-spotlight-range" id="df-spotlight-dim-slider" min="25" max="95" value="${Math.round((state.spotlightDim || 0.78) * 100)}" step="1">
              <span class="df-spotlight-slider-val" id="df-spotlight-dim-val">${Math.round((state.spotlightDim || 0.78) * 100)}%</span>
            </div>
          </div>
        </div>
      </div>

      <div class="df-divider"></div>

      <!-- Actions -->
      <button class="df-btn" id="df-undo-btn" data-tip="${i18n('tool_undo', 'Undo')}">${ICONS.undo}</button>
      <button class="df-btn" id="df-redo-btn" data-tip="${i18n('tool_redo', 'Redo')}">${ICONS.redo}</button>
      <!-- Direct 1-Click Screenshot Action -->
      <button class="df-btn" id="df-camera-btn" data-tip="${i18n('tool_screenshot', 'Screenshot')}">${ICONS.camera}</button>
      <button class="df-btn" id="df-save-btn" data-tip="${i18n('tool_save', 'Save')}">${ICONS.save}</button>
      <button class="df-btn" id="df-trash-btn" data-tip="${i18n('tool_clear_all', 'Clear All')}">${ICONS.trash}</button>

      <div class="df-divider"></div>
      <button class="df-btn df-orient-btn" id="df-orient-btn" type="button" style="cursor: pointer !important;" data-tip="${i18n('tool_vertical_dock', 'Vertical Dock')}">${ICONS.orientVertical}</button>
      <button class="df-btn df-exit-btn" id="df-exit-btn" style="cursor: pointer !important;" data-tip="${i18n('tool_close', 'Close')}">${ICONS.close}</button>
    </div>

    <!-- Ultra-Clean Apple-Style Draw Studio Popout -->
    <div class="df-draw-popout" id="df-draw-popout">
      <div class="df-draw-top-bar">
        <span class="df-draw-header-title">${i18n('draw_studio_title', 'Draw Studio')}</span>
        <span class="df-draw-slider-val" id="df-draw-slider-val">${state.width || 4}px</span>
      </div>

      <!-- Mode Toggle: Smooth Pen vs Vanishing Pen -->
      <div class="df-draw-mode-row">
        <button class="df-draw-option-btn ${state.drawSubTool !== 'vanishing' ? 'active' : ''}" id="df-draw-opt-pen" title="Smooth Pen (Permanent ink)">
          ${ICONS.pen} <span>${i18n('draw_mode_smooth', 'Smooth')}</span>
        </button>
        <button class="df-draw-option-btn ${state.drawSubTool === 'vanishing' ? 'active' : ''}" id="df-draw-opt-vanishing" title="Vanishing Pen (Disappears in 3s)">
          ${ICONS.vanishing} <span>${i18n('draw_mode_vanishing', 'Vanishing')}</span>
        </button>
      </div>

      <!-- Live Translucent Ribbon Preview -->
      <div class="df-draw-preview-container" id="df-draw-preview-container">
        <svg class="df-draw-preview-svg" viewBox="0 0 200 32">
          <path id="df-draw-preview-path" d="M 12 16 C 55 8, 85 24, 130 16 C 152 12, 170 14, 188 16" fill="none" stroke="${state.color || '#FFE600'}" stroke-width="${Math.min(20, Math.max(2.5, state.width || 4))}" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>

      <!-- Quick Preset Thickness Pills -->
      <div class="df-draw-presets-row" id="df-draw-presets-row">
        <button class="df-draw-preset-btn ${state.width === 2 ? 'active' : ''}" data-width="2" title="Fine (2px)">
          <span class="df-draw-preset-dot" style="width: 3px; height: 3px;"></span>
          <span>Fine</span>
        </button>
        <button class="df-draw-preset-btn ${(!state.width || state.width === 4) ? 'active' : ''}" data-width="4" title="Medium (4px)">
          <span class="df-draw-preset-dot" style="width: 5px; height: 5px;"></span>
          <span>Med</span>
        </button>
        <button class="df-draw-preset-btn ${state.width === 8 ? 'active' : ''}" data-width="8" title="Bold (8px)">
          <span class="df-draw-preset-dot" style="width: 8px; height: 8px;"></span>
          <span>Bold</span>
        </button>
        <button class="df-draw-preset-btn ${state.width === 14 ? 'active' : ''}" data-width="14" title="Heavy (14px)">
          <span class="df-draw-preset-dot" style="width: 12px; height: 12px;"></span>
          <span>Heavy</span>
        </button>
      </div>

      <!-- Precision Range Slider -->
      <div class="df-draw-slider-box">
        <div class="df-draw-slider-header">
          <span>Thickness</span>
          <span class="df-draw-slider-range-hint">1px – 32px</span>
        </div>
        <input type="range" id="df-draw-thickness-slider" min="1" max="32" value="${state.width || 4}" class="df-draw-range-input">
      </div>
    </div>

    <!-- Ultra-Clean Apple-Style Highlighter Studio Popout -->
    <div class="df-highlighter-popout" id="df-highlighter-popout">
      <div class="df-hl-top-bar">
        <span class="df-hl-header-title">Highlighter</span>
        <span class="df-hl-slider-val" id="df-hl-slider-val">${state.highlighterWidth || 28}px</span>
      </div>

      <!-- Mode Toggle: Freehand Marker vs Straight Text Line -->
      <div class="df-draw-mode-row">
        <button class="df-draw-option-btn ${state.highlighterMode !== 'line' ? 'active' : ''}" id="df-hl-opt-freehand" type="button" title="Freehand Marker (Hold at end to snap straight)">
          ${ICONS.highlighter} <span>Freehand</span>
        </button>
        <button class="df-draw-option-btn ${state.highlighterMode === 'line' ? 'active' : ''}" id="df-hl-opt-line" type="button" title="Straight Highlight Bar (Ideal for text lines)">
          ${ICONS.line} <span>Straight</span>
        </button>
      </div>

      <!-- Live Translucent Ribbon Preview -->
      <div class="df-hl-preview-container" id="df-hl-preview-container">
        <svg class="df-hl-preview-svg" viewBox="0 0 200 32">
          <path id="df-hl-preview-path" d="M 12 16 C 55 8, 85 24, 130 16 C 152 12, 170 14, 188 16" fill="none" stroke="${state.color || '#FFE600'}" stroke-width="${Math.min(24, Math.max(12, Math.round((state.highlighterWidth || 28) * 0.65)))}" stroke-opacity="0.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>

      <!-- Quick Preset Thickness Pills -->
      <div class="df-hl-presets-row" id="df-hl-presets-row">
        <button class="df-hl-preset-btn ${state.highlighterWidth === 18 ? 'active' : ''}" data-width="18" title="Fine (18px)">
          <span class="df-hl-preset-dot" style="width: 4px; height: 4px;"></span>
          <span>Fine</span>
        </button>
        <button class="df-hl-preset-btn ${(!state.highlighterWidth || state.highlighterWidth === 28) ? 'active' : ''}" data-width="28" title="Medium (28px)">
          <span class="df-hl-preset-dot" style="width: 7px; height: 7px;"></span>
          <span>Med</span>
        </button>
        <button class="df-hl-preset-btn ${state.highlighterWidth === 38 ? 'active' : ''}" data-width="38" title="Broad (38px)">
          <span class="df-hl-preset-dot" style="width: 10px; height: 10px;"></span>
          <span>Broad</span>
        </button>
        <button class="df-hl-preset-btn ${state.highlighterWidth === 50 ? 'active' : ''}" data-width="50" title="Jumbo (50px)">
          <span class="df-hl-preset-dot" style="width: 13px; height: 13px;"></span>
          <span>Jumbo</span>
        </button>
      </div>

      <!-- Precision Range Slider -->
      <div class="df-hl-slider-box">
        <div class="df-hl-slider-header">
          <span>Thickness</span>
          <span class="df-hl-slider-range-hint">14px – 60px</span>
        </div>
        <input type="range" id="df-hl-thickness-slider" min="14" max="60" value="${state.highlighterWidth || 28}" class="df-hl-range-input">
      </div>
    </div>

    <!-- Ultra-Clean Apple-Style Pointer Trail Popout -->
    <div class="df-laser-popout" id="df-laser-popout">
      <div class="df-laser-top-bar">
        <span class="df-laser-header-title">
          <span class="df-laser-header-icon" id="df-laser-header-icon">${ICONS.laser}</span>
          <span>Pointer Trail</span>
        </span>
      </div>

      <!-- Mode Selector (Segmented Pills: Stream, Stardust, Plasma) -->
      <div class="df-laser-mode-row" id="df-laser-mode-row">
        <button class="df-laser-mode-btn ${(state.laserStyle === 'stream' || state.laserStyle === 'beam' || state.laserStyle === 'trail' || !state.laserStyle) ? 'active' : ''}" data-style="stream" title="Stream (Continuous silky laser ribbon)">
          ${ICONS.laserStream} <span>Stream</span>
        </button>
        <button class="df-laser-mode-btn ${(state.laserStyle === 'stardust' || state.laserStyle === 'comet' || state.laserStyle === 'sparkle') ? 'active' : ''}" data-style="stardust" title="Stardust (Twinkling cosmic stars & sparkle trail)">
          ${ICONS.laserStardust} <span>Stardust</span>
        </button>
        <button class="df-laser-mode-btn ${(state.laserStyle === 'plasma' || state.laserStyle === 'electric' || state.laserStyle === 'glow') ? 'active' : ''}" data-style="plasma" title="Plasma (High-voltage crackling electric lightning)">
          ${ICONS.laserPlasma} <span>Plasma</span>
        </button>
      </div>

      <!-- Live Translucent Laser Preview Container -->
      <div class="df-laser-preview-container" id="df-laser-preview-container">
        <svg class="df-laser-preview-svg" viewBox="0 0 200 34" id="df-laser-preview-svg">
          <defs>
            <filter id="df-laser-preview-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur"/>
              <feMerge>
                <feMergeNode in="blur"/>
                <feMergeNode in="SourceGraphic"/>
              </feMerge>
            </filter>
            <filter id="df-laser-preview-wide" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="5.5" result="blur"/>
              <feMerge>
                <feMergeNode in="blur"/>
                <feMergeNode in="SourceGraphic"/>
              </feMerge>
            </filter>
          </defs>
          <path id="df-laser-preview-glow-path" d="M 14 17 C 55 10, 85 24, 135 17 C 152 14, 166 16, 178 17" fill="none" stroke="#10B981" stroke-width="8" stroke-opacity="0.35" stroke-linecap="round" filter="url(#df-laser-preview-glow)"/>
          <path id="df-laser-preview-path" d="M 14 17 C 55 10, 85 24, 135 17 C 152 14, 166 16, 178 17" fill="none" stroke="#10B981" stroke-width="3" stroke-linecap="round"/>
          <path id="df-laser-preview-core" d="M 14 17 C 55 10, 85 24, 135 17 C 152 14, 166 16, 178 17" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/>
          <circle id="df-laser-preview-dot-glow" cx="178" cy="17" r="6" fill="#10B981" fill-opacity="0.4" filter="url(#df-laser-preview-glow)"/>
          <circle id="df-laser-preview-dot-mid" cx="178" cy="17" r="3" fill="#10B981"/>
          <circle id="df-laser-preview-dot-core" cx="178" cy="17" r="1.4" fill="#ffffff"/>
          <!-- Stardust Preview Elements -->
          <g id="df-laser-preview-stardust" style="display: none;">
            <path d="M 35 15 L 36.5 17 L 35 19 L 33.5 17 Z" fill="#ffffff"/>
            <circle id="df-laser-preview-dust-1" cx="58" cy="12" r="1.8" fill="#10B981"/>
            <path d="M 85 22 L 87.5 24.5 L 85 27 L 82.5 24.5 Z" fill="#ffffff"/>
            <circle id="df-laser-preview-dust-2" cx="112" cy="16" r="2.2" fill="#10B981"/>
            <path d="M 142 15 L 145 18 L 142 21 L 139 18 Z" fill="#ffffff"/>
            <circle id="df-laser-preview-dust-3" cx="162" cy="14" r="2.6" fill="#10B981"/>
            <path id="df-laser-preview-star-tip" d="M 178 9 L 180.5 14.5 L 186 17 L 180.5 19.5 L 178 25 L 175.5 19.5 L 170 17 L 175.5 14.5 Z" fill="#ffffff" filter="url(#df-laser-preview-glow)"/>
          </g>
          <!-- Plasma Electric Branch Preview -->
          <g id="df-laser-preview-plasma" style="display: none;">
            <path d="M 75 11 L 82 4" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/>
            <path d="M 132 23 L 139 30" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/>
          </g>
        </svg>
      </div>

      <!-- Executive Color Palette (Ruby, Emerald, Sapphire, Solar, Toolbar Sync) -->
      <div class="df-laser-palette-row" id="df-laser-palette-row">
        <button class="df-laser-theme-swatch ${state.laserTheme === 'ruby' ? 'active' : ''}" data-theme="ruby" title="Ruby Laser" style="--swatch-col:#ef4444;"></button>
        <button class="df-laser-theme-swatch ${state.laserTheme === 'emerald' ? 'active' : ''}" data-theme="emerald" title="Emerald Presenter" style="--swatch-col:#10b981;"></button>
        <button class="df-laser-theme-swatch ${state.laserTheme === 'sapphire' ? 'active' : ''}" data-theme="sapphire" title="Sapphire Digital" style="--swatch-col:#06b6d4;"></button>
        <button class="df-laser-theme-swatch ${state.laserTheme === 'solar' ? 'active' : ''}" data-theme="solar" title="Solar Amber" style="--swatch-col:#f59e0b;"></button>
        <button class="df-laser-theme-swatch ${state.laserTheme === 'sync' ? 'active' : ''}" data-theme="sync" title="Match Toolbar Color" style="--swatch-col:linear-gradient(135deg, #10b981, #06b6d4, #f59e0b, #ef4444);"></button>
      </div>

      <!-- Precision Range Slider -->
      <div class="df-laser-slider-box">
        <div class="df-laser-slider-header">
          <span>Trail Size</span>
          <span class="df-laser-slider-val" id="df-laser-slider-val">${state.laserDotSize || 4}px</span>
        </div>
        <input type="range" class="df-laser-range-input" id="df-laser-slider" min="2" max="24" value="${state.laserDotSize || 4}">
      </div>
    </div>

    <!-- Ultra-Clean Modern Apple Shapes Popout -->
    <div class="df-shapes-popout" id="df-shapes-popout">
      <!-- Style Mode: Outline vs Fill -->
      <div class="df-shapes-segmented">
        <button class="df-shapes-seg-btn ${!state.fillShape ? 'active' : ''}" id="df-shapes-opt-outline" title="Outline Mode">Outline</button>
        <button class="df-shapes-seg-btn ${state.fillShape ? 'active' : ''}" id="df-shapes-opt-fill" title="Filled Mode">Fill</button>
      </div>

      <!-- Clean 4x2 Shapes Icon Grid (NO boxes, NO letters, NO text) -->
      <div class="df-shapes-icon-grid" id="df-shapes-grid"></div>

      <!-- Sleek Thickness Slider -->
      <div class="df-shapes-thickness-box">
        <div class="df-shapes-slider-header">
          <span>Thickness</span>
          <span class="df-shapes-slider-val" id="df-shapes-slider-val">${state.width || 4}px</span>
        </div>
        <input type="range" id="df-shapes-thickness-slider" min="1" max="32" value="${state.width || 4}" class="df-shapes-range-input">
      </div>
    </div>



    <!-- Hidden internal bindings so legacy code runs safely -->
    <div style="display:none !important;">
        <span id="df-width-val">4</span>
        <input type="range" id="df-width-slider" min="1" max="36" value="${state.width || 4}">
        <div id="df-preview-dot"></div>
        <input type="checkbox" id="df-fill-toggle">
        <select id="df-eraser-select"><option value="stroke">Stroke</option></select>
      </div>
    </div>
  `;
  shadow.appendChild(wrapper);

  // --- BULLETPROOF CURSOR ENFORCEMENT ---
  const tbEl = shadow.getElementById('df-toolbar');
  if (tbEl) {
    tbEl.style.setProperty('cursor', 'pointer', 'important');
  }
  const initialDragHandle = shadow.getElementById('df-drag-handle');
  if (initialDragHandle) {
    initialDragHandle.style.setProperty('cursor', 'grab', 'important');
    initialDragHandle.style.setProperty('cursor', 'var(--df-cur-grab, grab)', 'important');
    initialDragHandle.addEventListener('pointerenter', () => {
      if (!isDraggingToolbar) {
        initialDragHandle.style.setProperty('cursor', 'grab', 'important');
        initialDragHandle.style.setProperty('cursor', 'var(--df-cur-grab, grab)', 'important');
      }
    });
  }
  shadow.querySelectorAll('.df-toolbar, .df-toolbar *, .df-btn, button, .df-chevron-trigger, .df-color-dot, .df-draw-option-btn, .df-stamp-dot-btn, .df-stamp-size-btn, .df-stamp-clear-btn, .df-spotlight-mode-btn').forEach(b => {
    if (b.id !== 'df-drag-handle' && !b.closest?.('#df-drag-handle')) {
      b.style.setProperty('cursor', 'pointer', 'important');
    }
  });

  // Fast capture-phase cursor guard on toolbar wrapper: 0ms real-time guarantee across fast mouse movement
  wrapper.addEventListener('pointerover', (e) => {
    const target = e.target;
    if (!target) return;
    if (target.id === 'df-drag-handle' || target.closest?.('#df-drag-handle')) {
      const h = shadow.getElementById('df-drag-handle');
      const curState = isDraggingToolbar ? 'grabbing' : 'grab';
      const curVar = isDraggingToolbar ? 'var(--df-cur-grabbing, grabbing)' : 'var(--df-cur-grab, grab)';
      if (h) {
        h.style.setProperty('cursor', curState, 'important');
        h.style.setProperty('cursor', curVar, 'important');
      }
      if (target && target.style) {
        target.style.setProperty('cursor', curState, 'important');
        target.style.setProperty('cursor', curVar, 'important');
      }
    } else if (target.closest?.('.df-toolbar') || target.closest?.('.df-btn') || target.tagName === 'BUTTON') {
      const btn = target.closest?.('.df-btn') || target;
      if (btn && btn.style) btn.style.setProperty('cursor', 'pointer', 'important');
    }
  }, { capture: true, passive: true });

  // Minimized Floating Pill (Apple Dynamic Island Capsule)
  const drawlyLogoUrl = (typeof chrome !== 'undefined' && chrome?.runtime?.getURL)
    ? chrome.runtime.getURL('icons/icon-48.png')
    : '';

  const minBadge = document.createElement('div');
  minBadge.className = 'df-minimized-badge';
  minBadge.id = 'df-min-badge';
  minBadge.innerHTML = `
    <div class="df-min-expand-area" id="df-min-expand-area">
      <div class="df-min-logo-chip">
        ${drawlyLogoUrl
          ? `<img class="df-min-logo-img" src="${drawlyLogoUrl}" alt="Drawly" draggable="false" />`
          : `<svg class="df-min-logo-img" width="26" height="26" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="11" fill="#FF3B30"/><path d="M16.5 4.5a2.121 2.121 0 0 1 3 3L7.5 19.5l-4 1 1-4L16.5 4.5z" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`}
      </div>
      <div class="df-min-info">
        <span class="df-min-title">Drawly</span>
        <span class="df-min-pill-action">
          <span>Expand</span>
          <svg class="df-min-expand-icon" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 3 21 3 21 9"></polyline>
            <polyline points="9 21 3 21 3 15"></polyline>
            <line x1="21" y1="3" x2="14" y2="10"></line>
            <line x1="3" y1="21" x2="10" y2="14"></line>
          </svg>
        </span>
      </div>
    </div>
    <div class="df-min-divider"></div>
    <button class="df-min-close-btn" id="df-min-close-btn" type="button" title="Exit Drawly">
      ${ICONS.close}
    </button>
  `;
  shadow.appendChild(minBadge);

  // Toast (Apple Dynamic Island Capsule - Ultra-compact, Silky Spring Glide)
  const toastEl = document.createElement('div');
  toastEl.className = 'df-toast';
  shadow.appendChild(toastEl);

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    clearTimeout(toastTimer);

    // Automatically remove any shortcut or extra parenthetical hints like (Ctrl+Z), (Alt+Wheel to resize), etc.
    let cleanMsg = String(msg || '').replace(/\s*\([^)]*\)/g, '').trim();
    if (!cleanMsg) return;

    toastEl.textContent = cleanMsg;
    toastEl.classList.remove('show');
    // Force DOM reflow so subsequent calls re-trigger the smooth spring entrance
    void toastEl.offsetWidth;
    toastEl.classList.add('show');

    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.classList.remove('show');
    }, 1500);
  }

  // Presentation Spotlight Frame
  const spotlightFrame = document.createElement('div');
  spotlightFrame.className = 'df-spotlight-frame';
  spotlightFrame.id = 'df-spotlight-frame';
  shadow.appendChild(spotlightFrame);

  // ═══════════════════════════════════════════════════════════════════════
  // SHAPE TRANSFORM & MODIFICATION ENGINE
  // • Bounding Box with 4 corner resize handles
  // • Center drag handle area for moving shapes smoothly
  // • Floating Action Bar: Delete, Color Picker, Fill Toggle, Duplicate, Done
  // ═══════════════════════════════════════════════════════════════════════

  const transformOverlay = document.createElement('div');
  transformOverlay.className = 'df-transform-overlay';
  transformOverlay.id = 'df-transform-overlay';
  transformOverlay.style.display = 'none';

  transformOverlay.innerHTML = `
    <div class="df-selection-box" id="df-selection-box">
      <div class="df-selection-drag-area" id="df-drag-area" title="Drag to move"></div>
      <div class="df-resize-handle df-handle-nw" data-handle="nw" title="Scale Top-Left"></div>
      <div class="df-resize-handle df-handle-n df-edge-handle" data-handle="n" title="Scale Top"></div>
      <div class="df-resize-handle df-handle-ne" data-handle="ne" title="Scale Top-Right"></div>
      <div class="df-resize-handle df-handle-e df-edge-handle" data-handle="e" title="Scale Right"></div>
      <div class="df-resize-handle df-handle-se" data-handle="se" title="Scale Bottom-Right"></div>
      <div class="df-resize-handle df-handle-s df-edge-handle" data-handle="s" title="Scale Bottom"></div>
      <div class="df-resize-handle df-handle-sw" data-handle="sw" title="Scale Bottom-Left"></div>
      <div class="df-resize-handle df-handle-w df-edge-handle" data-handle="w" title="Scale Left"></div>

      <div class="df-rotate-handle" id="df-rotate-handle" title="Drag to Rotate 360° (Shift: 15° snap, Double-click: Reset 0°)" style="display: none;">
        <div class="df-rotate-knob">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
          </svg>
        </div>
        <div class="df-rotate-stem"></div>
      </div>

      <div class="df-floating-action-bar" id="df-action-bar">
        <!-- TEXT CONTROLS: Edit, Font Family Popover, Compact Size Stepper, Card Badge Toggle, Rotate +90° -->
        <button class="df-action-btn df-text-ctrl" id="df-action-text-edit-btn" title="Edit Text (Double-click)" style="display: none;">
          ${ICONS.edit || `<svg width="11.5" height="11.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`}
        </button>

        <button class="df-action-btn df-text-ctrl" id="df-action-text-font-btn" title="Font Family" style="display: none; width: 68px; padding: 0 6px; font-size: 11.5px; font-weight: 600; letter-spacing: -0.2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
          <span>Sans</span>
        </button>

        <div class="df-stepper-group df-text-ctrl" style="display: none;">
          <button class="df-stepper-btn" id="df-action-text-dec-btn" title="Decrease Font Size">
            <svg width="9.5" height="9.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <div class="df-action-text-size-badge" id="df-action-text-size-val" title="Font Size">18</div>
          <button class="df-stepper-btn" id="df-action-text-inc-btn" title="Increase Font Size">
            <svg width="9.5" height="9.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
        </div>

        <button class="df-action-btn df-text-ctrl" id="df-action-text-style-btn" title="Toggle Card Badge / Floating Text" style="display: none;">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="16" rx="4.5"/><path d="M8.8 15.5 12 8.5l3.2 7"/><path d="M9.8 13.6h4.4"/></svg>
        </button>

        <button class="df-action-btn df-text-ctrl" id="df-action-text-rotate-btn" title="Rotate +90°" style="display: none;">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
        </button>

        <!-- POLYGON ONLY: Sides Stepper -->
        <div class="df-stepper-group df-polygon-ctrl" id="df-action-poly-ctrl" style="display: none;" title="Polygon Sides">
          <button class="df-stepper-btn" id="df-action-poly-dec-btn" title="Decrease Sides (Min 3)">
            <svg width="9.5" height="9.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <div class="df-action-text-size-badge" id="df-action-poly-sides-val" title="Sides Count"><span>6 Sides</span></div>
          <button class="df-stepper-btn" id="df-action-poly-inc-btn" title="Increase Sides (Max 16)">
            <svg width="9.5" height="9.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
        </div>

        <!-- POLYGON ONLY: Edit Vertices Toggle Button -->
        <button class="df-action-btn df-polygon-ctrl" id="df-action-poly-edit-btn" title="Edit Polygon Vertices" style="display: none;">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20h9"/>
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
          </svg>
        </button>

        <!-- COMMON / SHAPES: Color Picker -->
        <button class="df-action-btn" id="df-action-color-btn" title="Color">
          <span class="df-action-color-dot" id="df-action-color-dot"></span>
        </button>

        <!-- SHAPES ONLY: Fill Toggle -->
        <button class="df-action-btn df-shape-ctrl" id="df-action-fill-btn" title="Fill Color (Translucent)">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 11V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h7"/><path d="m21.5 15.5-7 7-3.5-3.5 7-7 3.5 3.5z"/><path d="m14 18 3 3"/></svg>
        </button>

        <!-- COMMON: Duplicate (Clone) -->
        <button class="df-action-btn" id="df-action-clone-btn" title="Duplicate">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
        </button>

        <div class="df-action-divider"></div>

        <!-- COMMON: Delete -->
        <button class="df-action-btn danger" id="df-action-del-btn" title="Delete (Delete / Backspace)">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>

        <div class="df-action-color-popover" id="df-action-color-popover" style="display: none;"></div>
        <div class="df-action-color-popover" id="df-action-fill-popover" style="display: none;"></div>
        <div class="df-action-font-popover" id="df-action-font-popover" style="display: none;"></div>
      </div>
    </div>
    <svg class="df-curve-guide-svg" id="df-curve-guide-svg" style="display: none;">
      <line id="df-curve-guide-hit" stroke="transparent" stroke-width="20" style="cursor: crosshair; pointer-events: stroke;"/>
      <line id="df-curve-guide-line" stroke="rgba(10, 132, 255, 0.7)" stroke-dasharray="3,3" stroke-width="1.4" style="pointer-events: none;"/>
      <circle id="df-curve-guide-mid" r="3" fill="none" stroke="rgba(10, 132, 255, 0.85)" stroke-width="1.2" style="pointer-events: none;"/>
    </svg>
    <div class="df-curve-p0-handle" id="df-curve-p0-handle" title="Drag Start Point" style="display: none;"></div>
    <div class="df-curve-p1-handle" id="df-curve-p1-handle" title="Drag End Point" style="display: none;"></div>
    <div class="df-curve-bend-handle" id="df-curve-bend-handle" title="Drag to Bend Curve (Control Point)" style="display: none;"></div>
    <div class="df-poly-vertices-layer" id="df-poly-vertices-layer" style="display: none;"></div>
  `;
  shadow.appendChild(transformOverlay);

  const selectionBox = shadow.getElementById('df-selection-box');
  const dragArea = shadow.getElementById('df-drag-area');
  const polyVerticesLayer = shadow.getElementById('df-poly-vertices-layer');
  const curveBendHandle = shadow.getElementById('df-curve-bend-handle');
  const curveP0Handle = shadow.getElementById('df-curve-p0-handle');
  const curveP1Handle = shadow.getElementById('df-curve-p1-handle');
  const curveGuideSvg = shadow.getElementById('df-curve-guide-svg');
  const curveGuideHit = shadow.getElementById('df-curve-guide-hit');
  const curveGuideLine = shadow.getElementById('df-curve-guide-line');
  const curveGuideMid = shadow.getElementById('df-curve-guide-mid');
  const rotateHandle = shadow.getElementById('df-rotate-handle');
  const actionTextRotateBtn = shadow.getElementById('df-action-text-rotate-btn');
  const actionTextFontBtn = shadow.getElementById('df-action-text-font-btn');
  const actionTextEditBtn = shadow.getElementById('df-action-text-edit-btn');
  const actionTextDecBtn = shadow.getElementById('df-action-text-dec-btn');
  const actionTextSizeVal = shadow.getElementById('df-action-text-size-val');
  const actionTextIncBtn = shadow.getElementById('df-action-text-inc-btn');
  const actionTextStyleBtn = shadow.getElementById('df-action-text-style-btn');
  const actionPolyCtrl = shadow.getElementById('df-action-poly-ctrl');
  const actionPolyDecBtn = shadow.getElementById('df-action-poly-dec-btn');
  const actionPolySidesVal = shadow.getElementById('df-action-poly-sides-val');
  const actionPolyIncBtn = shadow.getElementById('df-action-poly-inc-btn');
  const actionPolyEditBtn = shadow.getElementById('df-action-poly-edit-btn');
  let isPolyEditingVertices = true;
  const actionColorBtn = shadow.getElementById('df-action-color-btn');
  const actionColorDot = shadow.getElementById('df-action-color-dot');
  const actionFillBtn = shadow.getElementById('df-action-fill-btn');
  const actionCloneBtn = shadow.getElementById('df-action-clone-btn');
  const actionDelBtn = shadow.getElementById('df-action-del-btn');
  const actionColorPopover = shadow.getElementById('df-action-color-popover');
  const actionFillPopover = shadow.getElementById('df-action-fill-popover');
  const actionFontPopover = shadow.getElementById('df-action-font-popover');

  function closeAllPopovers() {
    if (actionColorPopover) actionColorPopover.style.display = 'none';
    if (actionFillPopover) actionFillPopover.style.display = 'none';
    if (actionFontPopover) actionFontPopover.style.display = 'none';
    if (selectionBox) selectionBox.classList.remove('popover-open');
    if (transformOverlay) transformOverlay.classList.remove('popover-open');
    const isText = !!(selectedShape && selectedShape.classList && selectedShape.classList.contains('df-annotation-text'));
    if (rotateHandle) {
      rotateHandle.style.display = isText ? 'flex' : 'none';
    }
  }

  let selectedShape = null;
  let lastShapeSelectTime = 0;
  let selectScrollY = 0;
  let selectScrollX = 0;

  function getHexLuminance(hex) {
    if (!hex || typeof hex !== 'string') return 0.5;
    let c = hex.trim().replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    if (c.length !== 6) return 0.5;
    const r = parseInt(c.substring(0, 2), 16) / 255;
    const g = parseInt(c.substring(2, 4), 16) / 255;
    const b = parseInt(c.substring(4, 6), 16) / 255;
    if (isNaN(r) || isNaN(g) || isNaN(b)) return 0.5;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function applySwatchContrastClass(el, hex) {
    if (!el || !hex) return;
    const lum = getHexLuminance(hex);
    el.classList.toggle('df-swatch-dark', lum < 0.20);
    el.classList.toggle('df-swatch-light', lum > 0.84);
  }

  function hexToRgba(hex, alpha = 1) {
    if (!hex || typeof hex !== 'string') return `rgba(255, 230, 0, ${alpha})`;
    if (hex.startsWith('rgba') || hex.startsWith('rgb')) {
      if (hex.startsWith('rgba')) {
        return hex.replace(/[\d\.]+\)$/, `${alpha})`);
      }
      return hex.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
    }
    if (hex.startsWith('linear-gradient') || hex.startsWith('hsl')) return `rgba(244, 63, 94, ${alpha})`;
    let c = hex.replace('#', '').trim();
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const num = parseInt(c, 16);
    if (isNaN(num)) return `rgba(255, 230, 0, ${alpha})`;
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  // Multi-tier optical bloom profile for Vanishing Pen synced with active palette
  function getVanishingGlowProfile(hex) {
    const col = hex || '#FFE600';
    const lum = getHexLuminance(col);
    const isLightTheme = (state && state.theme === 'light');

    let glowCol = col;
    let outerCol = hexToRgba(col, 0.55);
    let ambientCol = hexToRgba(col, 0.25);
    let coreGlow = 'rgba(255, 255, 255, 0.70)';

    if (lum > 0.88) {
      if (isLightTheme) {
        // High-contrast celestial cyan/violet bloom on light backgrounds
        outerCol = 'rgba(56, 189, 248, 0.65)';
        ambientCol = 'rgba(99, 102, 241, 0.35)';
        coreGlow = 'rgba(14, 165, 233, 0.5)';
      } else {
        // Diamond star bloom on dark backgrounds
        outerCol = 'rgba(186, 230, 253, 0.7)';
        ambientCol = 'rgba(147, 197, 253, 0.35)';
      }
    } else if (lum < 0.15) {
      if (!isLightTheme) {
        // Neon amethyst rim for dark colors on dark background
        glowCol = '#A855F7';
        outerCol = 'rgba(168, 85, 247, 0.65)';
        ambientCol = 'rgba(192, 132, 252, 0.3)';
      } else {
        outerCol = 'rgba(15, 23, 42, 0.45)';
        ambientCol = 'rgba(15, 23, 42, 0.2)';
      }
    }

    const filter = `drop-shadow(0 0 1.5px ${coreGlow}) drop-shadow(0 0 4px ${glowCol}) drop-shadow(0 0 9px ${outerCol}) drop-shadow(0 0 18px ${ambientCol})`;

    return {
      color: glowCol,
      outer: outerCol,
      ambient: ambientCol,
      coreGlow,
      filter
    };
  }

  // Dynamic SVG Cursor with active color tip & sparkle for Vanishing Pen
  function getVanishingCursorCss(col = state.color || '#FFE600') {
    const safeCol = (col && typeof col === 'string') ? col : '#FFE600';
    const lum = getHexLuminance(safeCol);
    const tipGlow = (lum > 0.85) ? 'rgba(56, 189, 248, 0.8)' : hexToRgba(safeCol, 0.7);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
      <defs>
        <filter id="df-vcur-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="0" stdDeviation="1.2" flood-color="${safeCol}"/>
        </filter>
      </defs>
      <path d="M3 25 L8 24 L24 8 L20 4 L4 20 Z" fill="rgba(0,0,0,0.32)" filter="blur(0.8px)"/>
      <polygon points="3,25 5,20 8,23" fill="${safeCol}" stroke="#0f172a" stroke-width="0.7" stroke-linejoin="round" filter="url(#df-vcur-glow)"/>
      <polygon points="5,20 8,23 10,21 7,18" fill="#fed7aa" stroke="#0f172a" stroke-width="0.7" stroke-linejoin="round"/>
      <polygon points="7,18 10,21 19,12 16,9" fill="#1e293b" stroke="#0f172a" stroke-width="0.7" stroke-linejoin="round"/>
      <polygon points="16,9 19,12 21,10 18,7" fill="${safeCol}" stroke="#0f172a" stroke-width="0.7" stroke-linejoin="round"/>
      <polygon points="18,7 21,10 23,8 20,5" fill="#f8fafc" stroke="#0f172a" stroke-width="0.7" stroke-linejoin="round"/>
      <circle cx="2" cy="26" r="1.8" fill="#ffffff" stroke="${safeCol}" stroke-width="0.8"/>
      <path d="M12 5 L13 2 L14 5 L17 6 L14 7 L13 10 L12 7 L9 6 Z" fill="${safeCol}" opacity="0.9" filter="url(#df-vcur-glow)"/>
    </svg>`;
    const encoded = encodeURIComponent(svg.replace(/[\r\n\t]+/g, ' '));
    return `url("data:image/svg+xml;utf8,${encoded}") 2 26, crosshair`;
  }

  // Subtle floating stardust ember at pen tip during vanishing drawing
  function spawnVanishingSparkle(x, y, color, layer) {
    if (!layer) return;
    const target = getDrawingTarget(layer);
    if (!target) return;
    const sparkle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    const ox = (Math.random() * 6 - 3).toFixed(1);
    const oy = (Math.random() * 6 - 3).toFixed(1);
    sparkle.setAttribute('cx', (x + parseFloat(ox)).toFixed(1));
    sparkle.setAttribute('cy', (y + parseFloat(oy)).toFixed(1));
    sparkle.setAttribute('r', (1.4 + Math.random() * 1.4).toFixed(1));
    sparkle.setAttribute('fill', '#ffffff');
    sparkle.style.pointerEvents = 'none';
    sparkle.style.filter = `drop-shadow(0 0 2px ${color}) drop-shadow(0 0 5px ${color})`;
    sparkle.style.transformBox = 'fill-box';
    sparkle.style.transformOrigin = 'center';
    sparkle.style.transition = 'transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.35s ease-out';
    sparkle.style.opacity = '0.9';
    target.appendChild(sparkle);

    requestAnimationFrame(() => {
      const dx = (Math.random() * 12 - 6).toFixed(1);
      const dy = -(4 + Math.random() * 12).toFixed(1);
      sparkle.style.transform = `translate(${dx}px, ${dy}px) scale(0.2)`;
      sparkle.style.opacity = '0';
    });

    setTimeout(() => {
      try { sparkle.remove(); } catch (_) {}
    }, 380);
  }

  // Floating stardust embers that gently rise and dissolve when vanishing stroke evaporates
  function spawnVanishingDissolveEmbers(element, strokeCol) {
    if (!element) return;
    const target = element.parentNode || element.ownerSVGElement || (typeof currentSvgLayer !== 'undefined' ? getDrawingTarget(currentSvgLayer) : null);
    if (!target) return;

    let points = [];
    try {
      if (typeof element.getTotalLength === 'function' && typeof element.getPointAtLength === 'function') {
        const totalLen = element.getTotalLength();
        if (totalLen > 6) {
          const count = Math.min(10, Math.max(4, Math.floor(totalLen / 55)));
          for (let i = 0; i < count; i++) {
            const ratio = (i + 0.5) / count;
            const l = Math.min(totalLen, Math.max(0, ratio * totalLen + (Math.random() * 16 - 8)));
            const pt = element.getPointAtLength(l);
            points.push({ x: pt.x, y: pt.y });
          }
        }
      }
    } catch (_) {}

    if (points.length === 0 && element._dfPoints && element._dfPoints.length > 0) {
      const step = Math.max(1, Math.floor(element._dfPoints.length / 8));
      for (let i = 0; i < element._dfPoints.length; i += step) {
        points.push(element._dfPoints[i]);
      }
    }

    if (points.length === 0 && element._dfStart) {
      points.push(element._dfStart);
    }

    const totalEmbers = points.length;
    points.forEach((pt, idx) => {
      const delay = Math.round((idx / Math.max(1, totalEmbers - 1)) * 550 + Math.random() * 180);
      setTimeout(() => {
        if (!target.isConnected) return;
        const ember = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        const ox = (Math.random() * 10 - 5).toFixed(1);
        const oy = (Math.random() * 8 - 4).toFixed(1);
        const radius = (1.4 + Math.random() * 1.8).toFixed(1);
        ember.setAttribute('cx', (pt.x + parseFloat(ox)).toFixed(1));
        ember.setAttribute('cy', (pt.y + parseFloat(oy)).toFixed(1));
        ember.setAttribute('r', radius);
        ember.setAttribute('fill', '#ffffff');
        ember.style.pointerEvents = 'none';
        ember.style.filter = `drop-shadow(0 0 3px ${strokeCol})`;
        ember.style.transformBox = 'fill-box';
        ember.style.transformOrigin = 'center';
        ember.style.transition = 'transform 0.85s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.85s ease-out';
        ember.style.opacity = '1';
        target.appendChild(ember);

        requestAnimationFrame(() => {
          const driftY = -(20 + Math.random() * 35).toFixed(1);
          const driftX = (Math.random() * 26 - 13).toFixed(1);
          ember.style.transform = `translate(${driftX}px, ${driftY}px) scale(0.15)`;
          ember.style.opacity = '0';
        });

        setTimeout(() => {
          try { ember.remove(); } catch (_) {}
        }, 900);
      }, delay);
    });
  }

  const ACTION_COLORS = [
    '#FFE600', '#FF3B30', '#34C759', '#00D2FF', '#FF9500',
    '#AF52DE', '#FF2D55', '#FFFFFF', '#007AFF', '#1C1C1E'
  ];

  // Border Color Popover (only modifies border/stroke, NEVER touches fill)
  ACTION_COLORS.forEach(hex => {
    const c = document.createElement('div');
    c.className = 'df-action-color-circle';
    c.style.backgroundColor = hex;
    c.setAttribute('data-col', hex);
    applySwatchContrastClass(c, hex);
    c.title = `Border ${hex}`;
    c.addEventListener('click', (e) => {
      e.stopPropagation();
      applyBorderColorToSelectedShape(hex);
      closeAllPopovers();
    });
    actionColorPopover.appendChild(c);
  });

  // Fill Color Popover (only modifies fill, NEVER touches border/stroke)
  const noneFillCircle = document.createElement('div');
  noneFillCircle.className = 'df-action-color-circle none-fill';
  noneFillCircle.setAttribute('data-col', 'none');
  noneFillCircle.title = 'No Fill (Transparent)';
  noneFillCircle.addEventListener('click', (e) => {
    e.stopPropagation();
    applyFillColorToSelectedShape('none');
    closeAllPopovers();
  });
  actionFillPopover.appendChild(noneFillCircle);

  ACTION_COLORS.forEach(hex => {
    const c = document.createElement('div');
    c.className = 'df-action-color-circle';
    c.style.backgroundColor = hex;
    c.setAttribute('data-col', hex);
    applySwatchContrastClass(c, hex);
    c.title = `Fill ${hex}`;
    c.addEventListener('click', (e) => {
      e.stopPropagation();
      applyFillColorToSelectedShape(hex);
      closeAllPopovers();
    });
    actionFillPopover.appendChild(c);
  });

  function getElementContainer(el) {
    if (!el) return null;
    const svg = el.closest('svg');
    if (svg && svg.classList.contains('drawflow-inner-svg')) {
      return svg.parentElement;
    }
    return null;
  }

  function localToClientCoords(pt, el) {
    if (!pt) return { clientX: 0, clientY: 0 };
    const container = getElementContainer(el);
    if (container && container !== document.body && container !== document.documentElement && container.isConnected) {
      const rect = container.getBoundingClientRect();
      return {
        clientX: pt.x + rect.left + (container.clientLeft || 0) - (container.scrollLeft || 0),
        clientY: pt.y + rect.top + (container.clientTop || 0) - (container.scrollTop || 0)
      };
    }
    const mainLayer = document.getElementById('drawflow-svg-layer');
    if (mainLayer && mainLayer.isConnected) {
      const lRect = mainLayer.getBoundingClientRect();
      return {
        clientX: pt.x + lRect.left,
        clientY: pt.y + lRect.top
      };
    }
    const scrollX = window.scrollX || window.pageXOffset || 0;
    const scrollY = window.scrollY || window.pageYOffset || 0;
    return {
      clientX: pt.x - scrollX,
      clientY: pt.y - scrollY
    };
  }

  function computeTrianglePoints(x, y, w, h) {
    const top = `${x + w / 2},${y}`;
    const botLeft = `${x},${y + h}`;
    const botRight = `${x + w},${y + h}`;
    return `${top} ${botLeft} ${botRight}`;
  }

  function computeDiamondPoints(x, y, w, h) {
    const top = `${x + w / 2},${y}`;
    const right = `${x + w},${y + h / 2}`;
    const bot = `${x + w / 2},${y + h}`;
    const left = `${x},${y + h / 2}`;
    return `${top} ${right} ${bot} ${left}`;
  }

  function computeRegularPolygonPoints(x, y, w, h, sides = 6) {
    const n = Math.max(3, Math.min(16, parseInt(sides, 10) || 6));
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const pts = [];
    const startAngle = -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const angle = startAngle + (i * 2 * Math.PI) / n;
      const px = (cx + rx * Math.cos(angle)).toFixed(2);
      const py = (cy + ry * Math.sin(angle)).toFixed(2);
      pts.push(`${px},${py}`);
    }
    return pts.join(' ');
  }

  function computeRegularPolygonPointsArray(x, y, w, h, sides = 6) {
    const n = Math.max(3, Math.min(16, parseInt(sides, 10) || 6));
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const pts = [];
    const startAngle = -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const angle = startAngle + (i * 2 * Math.PI) / n;
      const px = parseFloat((cx + rx * Math.cos(angle)).toFixed(2));
      const py = parseFloat((cy + ry * Math.sin(angle)).toFixed(2));
      pts.push({ x: px, y: py });
    }
    return pts;
  }

  function getPolygonSideLabel(sides) {
    const n = parseInt(sides, 10) || 6;
    const names = {
      3: 'Triangle',
      4: 'Square / Diamond',
      5: 'Pentagon',
      6: 'Hexagon',
      7: 'Heptagon',
      8: 'Octagon',
      9: 'Nonagon',
      10: 'Decagon',
      11: 'Hendecagon',
      12: 'Dodecagon'
    };
    return names[n] || `${n}-gon`;
  }

  function computeStarPoints(x, y, w, h) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const factor = i % 2 === 0 ? 1 : 0.42;
      pts.push(`${cx + rx * factor * Math.cos(angle)},${cy + ry * factor * Math.sin(angle)}`);
    }
    return pts.join(' ');
  }

  // Mini Star Point Generator: generates a cute 5-pointed star centered at (cx, cy)
  function computeMiniStarPoints(cx, cy, outerR, innerR, rotAngle = 0) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5 + rotAngle;
      const r = (i % 2 === 0) ? outerR : innerR;
      pts.push(`${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`);
    }
    return pts.join(' ');
  }

  const STAMP_DEFINITIONS = [
    { id: 'check', name: 'Checkmark', icon: ICONS.stampCheck, color: '#34C759' },
    { id: 'cross', name: 'Cross Mark', icon: ICONS.stampCross, color: '#FF3B30' },
    { id: 'star', name: 'Star', icon: ICONS.stampStar, color: '#FF9500' },
    { id: 'fire', name: 'Fire Flame', icon: ICONS.stampFire, color: '#FF9500' },
    { id: 'heart', name: 'Heart', icon: ICONS.stampHeart, color: '#FF2D55' },
    { id: 'target', name: 'Target', icon: ICONS.stampTarget, color: '#FF2D55' },
    { id: 'thumbsUp', name: 'Thumbs Up', icon: ICONS.stampThumbsUp, color: '#FFD60A' },
    { id: 'thumbsDown', name: 'Thumbs Down', icon: ICONS.stampThumbsDown, color: '#FFD60A' },
    { id: 'flag', name: 'Flag', icon: ICONS.stampFlag, color: '#30B0C7' },
    { id: 'question', name: 'Question', icon: ICONS.stampQuestion, color: '#007AFF' },
    { id: 'warning', name: 'Warning', icon: ICONS.stampWarning, color: '#FF9F0A' },
    { id: 'clown', name: 'Clown', icon: ICONS.stampClown, color: '#FF2D55' },
    { id: 'lightbulb', name: 'Clown', icon: ICONS.stampClown, color: '#FF2D55' }
  ];

  // Stamp a Review Sticker / Stamp inside a group (or SVG layer)
  // Note: Stamps ALWAYS use their own fixed signature colors (never affected by toolbar state.color)
  function stampItemInsideGroup(group, cx, cy, stampType = 'heart', size = 34, _ignoredColor = null, trailIndex = 0) {
    if (stampType === 'lightbulb') stampType = 'clown';

    const STAMP_SIGNATURE_COLORS = {
      check: '#34C759',
      cross: '#FF3B30',
      star: '#FF9500',
      fire: '#FF9500',
      heart: '#FF2D55',
      target: '#FF2D55',
      thumbsUp: '#FFD60A',
      thumbsDown: '#FFD60A',
      flag: '#30B0C7',
      question: '#007AFF',
      warning: '#FF9F0A',
      clown: '#FF2D55'
    };
    const sigColor = STAMP_SIGNATURE_COLORS[stampType] || '#34C759';

    const itemG = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    itemG.classList.add('df-stamp-item');
    itemG.classList.add('df-star-marker');
    itemG.setAttribute('data-star-cx', cx);
    itemG.setAttribute('data-star-cy', cy);
    itemG.setAttribute('data-star-r', size / 2);
    itemG.setAttribute('data-stamp-type', stampType);
    itemG.setAttribute('fill', sigColor);

    const r = size / 2;

    const EMOJI_STAMP_MAP = {
      fire: '🔥',
      target: '🎯',
      thumbsUp: '👍',
      thumbsDown: '👎',
      flag: '⛳️',
      question: '❓',
      warning: '⚠️',
      clown: '🤡'
    };

    if (stampType === 'star') {
      const star = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      const innerR = r * 0.382;
      const rot = (trailIndex % 2 === 0) ? 0 : ((trailIndex % 4 === 1) ? 0.16 : -0.16);
      const pts = computeMiniStarPoints(cx, cy, r, innerR, rot);
      const starCol = '#FF9500';
      star.setAttribute('points', pts);
      star.setAttribute('fill', starCol);
      star.setAttribute('stroke', starCol);
      star.setAttribute('stroke-width', '1.6');
      star.setAttribute('stroke-linejoin', 'round');
      itemG.appendChild(star);
    } else if (stampType === 'check') {
      const badge = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      badge.setAttribute('cx', cx);
      badge.setAttribute('cy', cy);
      badge.setAttribute('r', r);
      badge.setAttribute('fill', '#34C759');
      itemG.appendChild(badge);

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const x1 = cx - r * 0.45, y1 = cy;
      const x2 = cx - r * 0.1, y2 = cy + r * 0.38;
      const x3 = cx + r * 0.45, y3 = cy - r * 0.35;
      path.setAttribute('d', `M ${x1} ${y1} L ${x2} ${y2} L ${x3} ${y3}`);
      path.setAttribute('stroke', '#ffffff');
      path.setAttribute('stroke-width', Math.max(2, size * 0.14));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('fill', 'none');
      itemG.appendChild(path);
    } else if (stampType === 'cross') {
      const badge = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      badge.setAttribute('cx', cx);
      badge.setAttribute('cy', cy);
      badge.setAttribute('r', r);
      badge.setAttribute('fill', '#FF3B30');
      itemG.appendChild(badge);

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const offset = r * 0.38;
      path.setAttribute('d', `M ${cx - offset} ${cy - offset} L ${cx + offset} ${cy + offset} M ${cx + offset} ${cy - offset} L ${cx - offset} ${cy + offset}`);
      path.setAttribute('stroke', '#ffffff');
      path.setAttribute('stroke-width', Math.max(2, size * 0.14));
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('fill', 'none');
      itemG.appendChild(path);
    } else if (stampType === 'heart') {
      const heart = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const scale = size / 24;
      const ox = cx - 12 * scale;
      const oy = cy - 12 * scale;
      heart.setAttribute('transform', `translate(${ox}, ${oy}) scale(${scale})`);
      heart.setAttribute('d', 'M 12 21.35 L 10.55 20.03 C 5.4 15.36 2 12.28 2 8.5 C 2 5.42 4.42 3 7.5 3 C 9.24 3 10.91 3.81 12 5.09 C 13.09 3.81 14.76 3 16.5 3 C 19.58 3 22 5.42 22 8.5 C 22 12.28 18.6 15.36 13.45 20.04 Z');
      heart.setAttribute('fill', '#FF2D55');
      itemG.appendChild(heart);
    } else if (EMOJI_STAMP_MAP[stampType]) {
      const textEl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      textEl.setAttribute('x', cx);
      textEl.setAttribute('y', cy + size * 0.04);
      textEl.setAttribute('text-anchor', 'middle');
      textEl.setAttribute('dominant-baseline', 'central');
      textEl.setAttribute('font-size', `${size * 0.9}px`);
      textEl.setAttribute('font-family', '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif');
      textEl.style.userSelect = 'none';
      textEl.style.pointerEvents = 'none';
      textEl.textContent = EMOJI_STAMP_MAP[stampType];
      itemG.appendChild(textEl);
    }

    group.appendChild(itemG);

    if (!group._dfPoints) group._dfPoints = [];
    group._dfPoints.push({ x: cx, y: cy });

    if (trailIndex === 0) {
      const layer = group.ownerSVGElement || group.closest('svg') || document.getElementById('drawflow-svg-layer');
      if (layer) spawnStardustBurst(cx, cy, sigColor, layer);
    }

    return itemG;
  }

  // Stamp a classic Apple-grade mini star inside a group (or SVG layer)
  function stampStarInsideGroup(group, cx, cy, color, width, trailIndex = 0) {
    const star = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    const outerR = Math.max(10, Math.min(24, 10 + width * 1.15));
    const innerR = outerR * 0.382; // Classical golden ratio
    // Subtle organic rotation variation along trail
    const rot = (trailIndex % 2 === 0) ? 0 : ((trailIndex % 4 === 1) ? 0.16 : -0.16);
    const pts = computeMiniStarPoints(cx, cy, outerR, innerR, rot);

    const starCol = color || '#F59E0B';
    star.setAttribute('points', pts);
    star.setAttribute('fill', starCol);
    star.setAttribute('stroke', starCol);
    star.setAttribute('stroke-width', '1.8');
    star.setAttribute('stroke-linejoin', 'round');
    star.setAttribute('stroke-linecap', 'round');
    star.setAttribute('data-star-cx', cx);
    star.setAttribute('data-star-cy', cy);
    star.setAttribute('data-star-r', outerR);
    star.classList.add('df-star-marker');

    group.appendChild(star);

    // Keep point tracking in parent group for smart eraser detection
    if (!group._dfPoints) group._dfPoints = [];
    group._dfPoints.push({ x: cx, y: cy });

    // Spawn sparkling stardust burst on stamp
    if (trailIndex === 0 || trailIndex % 2 === 0) {
      const layer = group.ownerSVGElement || group.closest('svg') || document.getElementById('drawflow-svg-layer');
      if (layer) spawnStardustBurst(cx, cy, starCol, layer);
    }

    return star;
  }

  // Hit-test specifically for existing reaction/star markers near client point (finds the NEAREST sticker!)
  function findStarUnderClientPoint(clientX, clientY, maxDist = 48) {
    const layers = getActiveSvgLayers();
    let bestHit = null;
    let minDistance = Infinity;

    for (let l = layers.length - 1; l >= 0; l--) {
      const layer = layers[l];
      const target = getDrawingTarget(layer);
      const stars = target.querySelectorAll('.df-star-marker');
      if (stars.length === 0) continue;

      const container = (layer.id === 'drawflow-svg-layer') ? null : layer.parentElement;
      const localCoords = getTargetCoords({ clientX, clientY }, container);

      // Check all reaction/star elements in this layer and find the CLOSEST one
      for (let i = stars.length - 1; i >= 0; i--) {
        const star = stars[i];
        if (star.dataset.dfRemoving === '1') continue;
        const scx = parseFloat(star.getAttribute('data-star-cx'));
        const scy = parseFloat(star.getAttribute('data-star-cy'));
        if (isNaN(scx) || isNaN(scy)) continue;
        const sr = parseFloat(star.getAttribute('data-star-r')) || 16;
        const d = Math.hypot(scx - localCoords.x, scy - localCoords.y);
        const hitPad = Math.max(sr + 18, maxDist);
        if (d <= hitPad && d < minDistance) {
          minDistance = d;
          bestHit = { star, group: star.parentElement, target, layer, cx: scx, cy: scy, clientX, clientY, dist: d };
        }
      }
    }
    return bestHit;
  }

  // Distance from point (px, py) to line segment (x1, y1)-(x2, y2)
  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    const projX = x1 + t * dx;
    const projY = y1 + t * dy;
    return Math.hypot(px - projX, py - projY);
  }

  // Find all reactions/stars crossed by a swipe/slash stroke segment between two client points
  function findStarsAlongSegment(clientX1, clientY1, clientX2, clientY2, threshold = 22) {
    const hits = [];
    const layers = getActiveSvgLayers();
    layers.forEach(layer => {
      const target = getDrawingTarget(layer);
      const stars = target.querySelectorAll('.df-star-marker');
      if (stars.length === 0) return;
      const container = (layer.id === 'drawflow-svg-layer') ? null : layer.parentElement;
      const p1 = getTargetCoords({ clientX: clientX1, clientY: clientY1 }, container);
      const p2 = getTargetCoords({ clientX: clientX2, clientY: clientY2 }, container);
      stars.forEach(star => {
        if (star.dataset.dfRemoving === '1') return;
        const scx = parseFloat(star.getAttribute('data-star-cx'));
        const scy = parseFloat(star.getAttribute('data-star-cy'));
        const sr = parseFloat(star.getAttribute('data-star-r')) || 14;
        const radius = Math.max(sr + 6, threshold);
        if (distToSegment(scx, scy, p1.x, p1.y, p2.x, p2.y) <= radius) {
          hits.push({ star, group: star.parentElement, target, layer });
        }
      });
    });
    return hits;
  }

  // Spawn sparkling stardust burst particles radially around (cx, cy)
  function spawnStardustBurst(cx, cy, color, layer) {
    if (!layer) return;
    const target = getDrawingTarget(layer);
    if (!target) return;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', 'df-stardust-burst');
    const particleCount = 6;
    const particles = [];
    for (let i = 0; i < particleCount; i++) {
      const angle = (i * 2 * Math.PI) / particleCount + (Math.random() * 0.4 - 0.2);
      const dist = 14 + Math.random() * 14;
      const px = cx + Math.cos(angle) * dist;
      const py = cy + Math.sin(angle) * dist;
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      p.setAttribute('cx', cx);
      p.setAttribute('cy', cy);
      p.setAttribute('r', '2.2');
      p.setAttribute('fill', color || '#fbbf24');
      p.style.transition = 'cx 0.22s cubic-bezier(0.16, 1, 0.3, 1), cy 0.22s cubic-bezier(0.16, 1, 0.3, 1), r 0.22s ease, opacity 0.22s ease';
      p.style.opacity = '1';
      g.appendChild(p);
      particles.push({ p, px, py });
    }
    target.appendChild(g);
    requestAnimationFrame(() => {
      particles.forEach(({ p, px, py }) => {
        p.setAttribute('cx', px);
        p.setAttribute('cy', py);
        p.setAttribute('r', '0.6');
        p.style.opacity = '0';
      });
    });
    setTimeout(() => {
      try { g.remove(); } catch (_) {}
    }, 240);
  }

  // Sweet single reaction removal with sparkling stardust pop
  function removeStarWithSparkle(starInfo) {
    const { star, group, target, layer } = starInfo;
    if (!star || !star.isConnected || star.dataset.dfRemoving === '1') return;
    star.dataset.dfRemoving = '1';

    const cx = parseFloat(star.getAttribute('data-star-cx'));
    const cy = parseFloat(star.getAttribute('data-star-cy'));
    const col = star.getAttribute('fill') || state.color;
    spawnStardustBurst(cx, cy, col, layer || group?.parentElement || target?.parentElement);

    // Pop and spin sparkle removal animation
    star.style.transformOrigin = `${cx}px ${cy}px`;
    star.style.transition = 'transform 0.15s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.15s ease';
    star.style.transform = 'scale(0) rotate(45deg)';
    star.style.opacity = '0';

    setTimeout(() => {
      try {
        delete star.dataset.dfRemoving;
        if (group && group.contains(star)) {
          star.remove();
          star.style.transform = '';
          star.style.opacity = '';
          star.style.transition = '';
          if (group.querySelectorAll('.df-star-marker').length === 0) {
            dfPushUndo({
              type: 'delete',
              element: group,
              parent: target,
              undo: () => {
                delete star.dataset.dfRemoving;
                target.appendChild(group);
                group.appendChild(star);
                star.style.transform = '';
                star.style.opacity = '';
                star.style.transition = '';
                if (!group._dfPoints) group._dfPoints = [];
                group._dfPoints.push({ x: cx, y: cy });
              },
              redo: () => {
                if (group.isConnected) group.remove();
              }
            });
            group.remove();
          } else {
            if (group._dfPoints) {
              group._dfPoints = group._dfPoints.filter(p => Math.hypot(p.x - cx, p.y - cy) > 2);
            }
            dfPushUndo({
              type: 'delete',
              element: star,
              parent: group,
              undo: () => {
                delete star.dataset.dfRemoving;
                group.appendChild(star);
                star.style.transform = '';
                star.style.opacity = '';
                star.style.transition = '';
                if (!group._dfPoints) group._dfPoints = [];
                group._dfPoints.push({ x: cx, y: cy });
              },
              redo: () => {
                if (star.isConnected) star.remove();
              }
            });
          }
        }
      } catch (_) {}
    }, 150);
  }

  // Find all reactions within the localized cluster radius around the double-click point
  function findStarsInCluster(starInfo, proximityRadius = 95) {
    const { star, group, target, layer } = starInfo;
    const cluster = [];
    let scx = starInfo.cx !== undefined ? starInfo.cx : parseFloat(star?.getAttribute('data-star-cx'));
    let scy = starInfo.cy !== undefined ? starInfo.cy : parseFloat(star?.getAttribute('data-star-cy'));

    // Fallback coordinates from client coords if local coords were missing
    if ((isNaN(scx) || isNaN(scy)) && starInfo.clientX !== undefined) {
      const container = (layer && layer.id !== 'drawflow-svg-layer') ? layer.parentElement : null;
      const lc = getTargetCoords({ clientX: starInfo.clientX, clientY: starInfo.clientY }, container);
      scx = lc.x;
      scy = lc.y;
    }

    if (isNaN(scx) || isNaN(scy)) return cluster;

    // Collect all candidate stickers within the proximity radius
    const candidates = [];
    const layers = getActiveSvgLayers();
    layers.forEach(l => {
      const t = getDrawingTarget(l);
      const allStars = t.querySelectorAll('.df-star-marker');
      allStars.forEach(s => {
        if (s.dataset.dfRemoving === '1') return;
        const cx = parseFloat(s.getAttribute('data-star-cx'));
        const cy = parseFloat(s.getAttribute('data-star-cy'));
        if (!isNaN(cx) && !isNaN(cy)) {
          const dist = Math.hypot(cx - scx, cy - scy);
          // Delete whatever falls inside this radius!
          if (dist <= proximityRadius) {
            candidates.push({ star: s, group: s.parentElement, target: t, layer: l, dist, cx, cy });
          }
        }
      });
    });

    // Sort strictly by distance from the double-click point so ripple radiates outward in a circle
    candidates.sort((a, b) => a.dist - b.dist);

    return candidates;
  }

  // Ripple burst: double-clicking a reaction explodes all reactions in the radius with cascading domino stardust
  function burstStarCluster(starInfo, proximityRadius = 95) {
    const cluster = findStarsInCluster(starInfo, proximityRadius);
    if (!cluster || cluster.length === 0) return;

    let centerCx = starInfo.cx !== undefined ? starInfo.cx : parseFloat(starInfo.star?.getAttribute('data-star-cx'));
    let centerCy = starInfo.cy !== undefined ? starInfo.cy : parseFloat(starInfo.star?.getAttribute('data-star-cy'));

    if (isNaN(centerCx) || isNaN(centerCy)) {
      centerCx = parseFloat(cluster[0]?.star?.getAttribute('data-star-cx')) || 0;
      centerCy = parseFloat(cluster[0]?.star?.getAttribute('data-star-cy')) || 0;
    }

    // Sort by distance from double-clicked reaction so ripple radiates outward in a circle
    cluster.sort((a, b) => {
      const da = Math.hypot((parseFloat(a.star.getAttribute('data-star-cx')) || 0) - centerCx, (parseFloat(a.star.getAttribute('data-star-cy')) || 0) - centerCy);
      const db = Math.hypot((parseFloat(b.star.getAttribute('data-star-cx')) || 0) - centerCx, (parseFloat(b.star.getAttribute('data-star-cy')) || 0) - centerCy);
      return da - db;
    });

    // Domino cascade explosion
    cluster.forEach((item, index) => {
      const s = item.star;
      s.dataset.dfRemoving = '1';
      const cx = parseFloat(s.getAttribute('data-star-cx')) || centerCx;
      const cy = parseFloat(s.getAttribute('data-star-cy')) || centerCy;
      const col = s.getAttribute('fill') || state.color;
      const delay = index * 28;

      setTimeout(() => {
        if (s.isConnected) {
          spawnStardustBurst(cx, cy, col, item.layer || item.target?.parentElement);
          s.style.transformOrigin = `${cx}px ${cy}px`;
          s.style.transition = 'transform 0.16s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.16s ease-out';
          s.style.transform = 'scale(0) rotate(55deg)';
          s.style.opacity = '0';
        }
      }, delay);
    });

    // Commit to DOM removal & atomic undo
    const finishDelay = cluster.length * 25 + 150;
    setTimeout(() => {
      const touchedGroups = new Set();
      cluster.forEach(item => {
        delete item.star.dataset.dfRemoving;
        if (item.star.isConnected) {
          item.star.remove();
          item.star.style.transform = '';
          item.star.style.opacity = '';
          item.star.style.transition = '';
          if (item.group) touchedGroups.add(item.group);
        }
      });

      touchedGroups.forEach(grp => {
        if (grp.querySelectorAll('.df-star-marker').length === 0 && grp.parentNode) {
          grp.remove();
        }
      });

      dfPushUndo({
        type: 'cluster-delete',
        items: cluster,
        undo: () => {
          cluster.forEach(item => {
            delete item.star.dataset.dfRemoving;
            if (item.group && !item.group.isConnected && item.target) {
              item.target.appendChild(item.group);
            }
            if (item.group) {
              item.group.appendChild(item.star);
              item.star.style.transform = '';
              item.star.style.opacity = '';
              item.star.style.transition = '';
              if (!item.group._dfPoints) item.group._dfPoints = [];
              const cx = parseFloat(item.star.getAttribute('data-star-cx'));
              const cy = parseFloat(item.star.getAttribute('data-star-cy'));
              item.group._dfPoints.push({ x: cx, y: cy });
            } else if (item.target) {
              item.target.appendChild(item.star);
              item.star.style.transform = '';
              item.star.style.opacity = '';
              item.star.style.transition = '';
            }
          });
        },
        redo: () => {
          const touched = new Set();
          cluster.forEach(item => {
            if (item.star && item.star.isConnected) item.star.remove();
            if (item.group) touched.add(item.group);
          });
          touched.forEach(grp => {
            if (grp.querySelectorAll('.df-star-marker').length === 0 && grp.parentNode) {
              grp.remove();
            }
          });
        }
      });
      state.redoStack = [];
    }, finishDelay);

    showToast(cluster.length > 1 ? `${cluster.length} stickers removed` : 'Sticker removed');
  }

  // Fast burst for individual reaction touched by Magic Slash
  function burstSingleStarWithParticles(starHit) {
    const { star, target, layer } = starHit;
    if (!star || !star.isConnected || star.dataset.dfRemoving === '1') return;
    star.dataset.dfRemoving = '1';
    const cx = parseFloat(star.getAttribute('data-star-cx'));
    const cy = parseFloat(star.getAttribute('data-star-cy'));
    const col = star.getAttribute('fill') || state.color;
    spawnStardustBurst(cx, cy, col, layer || target?.parentElement);
    star.style.transformOrigin = `${cx}px ${cy}px`;
    star.style.transition = 'transform 0.14s ease-out, opacity 0.14s ease-out';
    star.style.transform = 'scale(0) rotate(50deg)';
    star.style.opacity = '0';
    setTimeout(() => {
      try {
        delete star.dataset.dfRemoving;
        if (star.isConnected) star.remove();
      } catch (_) {}
    }, 150);
  }

  // 1-Click Mass Clear All Stickers across all drawing layers (leaves pen/shapes/text intact!)
  function clearAllReactions() {
    const allItems = [];
    const layers = document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg');
    layers.forEach(layer => {
      const target = getDrawingTarget(layer);
      if (!target) return;
      const stars = target.querySelectorAll('.df-star-marker');
      stars.forEach(star => {
        if (star.dataset.dfRemoving === '1') return;
        allItems.push({ star, group: star.parentElement, target, layer });
      });
    });

    if (allItems.length === 0) {
      showToast('No stickers on page');
      return;
    }

    const stepMs = Math.min(20, Math.max(4, Math.floor(240 / allItems.length)));
    allItems.forEach((item, index) => {
      const s = item.star;
      s.dataset.dfRemoving = '1';
      const cx = parseFloat(s.getAttribute('data-star-cx'));
      const cy = parseFloat(s.getAttribute('data-star-cy'));
      const col = s.getAttribute('fill') || '#34C759';
      setTimeout(() => {
        if (s.isConnected) {
          spawnStardustBurst(cx, cy, col, item.layer || item.target?.parentElement);
          s.style.transformOrigin = `${cx}px ${cy}px`;
          s.style.transition = 'transform 0.14s ease-out, opacity 0.14s ease-out';
          s.style.transform = 'scale(0) rotate(50deg)';
          s.style.opacity = '0';
        }
      }, index * stepMs);
    });

    const finishDelay = allItems.length * stepMs + 150;
    setTimeout(() => {
      const touchedGroups = new Set();
      allItems.forEach(item => {
        delete item.star.dataset.dfRemoving;
        if (item.star.isConnected) {
          item.star.remove();
          item.star.style.transform = '';
          item.star.style.opacity = '';
          item.star.style.transition = '';
          if (item.group) touchedGroups.add(item.group);
        }
      });

      touchedGroups.forEach(grp => {
        if (grp.querySelectorAll('.df-star-marker').length === 0 && grp.parentNode) {
          grp.remove();
        }
      });

      dfPushUndo({
        type: 'cluster-delete',
        items: allItems,
        undo: () => {
          allItems.forEach(item => {
            delete item.star.dataset.dfRemoving;
            if (item.group && !item.group.isConnected && item.target) {
              item.target.appendChild(item.group);
            }
            if (item.group) {
              item.group.appendChild(item.star);
              item.star.style.transform = '';
              item.star.style.opacity = '';
              item.star.style.transition = '';
              if (!item.group._dfPoints) item.group._dfPoints = [];
              const cx = parseFloat(item.star.getAttribute('data-star-cx'));
              const cy = parseFloat(item.star.getAttribute('data-star-cy'));
              item.group._dfPoints.push({ x: cx, y: cy });
            } else if (item.target) {
              item.target.appendChild(item.star);
              item.star.style.transform = '';
              item.star.style.opacity = '';
              item.star.style.transition = '';
            }
          });
        },
        redo: () => {
          const touched = new Set();
          allItems.forEach(item => {
            if (item.star && item.star.isConnected) item.star.remove();
            if (item.group) touched.add(item.group);
          });
          touched.forEach(grp => {
            if (grp.querySelectorAll('.df-star-marker').length === 0 && grp.parentNode) {
              grp.remove();
            }
          });
        }
      });
      state.redoStack = [];
    }, finishDelay);

    showToast('Stickers cleared');
  }

  // Clear all stars across all SVG layers via Shift+J shortcut
  function clearAllStars() {
    const layers = document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg');
    const removedItems = [];
    let count = 0;

    layers.forEach(layer => {
      const target = getDrawingTarget(layer);
      const starGroups = Array.from(target.querySelectorAll('.df-star-trail-group'));
      const standaloneStars = Array.from(target.querySelectorAll('.df-star-marker')).filter(s => !s.closest('.df-star-trail-group'));

      starGroups.forEach(group => {
        const stars = group.querySelectorAll('.df-star-marker');
        if (stars.length > 0) {
          count += stars.length;
          removedItems.push({ element: group, parent: target, layer });
          stars.forEach(star => {
            const cx = parseFloat(star.getAttribute('data-star-cx'));
            const cy = parseFloat(star.getAttribute('data-star-cy'));
            spawnStardustBurst(cx, cy, star.getAttribute('fill') || state.color, layer);
            star.style.transformOrigin = `${cx}px ${cy}px`;
            star.style.transition = 'transform 0.18s ease-out, opacity 0.18s ease-out';
            star.style.transform = 'scale(0) rotate(45deg)';
            star.style.opacity = '0';
          });
        }
      });

      standaloneStars.forEach(star => {
        count++;
        removedItems.push({ element: star, parent: target, layer });
        const cx = parseFloat(star.getAttribute('data-star-cx'));
        const cy = parseFloat(star.getAttribute('data-star-cy'));
        spawnStardustBurst(cx, cy, star.getAttribute('fill') || state.color, layer);
        star.style.transformOrigin = `${cx}px ${cy}px`;
        star.style.transition = 'transform 0.18s ease-out, opacity 0.18s ease-out';
        star.style.transform = 'scale(0) rotate(45deg)';
        star.style.opacity = '0';
      });
    });

    if (count === 0) {
      showToast('No stickers on page');
      return;
    }

    dfPushUndo({
      type: 'clear-stars',
      items: removedItems,
      count: count,
      undo: () => {
        removedItems.forEach(item => {
          item.element.querySelectorAll?.('.df-star-marker').forEach(s => {
            s.style.transform = '';
            s.style.opacity = '';
            s.style.transition = '';
          });
          if (item.element.classList?.contains('df-star-marker')) {
            item.element.style.transform = '';
            item.element.style.opacity = '';
            item.element.style.transition = '';
          }
          item.parent.appendChild(item.element);
        });
      },
      redo: () => {
        removedItems.forEach(item => {
          if (item.element.parentNode) item.element.remove();
        });
      }
    });
    state.redoStack = [];

    setTimeout(() => {
      removedItems.forEach(item => {
        try {
          if (item.element.parentNode) item.element.remove();
        } catch (_) {}
      });
    }, 190);

    showToast('Stickers cleared');
  }

  function getShapeGeometry(el) {
    if (!el) return null;
    const tag = el.tagName.toLowerCase();
    if (tag === 'rect') {
      return {
        type: 'rect',
        x: parseFloat(el.getAttribute('x')) || 0,
        y: parseFloat(el.getAttribute('y')) || 0,
        w: parseFloat(el.getAttribute('width')) || 0,
        h: parseFloat(el.getAttribute('height')) || 0,
        rx: el.getAttribute('rx') || 0
      };
    }
    if (tag === 'ellipse') {
      return {
        type: 'ellipse',
        cx: parseFloat(el.getAttribute('cx')) || 0,
        cy: parseFloat(el.getAttribute('cy')) || 0,
        rx: parseFloat(el.getAttribute('rx')) || 0,
        ry: parseFloat(el.getAttribute('ry')) || 0
      };
    }
    if (tag === 'line') {
      return {
        type: 'line',
        x1: parseFloat(el.getAttribute('x1')) || 0,
        y1: parseFloat(el.getAttribute('y1')) || 0,
        x2: parseFloat(el.getAttribute('x2')) || 0,
        y2: parseFloat(el.getAttribute('y2')) || 0
      };
    }
    if (tag === 'g') {
      const l = el.querySelector('line');
      if (l) {
        const isDouble = el.getAttribute('data-shape') === 'double-arrow' || el.querySelectorAll('polygon').length >= 2;
        return {
          type: isDouble ? 'double-arrow' : 'arrow',
          x1: parseFloat(l.getAttribute('x1')) || 0,
          y1: parseFloat(l.getAttribute('y1')) || 0,
          x2: parseFloat(l.getAttribute('x2')) || 0,
          y2: parseFloat(l.getAttribute('y2')) || 0
        };
      }
      if (el.classList && el.classList.contains('df-annotation-text')) {
        const boxX = parseFloat(el.getAttribute('data-box-x')) || 0;
        const boxY = parseFloat(el.getAttribute('data-box-y')) || 0;
        const boxW = parseFloat(el.getAttribute('data-box-w')) || 0;
        const boxH = parseFloat(el.getAttribute('data-box-h')) || 0;
        const fontSize = parseInt(el.getAttribute('data-font-size'), 10) || 18;
        const padX = Math.round(Math.max(16, fontSize * 0.35));
        const padY = Math.round(Math.max(10, fontSize * 0.22));
        const origX = parseFloat(el.getAttribute('data-orig-x')) || (boxX + padX);
        const origY = parseFloat(el.getAttribute('data-orig-y')) || (boxY + padY);
        const bgMode = el.getAttribute('data-bg-mode') || 'glass';
        const weight = el.getAttribute('data-weight') || '600';
        const color = el.getAttribute('data-color') || el.querySelector('text')?.getAttribute('fill') || state.color;
        const rawText = el.getAttribute('data-raw-text') || el.textContent || '';
        const fontKey = el.getAttribute('data-font-key') || 'sans';
        const fontFamily = el.getAttribute('data-font-family') || getFontFamilyByKey(fontKey);
        const rotation = parseFloat(el.getAttribute('data-rotation')) || 0;
        const rx = Math.max(8, Math.min(22, Math.round(fontSize * 0.25)));
        return {
          type: 'text-annotation',
          boxX, boxY, boxW, boxH,
          origX, origY,
          fontSize, bgMode, weight, color, rawText,
          fontKey, fontFamily,
          rotation, padX, padY, rx
        };
      }
      const r = el.querySelector('rect');
      const t = el.querySelector('text');
      if (r && t) {
        return {
          type: 'text',
          rx: parseFloat(r.getAttribute('x')) || 0,
          ry: parseFloat(r.getAttribute('y')) || 0,
          rw: parseFloat(r.getAttribute('width')) || 0,
          rh: parseFloat(r.getAttribute('height')) || 0,
          tx: parseFloat(t.getAttribute('x')) || 0,
          ty: parseFloat(t.getAttribute('y')) || 0
        };
      }
    }
    if (tag === 'polygon' && el.getAttribute('data-shape')) {
      const shapeKind = el.getAttribute('data-shape');
      let x = parseFloat(el.getAttribute('data-geom-x'));
      let y = parseFloat(el.getAttribute('data-geom-y'));
      let w = parseFloat(el.getAttribute('data-geom-w'));
      let h = parseFloat(el.getAttribute('data-geom-h'));
      const ptsJson = el.getAttribute('data-points-json');
      let customPoints = null;
      if (ptsJson) {
        try { customPoints = JSON.parse(ptsJson); } catch (_) {}
      }
      const sides = parseInt(el.getAttribute('data-sides'), 10) || (customPoints ? customPoints.length : (shapeKind === 'polygon' ? (state.polygonSides || 6) : undefined));
      if (isNaN(x) || isNaN(w) || w === 0 || h === 0) {
        const bbox = el.getBoundingClientRect();
        x = bbox.left; y = bbox.top; w = bbox.width; h = bbox.height;
      }
      return { type: 'polygon', shapeKind, x, y, w, h, sides, customPoints };
    }
    if (tag === 'path') {
      if (el.getAttribute('data-shape') === 'curve') {
        return {
          type: 'curve',
          x0: parseFloat(el.getAttribute('data-x0')) || 0,
          y0: parseFloat(el.getAttribute('data-y0')) || 0,
          cx: parseFloat(el.getAttribute('data-cx')) || 0,
          cy: parseFloat(el.getAttribute('data-cy')) || 0,
          x1: parseFloat(el.getAttribute('data-x1')) || 0,
          y1: parseFloat(el.getAttribute('data-y1')) || 0
        };
      }
      return {
        type: 'path',
        points: el._dfPoints ? el._dfPoints.map(p => ({ ...p })) : null,
        d: el.getAttribute('d') || ''
      };
    }
    return null;
  }

  function setShapeGeometry(el, geom) {
    if (!el || !geom) return;
    if (geom.type === 'rect') {
      el.setAttribute('x', geom.x);
      el.setAttribute('y', geom.y);
      el.setAttribute('width', Math.max(10, geom.w));
      el.setAttribute('height', Math.max(10, geom.h));
      if (geom.rx) el.setAttribute('rx', geom.rx);
    } else if (geom.type === 'ellipse') {
      el.setAttribute('cx', geom.cx);
      el.setAttribute('cy', geom.cy);
      el.setAttribute('rx', Math.max(6, geom.rx));
      el.setAttribute('ry', Math.max(6, geom.ry));
    } else if (geom.type === 'line') {
      el.setAttribute('x1', geom.x1);
      el.setAttribute('y1', geom.y1);
      el.setAttribute('x2', geom.x2);
      el.setAttribute('y2', geom.y2);
    } else if (geom.type === 'arrow' || geom.type === 'double-arrow') {
      const l = el.querySelector('line');
      if (l) {
        l.setAttribute('x1', geom.x1);
        l.setAttribute('y1', geom.y1);
        l.setAttribute('x2', geom.x2);
        l.setAttribute('y2', geom.y2);
      }
      const strokeW = parseFloat(l?.getAttribute('stroke-width')) || 4;
      const headLength = Math.max(14, strokeW * 3.5);
      const angle = Math.atan2(geom.y2 - geom.y1, geom.x2 - geom.x1);

      const p1 = `${geom.x2},${geom.y2}`;
      const p2 = `${geom.x2 - headLength * Math.cos(angle - Math.PI / 6)},${geom.y2 - headLength * Math.sin(angle - Math.PI / 6)}`;
      const p3 = `${geom.x2 - headLength * Math.cos(angle + Math.PI / 6)},${geom.y2 - headLength * Math.sin(angle + Math.PI / 6)}`;

      const polys = el.querySelectorAll('polygon');
      if (polys[0]) polys[0].setAttribute('points', `${p1} ${p2} ${p3}`);

      if (geom.type === 'double-arrow' && polys[1]) {
        const revAngle = angle + Math.PI;
        const q1 = `${geom.x1},${geom.y1}`;
        const q2 = `${geom.x1 - headLength * Math.cos(revAngle - Math.PI / 6)},${geom.y1 - headLength * Math.sin(revAngle - Math.PI / 6)}`;
        const q3 = `${geom.x1 - headLength * Math.cos(revAngle + Math.PI / 6)},${geom.y1 - headLength * Math.sin(revAngle + Math.PI / 6)}`;
        polys[1].setAttribute('points', `${q1} ${q2} ${q3}`);
      }
    } else if (geom.type === 'polygon') {
      const { shapeKind, x, y, w, h, customPoints } = geom;
      const safeW = Math.max(10, w);
      const safeH = Math.max(10, h);
      el.setAttribute('data-geom-x', x);
      el.setAttribute('data-geom-y', y);
      el.setAttribute('data-geom-w', safeW);
      el.setAttribute('data-geom-h', safeH);
      if (customPoints && Array.isArray(customPoints) && customPoints.length >= 3) {
        el.setAttribute('points', customPoints.map(p => `${p.x},${p.y}`).join(' '));
        el.setAttribute('data-points-json', JSON.stringify(customPoints));
        el.setAttribute('data-sides', customPoints.length);
      } else if (shapeKind === 'polygon') {
        const sides = Math.max(3, Math.min(16, parseInt(geom.sides || el.getAttribute('data-sides'), 10) || 6));
        el.setAttribute('data-sides', sides);
        el.setAttribute('points', computeRegularPolygonPoints(x, y, safeW, safeH, sides));
      } else if (shapeKind === 'triangle') {
        el.setAttribute('points', computeTrianglePoints(x, y, safeW, safeH));
      } else if (shapeKind === 'diamond') {
        el.setAttribute('points', computeDiamondPoints(x, y, safeW, safeH));
      } else if (shapeKind === 'star') {
        el.setAttribute('points', computeStarPoints(x, y, safeW, safeH));
      }
    } else if (geom.type === 'text-annotation') {
      const fontKey = geom.fontKey || el.getAttribute('data-font-key') || 'sans';
      const fontFamily = geom.fontFamily || el.getAttribute('data-font-family') || getFontFamilyByKey(fontKey);
      geom.fontKey = fontKey;
      geom.fontFamily = fontFamily;

      const padX = geom.padX || Math.round(Math.max(16, geom.fontSize * 0.35));
      const padY = geom.padY || Math.round(Math.max(10, geom.fontSize * 0.22));
      const rx = geom.rx || Math.max(8, Math.min(22, Math.round(geom.fontSize * 0.25)));
      const rot = Math.round(geom.rotation || 0) % 360;

      el.setAttribute('data-box-x', geom.boxX);
      el.setAttribute('data-box-y', geom.boxY);
      el.setAttribute('data-box-w', geom.boxW);
      el.setAttribute('data-box-h', geom.boxH);
      el.setAttribute('data-orig-x', geom.origX);
      el.setAttribute('data-orig-y', geom.origY);
      el.setAttribute('data-font-size', geom.fontSize);
      el.setAttribute('data-bg-mode', geom.bgMode);
      el.setAttribute('data-weight', geom.weight);
      el.setAttribute('data-color', geom.color);
      el.setAttribute('data-raw-text', geom.rawText);
      el.setAttribute('data-rotation', rot);
      el.setAttribute('data-font-key', fontKey);
      el.setAttribute('data-font-family', fontFamily);

      const cx = geom.boxX + geom.boxW / 2;
      const cy = geom.boxY + geom.boxH / 2;
      if (rot) {
        el.setAttribute('transform', `rotate(${rot} ${cx} ${cy})`);
      } else {
        el.removeAttribute('transform');
      }

      const rects = el.querySelectorAll('rect');
      const t = el.querySelector('text');
      const hasRect = rects.length > 0;
      const needsRect = geom.bgMode === 'glass';

      if (hasRect === needsRect && t) {
        let effectiveW = Math.max(20, geom.boxW);
        let effectiveH = Math.max(16, geom.boxH);

        // Safety verification: if rendered text BBox is wider than current card interior, auto-expand card
        try {
          if (t.isConnected && typeof t.getBBox === 'function') {
            const bbox = t.getBBox();
            if (bbox && bbox.width > 0) {
              const minInteriorW = Math.ceil(bbox.width + padX * 2);
              if (minInteriorW > effectiveW) {
                effectiveW = minInteriorW;
                geom.boxW = effectiveW;
                el.setAttribute('data-box-w', effectiveW);
              }
            }
          }
        } catch (_) {}

        rects.forEach((r, idx) => {
          r.setAttribute('x', geom.boxX);
          r.setAttribute('y', (rects.length === 2 && idx === 0) ? geom.boxY + 2 : geom.boxY);
          r.setAttribute('width', effectiveW);
          r.setAttribute('height', effectiveH);
          r.setAttribute('rx', rx);
        });
        t.setAttribute('x', geom.origX);
        t.setAttribute('y', geom.origY + geom.fontSize * 0.85);
        t.setAttribute('font-size', geom.fontSize);
        t.setAttribute('font-family', fontFamily);
        t.setAttribute('font-weight', geom.weight);
        t.setAttribute('fill', geom.color);

        const tspans = t.querySelectorAll('tspan');
        const lineHeight = geom.fontSize * 1.36;
        tspans.forEach((ts, idx) => {
          ts.setAttribute('x', geom.origX);
          if (idx > 0) {
            ts.setAttribute('dy', `${lineHeight}px`);
          }
        });
      } else {
        el.innerHTML = renderTextAnnotationInner(geom);
      }
    } else if (geom.type === 'text') {
      const r = el.querySelector('rect');
      const t = el.querySelector('text');
      if (r) {
        r.setAttribute('x', geom.rx);
        r.setAttribute('y', geom.ry);
      }
      if (t) {
        t.setAttribute('x', geom.tx);
        t.setAttribute('y', geom.ty);
      }
    } else if (geom.type === 'curve') {
      el.setAttribute('data-x0', geom.x0);
      el.setAttribute('data-y0', geom.y0);
      el.setAttribute('data-cx', geom.cx);
      el.setAttribute('data-cy', geom.cy);
      el.setAttribute('data-x1', geom.x1);
      el.setAttribute('data-y1', geom.y1);
      el.setAttribute('d', `M ${geom.x0} ${geom.y0} Q ${geom.cx} ${geom.cy} ${geom.x1} ${geom.y1}`);
    } else if (geom.type === 'path') {
      if (geom.points) {
        el._dfPoints = geom.points;
        el.setAttribute('d', buildSmoothD(geom.points));
      }
    }
  }

  function moveShapeGeometry(geom, dx, dy) {
    if (!geom) return null;
    if (geom.type === 'rect') {
      return { ...geom, x: geom.x + dx, y: geom.y + dy };
    }
    if (geom.type === 'ellipse') {
      return { ...geom, cx: geom.cx + dx, cy: geom.cy + dy };
    }
    if (geom.type === 'line' || geom.type === 'arrow' || geom.type === 'double-arrow') {
      return { ...geom, x1: geom.x1 + dx, y1: geom.y1 + dy, x2: geom.x2 + dx, y2: geom.y2 + dy };
    }
    if (geom.type === 'curve') {
      return {
        ...geom,
        x0: geom.x0 + dx,
        y0: geom.y0 + dy,
        cx: geom.cx + dx,
        cy: geom.cy + dy,
        x1: geom.x1 + dx,
        y1: geom.y1 + dy
      };
    }
    if (geom.type === 'polygon') {
      const moved = { ...geom, x: geom.x + dx, y: geom.y + dy };
      if (geom.customPoints && Array.isArray(geom.customPoints)) {
        moved.customPoints = geom.customPoints.map(p => ({ x: p.x + dx, y: p.y + dy }));
      }
      return moved;
    }
    if (geom.type === 'text-annotation') {
      return {
        ...geom,
        boxX: geom.boxX + dx,
        boxY: geom.boxY + dy,
        origX: geom.origX + dx,
        origY: geom.origY + dy
      };
    }
    if (geom.type === 'text') {
      return {
        ...geom,
        rx: geom.rx + dx,
        ry: geom.ry + dy,
        tx: geom.tx + dx,
        ty: geom.ty + dy
      };
    }
    if (geom.type === 'path' && geom.points) {
      return {
        ...geom,
        points: geom.points.map(p => ({ x: p.x + dx, y: p.y + dy }))
      };
    }
    return geom;
  }

  function resizeShapeGeometry(geom, handle, dx, dy) {
    if (!geom) return null;
    if (geom.type === 'rect' || geom.type === 'polygon') {
      let x = geom.x, y = geom.y, w = geom.w, h = geom.h;
      if (handle === 'se') {
        w = Math.max(12, geom.w + dx);
        h = Math.max(12, geom.h + dy);
      } else if (handle === 'sw') {
        w = Math.max(12, geom.w - dx);
        h = Math.max(12, geom.h + dy);
        x = geom.x + (geom.w - w);
      } else if (handle === 'ne') {
        w = Math.max(12, geom.w + dx);
        h = Math.max(12, geom.h - dy);
        y = geom.y + (geom.h - h);
      } else if (handle === 'nw') {
        w = Math.max(12, geom.w - dx);
        h = Math.max(12, geom.h - dy);
        x = geom.x + (geom.w - w);
        y = geom.y + (geom.h - h);
      } else if (handle === 'e') {
        w = Math.max(12, geom.w + dx);
      } else if (handle === 'w') {
        w = Math.max(12, geom.w - dx);
        x = geom.x + (geom.w - w);
      } else if (handle === 's') {
        h = Math.max(12, geom.h + dy);
      } else if (handle === 'n') {
        h = Math.max(12, geom.h - dy);
        y = geom.y + (geom.h - h);
      }
      const resized = { ...geom, x, y, w, h };
      if (geom.customPoints && Array.isArray(geom.customPoints) && geom.w > 0 && geom.h > 0) {
        const scaleX = w / geom.w;
        const scaleY = h / geom.h;
        resized.customPoints = geom.customPoints.map(p => ({
          x: x + (p.x - geom.x) * scaleX,
          y: y + (p.y - geom.y) * scaleY
        }));
      }
      return resized;
    }
    if (geom.type === 'ellipse') {
      let bx = geom.cx - geom.rx;
      let by = geom.cy - geom.ry;
      let bw = geom.rx * 2;
      let bh = geom.ry * 2;
      if (handle === 'se') {
        bw = Math.max(14, bw + dx);
        bh = Math.max(14, bh + dy);
      } else if (handle === 'sw') {
        const newW = Math.max(14, bw - dx);
        bx += (bw - newW);
        bw = newW;
        bh = Math.max(14, bh + dy);
      } else if (handle === 'ne') {
        bw = Math.max(14, bw + dx);
        const newH = Math.max(14, bh - dy);
        by += (bh - newH);
        bh = newH;
      } else if (handle === 'nw') {
        const newW = Math.max(14, bw - dx);
        const newH = Math.max(14, bh - dy);
        bx += (bw - newW);
        by += (bh - newH);
        bw = newW;
        bh = newH;
      } else if (handle === 'e') {
        bw = Math.max(14, bw + dx);
      } else if (handle === 'w') {
        const newW = Math.max(14, bw - dx);
        bx += (bw - newW);
        bw = newW;
      } else if (handle === 's') {
        bh = Math.max(14, bh + dy);
      } else if (handle === 'n') {
        const newH = Math.max(14, bh - dy);
        by += (bh - newH);
        bh = newH;
      }
      return {
        ...geom,
        rx: Math.max(7, bw / 2),
        ry: Math.max(7, bh / 2),
        cx: bx + bw / 2,
        cy: by + bh / 2
      };
    }
    if (geom.type === 'line' || geom.type === 'arrow' || geom.type === 'double-arrow') {
      let x1 = geom.x1, y1 = geom.y1, x2 = geom.x2, y2 = geom.y2;
      if (handle === 'se') {
        x2 = geom.x2 + dx;
        y2 = geom.y2 + dy;
      } else if (handle === 'nw') {
        x1 = geom.x1 + dx;
        y1 = geom.y1 + dy;
      } else if (handle === 'ne') {
        x2 = geom.x2 + dx;
        y1 = geom.y1 + dy;
      } else if (handle === 'sw') {
        x1 = geom.x1 + dx;
        y2 = geom.y2 + dy;
      }
      return { ...geom, x1, y1, x2, y2 };
    }
    if (geom.type === 'curve') {
      const minX = Math.min(geom.x0, geom.cx, geom.x1);
      const maxX = Math.max(geom.x0, geom.cx, geom.x1);
      const minY = Math.min(geom.y0, geom.cy, geom.y1);
      const maxY = Math.max(geom.y0, geom.cy, geom.y1);
      const oldW = Math.max(1, maxX - minX);
      const oldH = Math.max(1, maxY - minY);

      let newMinX = minX;
      let newMinY = minY;
      let newW = oldW;
      let newH = oldH;

      if (handle === 'se') {
        newW = Math.max(14, oldW + dx);
        newH = Math.max(14, oldH + dy);
      } else if (handle === 'sw') {
        newW = Math.max(14, oldW - dx);
        newH = Math.max(14, oldH + dy);
        newMinX = minX + (oldW - newW);
      } else if (handle === 'ne') {
        newW = Math.max(14, oldW + dx);
        newH = Math.max(14, oldH - dy);
        newMinY = minY + (oldH - newH);
      } else if (handle === 'nw') {
        newW = Math.max(14, oldW - dx);
        newH = Math.max(14, oldH - dy);
        newMinX = minX + (oldW - newW);
        newMinY = minY + (oldH - newH);
      } else if (handle === 'e') {
        newW = Math.max(14, oldW + dx);
      } else if (handle === 'w') {
        newW = Math.max(14, oldW - dx);
        newMinX = minX + (oldW - newW);
      } else if (handle === 's') {
        newH = Math.max(14, oldH + dy);
      } else if (handle === 'n') {
        newH = Math.max(14, oldH - dy);
        newMinY = minY + (oldH - newH);
      }

      const scalePoint = (px, py) => ({
        x: newMinX + ((px - minX) / oldW) * newW,
        y: newMinY + ((py - minY) / oldH) * newH
      });

      const p0 = scalePoint(geom.x0, geom.y0);
      const pc = scalePoint(geom.cx, geom.cy);
      const p1 = scalePoint(geom.x1, geom.y1);

      return {
        ...geom,
        x0: p0.x,
        y0: p0.y,
        cx: pc.x,
        cy: pc.y,
        x1: p1.x,
        y1: p1.y
      };
    }
    if (geom.type === 'text-annotation') {
      const initialDiag = Math.hypot(geom.boxW, geom.boxH) || 80;
      let newFontSize = geom.fontSize;
      let newOrigX = geom.origX;
      let newOrigY = geom.origY;

      if (handle === 'se') {
        const scale = Math.max(0.2, Math.hypot(geom.boxW + dx, geom.boxH + dy) / initialDiag);
        newFontSize = Math.max(12, Math.min(72, Math.round(geom.fontSize * scale)));
      } else if (handle === 'e') {
        const scale = Math.max(0.2, (geom.boxW + dx) / geom.boxW);
        newFontSize = Math.max(12, Math.min(72, Math.round(geom.fontSize * scale)));
      } else if (handle === 's') {
        const scale = Math.max(0.2, (geom.boxH + dy) / geom.boxH);
        newFontSize = Math.max(12, Math.min(72, Math.round(geom.fontSize * scale)));
      } else if (handle === 'nw') {
        const scale = Math.max(0.2, Math.hypot(geom.boxW - dx, geom.boxH - dy) / initialDiag);
        newFontSize = Math.max(12, Math.min(72, Math.round(geom.fontSize * scale)));
        const temp = calculateTextAnnotationGeometry({ ...geom, fontSize: newFontSize, origX: 0, origY: 0 });
        const fixedRight = geom.boxX + geom.boxW;
        const fixedBottom = geom.boxY + geom.boxH;
        newOrigX = (fixedRight - temp.boxW) + 7;
        newOrigY = (fixedBottom - temp.boxH) + 4;
      } else if (handle === 'ne') {
        const scale = Math.max(0.2, Math.hypot(geom.boxW + dx, geom.boxH - dy) / initialDiag);
        newFontSize = Math.max(12, Math.min(72, Math.round(geom.fontSize * scale)));
        const temp = calculateTextAnnotationGeometry({ ...geom, fontSize: newFontSize, origX: 0, origY: 0 });
        const fixedBottom = geom.boxY + geom.boxH;
        newOrigX = geom.origX;
        newOrigY = (fixedBottom - temp.boxH) + 4;
      } else if (handle === 'sw') {
        const scale = Math.max(0.2, Math.hypot(geom.boxW - dx, geom.boxH + dy) / initialDiag);
        newFontSize = Math.max(12, Math.min(72, Math.round(geom.fontSize * scale)));
        const temp = calculateTextAnnotationGeometry({ ...geom, fontSize: newFontSize, origX: 0, origY: 0 });
        const fixedRight = geom.boxX + geom.boxW;
        newOrigX = (fixedRight - temp.boxW) + 7;
        newOrigY = geom.origY;
      } else if (handle === 'w') {
        const scale = Math.max(0.2, (geom.boxW - dx) / geom.boxW);
        newFontSize = Math.max(12, Math.min(72, Math.round(geom.fontSize * scale)));
        const temp = calculateTextAnnotationGeometry({ ...geom, fontSize: newFontSize, origX: 0, origY: 0 });
        const fixedRight = geom.boxX + geom.boxW;
        newOrigX = (fixedRight - temp.boxW) + 7;
        newOrigY = geom.origY;
      } else if (handle === 'n') {
        const scale = Math.max(0.2, (geom.boxH - dy) / geom.boxH);
        newFontSize = Math.max(12, Math.min(72, Math.round(geom.fontSize * scale)));
        const temp = calculateTextAnnotationGeometry({ ...geom, fontSize: newFontSize, origX: 0, origY: 0 });
        const fixedBottom = geom.boxY + geom.boxH;
        newOrigX = geom.origX;
        newOrigY = (fixedBottom - temp.boxH) + 4;
      }

      return calculateTextAnnotationGeometry({
        ...geom,
        fontSize: newFontSize,
        origX: newOrigX,
        origY: newOrigY
      });
    }
    return geom;
  }

  // High-precision canvas text measurement for pixel-perfect card bounding boxes
  let _dfMeasureCanvasCtx = null;
  function measureTextDimensions(text, fontSize = 18, weight = '600', fontFamily = DEFAULT_FONT_STACK) {
    if (!_dfMeasureCanvasCtx) {
      try {
        const cvs = document.createElement('canvas');
        _dfMeasureCanvasCtx = cvs.getContext('2d');
      } catch (_) {}
    }

    const lines = (text || '').split('\n');
    const lineHeight = fontSize * 1.36;

    let maxLineWidth = 0;
    if (_dfMeasureCanvasCtx) {
      try {
        _dfMeasureCanvasCtx.font = `${weight} ${fontSize}px ${fontFamily}`;
        lines.forEach(line => {
          const w = _dfMeasureCanvasCtx.measureText(line || ' ').width;
          if (w > maxLineWidth) maxLineWidth = w;
        });
      } catch (_) {}
    }

    // High-safety fallback if canvas context fails
    if (!maxLineWidth) {
      let maxChars = 1;
      lines.forEach(l => { if (l.length > maxChars) maxChars = l.length; });
      maxLineWidth = maxChars * (fontSize * 0.76);
    }

    const totalHeight = Math.max(lineHeight, lines.length * lineHeight);
    return {
      width: Math.ceil(maxLineWidth),
      height: Math.ceil(totalHeight),
      lineHeight,
      linesCount: lines.length
    };
  }

  function calculateTextAnnotationGeometry(options) {
    const rawText = options.rawText || '';
    const fontSize = options.fontSize || 18;
    const weight = options.weight || '600';
    const fontKey = options.fontKey || 'sans';
    const fontFamily = options.fontFamily || getFontFamilyByKey(fontKey);
    const textDim = measureTextDimensions(rawText, fontSize, weight, fontFamily);

    const padX = Math.round(Math.max(16, fontSize * 0.35));
    const padY = Math.round(Math.max(10, fontSize * 0.22));
    const rx = Math.max(8, Math.min(22, Math.round(fontSize * 0.25)));

    const approxWidth = Math.max(48, textDim.width + padX * 2);
    const approxHeight = Math.max(28, textDim.height + padY * 2);

    const origX = (typeof options.origX === 'number' && !isNaN(options.origX))
      ? options.origX
      : ((options.boxX || 0) + padX);
    const origY = (typeof options.origY === 'number' && !isNaN(options.origY))
      ? options.origY
      : ((options.boxY || 0) + padY);

    const boxX = origX - padX;
    const boxY = origY - padY;

    return {
      type: 'text-annotation',
      boxX,
      boxY,
      boxW: approxWidth,
      boxH: approxHeight,
      origX,
      origY,
      fontSize,
      bgMode: options.bgMode || 'glass',
      weight,
      color: options.color || state.color,
      rawText,
      fontKey,
      fontFamily,
      rotation: (typeof options.rotation === 'number' && !isNaN(options.rotation)) ? options.rotation : 0,
      padX,
      padY,
      rx
    };
  }

  function renderTextAnnotationInner(geom) {
    const lines = (geom.rawText || '').split('\n');
    const lineHeight = geom.fontSize * 1.36;
    const escapedTspans = lines.map((line, idx) => {
      const dy = idx === 0 ? 0 : `${lineHeight}px`;
      return `<tspan x="${geom.origX}" dy="${dy}">${escapeXml(line || ' ')}</tspan>`;
    }).join('');

    const isLight = state.theme === 'light';
    const col = geom.color || state.color || '#FFE600';
    const lum = getHexLuminance(col);
    const bx = geom.boxX, by = geom.boxY, bw = Math.max(20, geom.boxW), bh = Math.max(16, geom.boxH);
    const rx = geom.rx || Math.max(8, Math.min(22, Math.round(geom.fontSize * 0.25)));
    const fontStack = geom.fontFamily || DEFAULT_FONT_STACK;
    const textEl = `<text x="${geom.origX}" y="${geom.origY + geom.fontSize * 0.85}" fill="${col}" font-size="${geom.fontSize}" font-family="${escapeXml(fontStack)}" font-weight="${geom.weight}"`;

    if (geom.bgMode === 'glass') {
      const bgFill = isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(20, 20, 26, 0.92)';
      const bgStroke = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.18)';
      const shadowFill = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(0, 0, 0, 0.34)';
      let textStyle = '';
      if (isLight && lum > 0.65) {
        textStyle = ` style="paint-order: stroke fill; stroke: rgba(15, 23, 42, 0.75); stroke-width: 2.2px; stroke-linejoin: round;"`;
      } else if (!isLight && lum < 0.18) {
        textStyle = ` style="paint-order: stroke fill; stroke: rgba(255, 255, 255, 0.82); stroke-width: 2px; stroke-linejoin: round;"`;
      }
      return `
        <rect x="${bx}" y="${by + 2}" width="${bw}" height="${bh}" rx="${rx}" fill="${shadowFill}" stroke="none"/>
        <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="${rx}" fill="${bgFill}" stroke="${bgStroke}" stroke-width="1.2"/>
        ${textEl}${textStyle}>${escapedTspans}</text>
      `;
    } else {
      // clean — no background
      const cleanStroke = isLight
        ? ((lum > 0.65) ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.92)')
        : ((lum < 0.22) ? 'rgba(255, 255, 255, 0.85)' : 'rgba(0, 0, 0, 0.82)');
      return `
        ${textEl} style="paint-order: stroke fill; stroke: ${cleanStroke}; stroke-width: 2.4px; stroke-linejoin: round;">${escapedTspans}</text>
      `;
    }
  }

  function editSelectedText() {
    if (!selectedShape) return;
    const el = selectedShape;
    if (!el.classList || !el.classList.contains('df-annotation-text')) return;

    const rawText = el.getAttribute('data-raw-text') || el.textContent || '';
    const fontSize = parseInt(el.getAttribute('data-font-size'), 10) || state.textFontSize || 18;
    const bgMode = el.getAttribute('data-bg-mode') || state.textBgMode || 'glass';
    const weight = el.getAttribute('data-weight') || state.textWeight || '600';
    const color = el.getAttribute('data-color') || el.querySelector('text')?.getAttribute('fill') || state.color;
    const origX = parseFloat(el.getAttribute('data-orig-x')) || parseFloat(el.getAttribute('data-box-x')) || 100;
    const origY = parseFloat(el.getAttribute('data-orig-y')) || parseFloat(el.getAttribute('data-box-y')) || 100;
    const rotation = parseFloat(el.getAttribute('data-rotation')) || 0;
    const fontKey = el.getAttribute('data-font-key') || state.textFontKey || 'sans';
    const fontFamily = el.getAttribute('data-font-family') || getFontFamilyByKey(fontKey);
    const container = getElementContainer(el);

    const rect = el.getBoundingClientRect();
    const clientX = rect.left;
    const clientY = rect.top;

    deselectShape();

    spawnTextInput(clientX, clientY, { x: origX, y: origY }, container, {
      element: el,
      target: el.parentElement,
      container,
      rawText,
      fontSize,
      bgMode,
      weight,
      color,
      rotation,
      fontKey,
      fontFamily,
      coords: { x: origX, y: origY }
    });
  }

  function changeSelectedTextSize(delta) {
    if (!selectedShape) return;
    const el = selectedShape;
    if (!el.classList || !el.classList.contains('df-annotation-text')) return;

    const currentSize = parseInt(el.getAttribute('data-font-size'), 10) || 18;
    const newSize = Math.max(12, Math.min(72, currentSize + delta));
    if (newSize === currentSize) return;

    const oldGeom = getShapeGeometry(el);
    const updatedGeom = calculateTextAnnotationGeometry({
      ...oldGeom,
      fontSize: newSize
    });

    setShapeGeometry(el, updatedGeom);
    updateSelectionBox();

    const sizeVal = shadow.getElementById('df-action-text-size-val');
    if (sizeVal) sizeVal.textContent = `${newSize}`;

    dfPushUndo({
      type: 'modify',
      element: el,
      undo: () => {
        setShapeGeometry(el, oldGeom);
        updateSelectionBox();
        if (selectedShape === el && sizeVal) sizeVal.textContent = `${oldGeom.fontSize}`;
      },
      redo: () => {
        setShapeGeometry(el, updatedGeom);
        updateSelectionBox();
        if (selectedShape === el && sizeVal) sizeVal.textContent = `${newSize}`;
      }
    });
    state.redoStack = [];
  }

  function rotateSelectedText(deltaAngle = 90) {
    if (!selectedShape) return;
    const el = selectedShape;
    if (!el.classList || !el.classList.contains('df-annotation-text')) return;

    const oldGeom = getShapeGeometry(el);
    const oldRot = oldGeom.rotation || 0;
    const newRot = Math.round((oldRot + deltaAngle) % 360);
    const updatedGeom = { ...oldGeom, rotation: newRot };

    setShapeGeometry(el, updatedGeom);
    updateSelectionBox();

    dfPushUndo({
      type: 'modify',
      element: el,
      undo: () => {
        setShapeGeometry(el, oldGeom);
        updateSelectionBox();
      },
      redo: () => {
        setShapeGeometry(el, updatedGeom);
        updateSelectionBox();
      }
    });
    state.redoStack = [];
    showToast(`Rotated to ${newRot}°`);
  }

  function applyFontToSelectedText(fontKey) {
    if (!selectedShape) return;
    const el = selectedShape;
    if (!el.classList || !el.classList.contains('df-annotation-text')) return;

    const targetFont = getFontObjByKey(fontKey);
    const newFontFamily = targetFont ? targetFont.family : DEFAULT_FONT_STACK;
    const oldFontKey = el.getAttribute('data-font-key') || 'sans';
    if (oldFontKey === fontKey) {
      closeAllPopovers();
      return;
    }

    state.textFontKey = fontKey;
    state.textFontFamily = newFontFamily;

    const oldGeom = getShapeGeometry(el);
    const updatedGeom = calculateTextAnnotationGeometry({
      ...oldGeom,
      fontKey,
      fontFamily: newFontFamily
    });

    setShapeGeometry(el, updatedGeom);
    updateSelectionBox();

    dfPushUndo({
      type: 'modify',
      element: el,
      undo: () => {
        setShapeGeometry(el, oldGeom);
        updateSelectionBox();
      },
      redo: () => {
        setShapeGeometry(el, updatedGeom);
        updateSelectionBox();
      }
    });
    state.redoStack = [];

    closeAllPopovers();
    if (actionTextFontBtn && targetFont) {
      actionTextFontBtn.textContent = targetFont.name ? (targetFont.name.length > 7 ? targetFont.name.slice(0, 6) + '…' : targetFont.name) : 'Aa';
      actionTextFontBtn.title = `Font: ${targetFont.name} (${targetFont.desc})`;
      actionTextFontBtn.style.fontFamily = targetFont.family;
    }
    updateSelectionBox();
    requestAnimationFrame(() => {
      if (selectedShape === el) updateSelectionBox();
    });
    showToast(`Font: ${targetFont.name}`);
  }

  function renderActionFontPopover(activeKey) {
    if (!actionFontPopover) return;
    actionFontPopover.innerHTML = '';
    const currentKey = activeKey || (selectedShape ? selectedShape.getAttribute('data-font-key') : state.textFontKey) || 'sans';

    FONT_FAMILIES.forEach(font => {
      const item = document.createElement('div');
      item.className = `df-font-item${font.key === currentKey ? ' active' : ''}`;
      item.setAttribute('data-font-key', font.key);
      item.title = `${font.name} (${font.desc})`;

      item.innerHTML = `
        <div class="df-font-item-left">
          <span class="df-font-item-name" style="font-family: ${escapeXml(font.family)};">${escapeXml(font.name)}</span>
          <span class="df-font-item-desc">${escapeXml(font.desc)}</span>
        </div>
        <span class="df-font-item-badge">${escapeXml(font.badge || font.category)}</span>
        <span class="df-font-item-check" style="${font.key === currentKey ? '' : 'visibility: hidden;'}">
          ${ICONS.check || '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'}
        </span>
      `;

      item.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
      });

      item.addEventListener('click', (e) => {
        e.stopPropagation();
        applyFontToSelectedText(font.key);
      });

      actionFontPopover.appendChild(item);
    });
  }

  function changeSelectedPolygonSides(delta) {
    if (!selectedShape) {
      const current = state.polygonSides || 6;
      const nextSides = Math.max(3, Math.min(16, current + delta));
      if (nextSides !== current) {
        state.polygonSides = nextSides;
        const sidesVal = shadow.getElementById('df-action-poly-sides-val');
        if (sidesVal) sidesVal.innerHTML = `<span>${nextSides} Sides</span>`;
        showToast(`${getPolygonSideLabel(nextSides)} (${nextSides} Sides)`);
      }
      return;
    }
    const el = selectedShape;
    if (el.tagName.toLowerCase() !== 'polygon' || el.getAttribute('data-shape') !== 'polygon') return;

    const currentSides = parseInt(el.getAttribute('data-sides'), 10) || state.polygonSides || 6;
    const newSides = Math.max(3, Math.min(16, currentSides + delta));
    if (newSides === currentSides) return;

    state.polygonSides = newSides;
    const oldGeom = getShapeGeometry(el);
    const updatedGeom = {
      ...oldGeom,
      sides: newSides
    };

    setShapeGeometry(el, updatedGeom);
    updateSelectionBox();

    const sidesVal = shadow.getElementById('df-action-poly-sides-val');
    if (sidesVal) sidesVal.innerHTML = `<span>${newSides} Sides</span>`;
    showToast(`${getPolygonSideLabel(newSides)} (${newSides} Sides)`);

    dfPushUndo({
      type: 'modify',
      element: el,
      undo: () => {
        setShapeGeometry(el, oldGeom);
        updateSelectionBox();
        if (selectedShape === el && sidesVal) sidesVal.innerHTML = `<span>${oldGeom.sides || 6} Sides</span>`;
      },
      redo: () => {
        setShapeGeometry(el, updatedGeom);
        updateSelectionBox();
        if (selectedShape === el && sidesVal) sidesVal.innerHTML = `<span>${newSides} Sides</span>`;
      }
    });
    state.redoStack = [];
  }

  function toggleTextAnnotationStyle(el) {
    if (!el) return;
    const geom = getShapeGeometry(el);
    if (!geom || geom.type !== 'text-annotation') return;
    const oldMode = geom.bgMode || 'clean';
    const newMode = (oldMode === 'glass') ? 'clean' : 'glass';

    const oldGeom = { ...geom };
    const updatedGeom = { ...geom, bgMode: newMode };

    setShapeGeometry(el, updatedGeom);
    if (actionTextStyleBtn) actionTextStyleBtn.classList.toggle('active-fill', newMode === 'glass');
    updateSelectionBox();

    dfPushUndo({
      type: 'modify',
      element: el,
      undo: () => {
        setShapeGeometry(el, oldGeom);
        if (selectedShape === el && actionTextStyleBtn) actionTextStyleBtn.classList.toggle('active-fill', oldMode === 'glass');
        updateSelectionBox();
      },
      redo: () => {
        setShapeGeometry(el, updatedGeom);
        if (selectedShape === el && actionTextStyleBtn) actionTextStyleBtn.classList.toggle('active-fill', newMode === 'glass');
        updateSelectionBox();
      }
    });
    state.redoStack = [];
    showToast(newMode === 'glass' ? 'Glass Card' : 'Clean Text');
  }

  function getCurrentScrollPos(el) {
    const cont = el ? getElementContainer(el) : null;
    if (cont) {
      return { x: cont.scrollLeft || 0, y: cont.scrollTop || 0 };
    }
    return {
      x: window.scrollX || document.documentElement.scrollLeft || (document.body ? document.body.scrollLeft : 0) || 0,
      y: window.scrollY || document.documentElement.scrollTop || (document.body ? document.body.scrollTop : 0) || 0
    };
  }

  function selectShape(el) {
    if (!el || !el.isConnected) {
      deselectShape();
      return;
    }
    closeAllPopovers();
    if (el.classList && (el.classList.contains('df-star-marker') || el.classList.contains('df-star-trail-group') || el.classList.contains('df-stamp-item') || el.classList.contains('df-stamp-trail-group') || el.classList.contains('df-vanishing-stroke'))) {
      deselectShape();
      return;
    }
    const tag = el.tagName.toLowerCase();
    if (tag === 'path' && el.getAttribute('data-shape') !== 'curve') {
      deselectShape();
      return;
    }
    selectedShape = el;
    lastShapeSelectTime = Date.now();
    const sp = getCurrentScrollPos(el);
    selectScrollY = sp.y;
    selectScrollX = sp.x;

    transformOverlay.style.display = 'block';

    const isText = el.classList && el.classList.contains('df-annotation-text');
    const isPoly = (tag === 'polygon' && el.getAttribute('data-shape') === 'polygon');
    const textCtrls = shadow.querySelectorAll('.df-text-ctrl');
    const shapeCtrls = shadow.querySelectorAll('.df-shape-ctrl');
    const polyCtrls = shadow.querySelectorAll('.df-polygon-ctrl');

    polyCtrls.forEach(c => c.style.display = isPoly ? 'flex' : 'none');
    if (isPoly) {
      const geom = getShapeGeometry(el);
      const isCustom = !!(geom && geom.customPoints && geom.customPoints.length);
      const polyVal = shadow.getElementById('df-action-poly-sides-val');
      const decBtn = shadow.getElementById('df-action-poly-dec-btn');
      const incBtn = shadow.getElementById('df-action-poly-inc-btn');
      if (isCustom) {
        actionPolyCtrl?.classList.add('df-custom-poly-mode');
        actionPolyCtrl?.setAttribute('title', `Custom Shape: ${geom.customPoints.length} Points`);
        if (polyVal) {
          polyVal.innerHTML = `<svg class="df-poly-node-svg" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><circle cx="18" cy="6" r="3"/><path d="M6 9v9h9"/></svg><span>${geom.customPoints.length} Pts</span>`;
        }
        if (decBtn) decBtn.style.display = 'none';
        if (incBtn) incBtn.style.display = 'none';
      } else {
        actionPolyCtrl?.classList.remove('df-custom-poly-mode');
        actionPolyCtrl?.setAttribute('title', 'Polygon Sides (3-16)');
        const sides = parseInt(el.getAttribute('data-sides'), 10) || state.polygonSides || 6;
        if (polyVal) polyVal.innerHTML = `<span>${sides} Sides</span>`;
        if (decBtn) decBtn.style.display = '';
        if (incBtn) incBtn.style.display = '';
      }
      if (actionPolyEditBtn) {
        actionPolyEditBtn.classList.toggle('active-fill', isPolyEditingVertices && isCustom);
        actionPolyEditBtn.title = (isPolyEditingVertices && isCustom) ? 'Exit Vertex Edit Mode' : 'Edit Polygon Vertices';
      }
      if (isCustom && isPolyEditingVertices) {
        shadow.querySelectorAll('.df-resize-handle').forEach(h => {
          h.style.display = 'none';
        });
      }
    }

    if (isText) {
      textCtrls.forEach(c => c.style.display = 'flex');
      shapeCtrls.forEach(c => c.style.display = 'none');
      const fontSize = parseInt(el.getAttribute('data-font-size'), 10) || 18;
      const sizeVal = shadow.getElementById('df-action-text-size-val');
      if (sizeVal) sizeVal.textContent = `${fontSize}`;
      const bgMode = el.getAttribute('data-bg-mode') || 'clean';
      if (actionTextStyleBtn) actionTextStyleBtn.classList.toggle('active-fill', bgMode === 'glass');

      const strokeCol = el.getAttribute('data-color') || el.querySelector?.('text')?.getAttribute('fill') || state.color;
      actionColorDot.style.backgroundColor = strokeCol;
      actionColorDot.setAttribute('data-col', strokeCol);
      applySwatchContrastClass(actionColorDot, strokeCol);
      actionColorPopover.querySelectorAll('.df-action-color-circle').forEach(c => {
        c.classList.toggle('active-col', (c.getAttribute('data-col') || '').toLowerCase() === (strokeCol || '').toLowerCase());
      });
      actionColorBtn.title = 'Text Color';

      const fontKey = el.getAttribute('data-font-key') || 'sans';
      const fontObj = getFontObjByKey(fontKey);
      if (actionTextFontBtn) {
        actionTextFontBtn.textContent = fontObj.name ? (fontObj.name.length > 7 ? fontObj.name.slice(0, 6) + '…' : fontObj.name) : 'Aa';
        actionTextFontBtn.title = `Font: ${fontObj.name} (${fontObj.desc})`;
        actionTextFontBtn.style.fontFamily = fontObj.family;
      }
    } else {
      textCtrls.forEach(c => c.style.display = 'none');
      if (tag === 'rect' || tag === 'ellipse' || tag === 'polygon') {
        actionFillBtn.style.display = 'flex';
        const f = el.getAttribute('fill') || 'none';
        actionFillBtn.classList.toggle('active-fill', !!(f && f !== 'none'));
        actionFillPopover.querySelectorAll('.df-action-color-circle').forEach(c => {
          c.classList.toggle('active-col', (c.getAttribute('data-col') || '').toLowerCase() === f.toLowerCase());
        });
      } else {
        actionFillBtn.style.display = 'none';
      }
      const strokeCol = el.getAttribute('stroke') || state.color;
      actionColorDot.style.backgroundColor = strokeCol;
      actionColorDot.setAttribute('data-col', strokeCol);
      applySwatchContrastClass(actionColorDot, strokeCol);
      actionColorPopover.querySelectorAll('.df-action-color-circle').forEach(c => {
        c.classList.toggle('active-col', (c.getAttribute('data-col') || '').toLowerCase() === (strokeCol || '').toLowerCase());
      });
      actionColorBtn.title = 'Border Color';
    }

    const isCurve = (tag === 'path' && el.getAttribute('data-shape') === 'curve');
    const isLine = (tag === 'line' || (tag === 'g' && !!el.querySelector?.('line')) || isCurve);
    shadow.querySelectorAll('.df-resize-handle').forEach(h => {
      if (isCurve) {
        h.style.display = 'none';
      } else if ((isLine || isText) && h.classList.contains('df-edge-handle')) {
        h.style.display = 'none';
      } else {
        h.style.display = 'block';
      }
    });

    if (rotateHandle) {
      rotateHandle.style.display = isText ? 'flex' : 'none';
    }
    selectionBox.classList.toggle('has-rotate', isText);

    actionColorPopover.style.display = 'none';
    actionFillPopover.style.display = 'none';
    if (actionFontPopover) actionFontPopover.style.display = 'none';

    updateSelectionBox();

    // Multi-pass sync guarantees SVG bounding rect calculation completes cleanly across all frames
    requestAnimationFrame(() => {
      if (selectedShape === el) updateSelectionBox();
    });
    setTimeout(() => {
      if (selectedShape === el) updateSelectionBox();
    }, 45);
  }

  function updateSelectionBox() {
    if (!selectedShape || !selectedShape.isConnected) {
      deselectShape();
      return;
    }
    const isText = selectedShape.classList && selectedShape.classList.contains('df-annotation-text');
    const geom = getShapeGeometry(selectedShape);
    let rect = selectedShape.getBoundingClientRect();
    if (isText && geom) {
      const svgEl = selectedShape.closest('svg');
      const svgRect = svgEl ? svgEl.getBoundingClientRect() : { left: -(window.scrollX || 0), top: -(window.scrollY || 0) };
      const rot = Math.round(geom.rotation || 0) % 360;
      if (rot) {
        const rad = Math.abs(rot * Math.PI / 180);
        const cos = Math.abs(Math.cos(rad));
        const sin = Math.abs(Math.sin(rad));
        const aabbW = Math.round(geom.boxW * cos + geom.boxH * sin);
        const aabbH = Math.round(geom.boxW * sin + geom.boxH * cos);
        const cx = svgRect.left + geom.boxX + geom.boxW / 2;
        const cy = svgRect.top + geom.boxY + geom.boxH / 2;
        rect = {
          left: Math.round(cx - aabbW / 2),
          top: Math.round(cy - aabbH / 2),
          width: aabbW,
          height: aabbH
        };
      } else {
        rect = {
          left: svgRect.left + geom.boxX,
          top: svgRect.top + geom.boxY,
          width: geom.boxW,
          height: geom.boxH
        };
      }
    } else if (geom && geom.type === 'curve') {
      const p0 = localToClientCoords({ x: geom.x0, y: geom.y0 }, selectedShape);
      const pc = localToClientCoords({ x: geom.cx, y: geom.cy }, selectedShape);
      const p1 = localToClientCoords({ x: geom.x1, y: geom.y1 }, selectedShape);
      const minX = Math.min(p0.clientX, pc.clientX, p1.clientX);
      const maxX = Math.max(p0.clientX, pc.clientX, p1.clientX);
      const minY = Math.min(p0.clientY, pc.clientY, p1.clientY);
      const maxY = Math.max(p0.clientY, pc.clientY, p1.clientY);
      rect = {
        left: minX,
        top: minY,
        width: Math.max(28, maxX - minX),
        height: Math.max(28, maxY - minY)
      };
    }

    if (rect.width === 0 && rect.height === 0) {
      requestAnimationFrame(() => {
        if (selectedShape && selectedShape.isConnected) {
          updateSelectionBox();
        }
      });
      return;
    }
    const pad = 4;
    selectionBox.style.left = `${rect.left - pad}px`;
    selectionBox.style.top = `${rect.top - pad}px`;
    selectionBox.style.width = `${Math.max(26, rect.width + pad * 2)}px`;
    selectionBox.style.height = `${Math.max(22, rect.height + pad * 2)}px`;

    // Keep selection box completely upright and level: only the text rotates!
    selectionBox.style.transform = 'none';

    const isPopoverOpen = (actionFontPopover && actionFontPopover.style.display !== 'none') ||
                          (actionColorPopover && actionColorPopover.style.display !== 'none') ||
                          (actionFillPopover && actionFillPopover.style.display !== 'none') ||
                          selectionBox.classList.contains('popover-open');
    if (rotateHandle) {
      rotateHandle.style.display = (isText && !isPopoverOpen) ? 'flex' : 'none';
    }
    selectionBox.classList.toggle('has-rotate', isText);

    const actionBar = shadow.getElementById('df-action-bar');
    if (actionBar) {
      actionBar.style.transformOrigin = 'center bottom';
      actionBar.style.transform = 'translateX(-50%)';

      if (rect.top < (isText ? 95 : 65)) {
        actionBar.classList.add('flipped-bottom');
        actionBar.style.transformOrigin = 'center top';
      } else {
        actionBar.classList.remove('flipped-bottom');
      }
    }

    // Smart Quadratic Curve Dedicated Handles (P0, P1, Bend Pc) & Guide Line sync
    if (geom && geom.type === 'curve') {
      const p0Client = localToClientCoords({ x: geom.x0, y: geom.y0 }, selectedShape);
      const ctrlClient = localToClientCoords({ x: geom.cx, y: geom.cy }, selectedShape);
      const p1Client = localToClientCoords({ x: geom.x1, y: geom.y1 }, selectedShape);
      const midClient = localToClientCoords({ x: (geom.x0 + geom.x1) / 2, y: (geom.y0 + geom.y1) / 2 }, selectedShape);

      if (curveP0Handle) {
        curveP0Handle.style.left = `${p0Client.clientX}px`;
        curveP0Handle.style.top = `${p0Client.clientY}px`;
        curveP0Handle.style.display = 'block';
      }
      if (curveP1Handle) {
        curveP1Handle.style.left = `${p1Client.clientX}px`;
        curveP1Handle.style.top = `${p1Client.clientY}px`;
        curveP1Handle.style.display = 'block';
      }
      if (curveBendHandle) {
        curveBendHandle.style.left = `${ctrlClient.clientX}px`;
        curveBendHandle.style.top = `${ctrlClient.clientY}px`;
        curveBendHandle.style.display = 'block';
      }
      if (curveGuideSvg && curveGuideLine && curveGuideMid) {
        curveGuideSvg.style.display = 'block';
        curveGuideLine.setAttribute('x1', midClient.clientX);
        curveGuideLine.setAttribute('y1', midClient.clientY);
        curveGuideLine.setAttribute('x2', ctrlClient.clientX);
        curveGuideLine.setAttribute('y2', ctrlClient.clientY);
        if (curveGuideHit) {
          curveGuideHit.setAttribute('x1', midClient.clientX);
          curveGuideHit.setAttribute('y1', midClient.clientY);
          curveGuideHit.setAttribute('x2', ctrlClient.clientX);
          curveGuideHit.setAttribute('y2', ctrlClient.clientY);
        }
        curveGuideMid.setAttribute('cx', midClient.clientX);
        curveGuideMid.setAttribute('cy', midClient.clientY);
      }
    } else {
      if (curveBendHandle) curveBendHandle.style.display = 'none';
      if (curveP0Handle) curveP0Handle.style.display = 'none';
      if (curveP1Handle) curveP1Handle.style.display = 'none';
      if (curveGuideSvg) curveGuideSvg.style.display = 'none';
    }

    // Custom Freeform Polygon: Interactive Vertex Anchor Handles (Figma / Illustrator Direct Selection)
    if (geom && geom.type === 'polygon' && geom.customPoints && geom.customPoints.length >= 3 && polyVerticesLayer) {
      if (isPolyEditingVertices) {
        polyVerticesLayer.style.display = 'block';
        shadow.querySelectorAll('.df-resize-handle').forEach(h => { h.style.display = 'none'; });
        const pts = geom.customPoints;

        // Synchronize exact count of handle elements in polyVerticesLayer
        while (polyVerticesLayer.children.length < pts.length) {
          const vIdx = polyVerticesLayer.children.length;
          const vHandle = document.createElement('div');
          vHandle.className = 'df-poly-vertex-handle';
          vHandle.setAttribute('data-vertex-idx', String(vIdx));
          vHandle.setAttribute('title', `Drag Vertex ${vIdx + 1}`);

          vHandle.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            e.preventDefault();
            if (!selectedShape) return;
            const curGeom = getShapeGeometry(selectedShape);
            if (!curGeom || curGeom.type !== 'polygon' || !curGeom.customPoints) return;
            const targetIdx = parseInt(vHandle.getAttribute('data-vertex-idx'), 10);
            if (isNaN(targetIdx) || targetIdx < 0 || targetIdx >= curGeom.customPoints.length) return;

            isMovingPolyVertex = true;
            activePolyVertexIdx = targetIdx;
            vHandle.classList.add('dragging');
            try { vHandle.setPointerCapture(e.pointerId); } catch (_) {}
            shapeContainer = getElementContainer(selectedShape);
            initShapeGeom = curGeom;
          });

          vHandle.addEventListener('pointermove', (e) => {
            if (!isMovingPolyVertex || activePolyVertexIdx === null || !selectedShape || !initShapeGeom) return;
            const currentLocal = getTargetCoords(e, shapeContainer);
            const updatedPoints = initShapeGeom.customPoints.map((p, pIdx) => {
              if (pIdx === activePolyVertexIdx) return { x: currentLocal.x, y: currentLocal.y };
              return { ...p };
            });
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            updatedPoints.forEach(p => {
              if (p.x < minX) minX = p.x;
              if (p.y < minY) minY = p.y;
              if (p.x > maxX) maxX = p.x;
              if (p.y > maxY) maxY = p.y;
            });
            const newGeom = {
              ...initShapeGeom,
              customPoints: updatedPoints,
              x: minX,
              y: minY,
              w: Math.max(10, maxX - minX),
              h: Math.max(10, maxY - minY)
            };
            setShapeGeometry(selectedShape, newGeom);
            updateSelectionBox();
          });

          vHandle.addEventListener('pointerup', (e) => {
            if (!isMovingPolyVertex) return;
            isMovingPolyVertex = false;
            vHandle.classList.remove('dragging');
            try { vHandle.releasePointerCapture(e.pointerId); } catch (_) {}
            lastShapeSelectTime = Date.now();
            const sp = getCurrentScrollPos(selectedShape);
            selectScrollY = sp.y;
            selectScrollX = sp.x;

            if (selectedShape && initShapeGeom) {
              const oldGeom = initShapeGeom;
              const newGeom = getShapeGeometry(selectedShape);
              const shape = selectedShape;
              if (JSON.stringify(oldGeom) !== JSON.stringify(newGeom)) {
                dfPushUndo({
                  type: 'modify',
                  element: shape,
                  undo: () => { setShapeGeometry(shape, oldGeom); updateSelectionBox(); },
                  redo: () => { setShapeGeometry(shape, newGeom); updateSelectionBox(); }
                });
                state.redoStack = [];
              }
            }
            activePolyVertexIdx = null;
          });

          polyVerticesLayer.appendChild(vHandle);
        }

        while (polyVerticesLayer.children.length > pts.length) {
          polyVerticesLayer.removeChild(polyVerticesLayer.lastChild);
        }

        for (let i = 0; i < pts.length; i++) {
          const vHandle = polyVerticesLayer.children[i];
          if (vHandle) {
            vHandle.setAttribute('data-vertex-idx', String(i));
            vHandle.setAttribute('title', `Drag Vertex ${i + 1}`);
            const clientPt = localToClientCoords(pts[i], selectedShape);
            vHandle.style.left = `${clientPt.clientX}px`;
            vHandle.style.top = `${clientPt.clientY}px`;
            vHandle.style.display = 'block';
          }
        }
      } else {
        polyVerticesLayer.style.display = 'none';
        polyVerticesLayer.innerHTML = '';
        shadow.querySelectorAll('.df-resize-handle').forEach(h => { h.style.display = 'block'; });
      }
    } else if (polyVerticesLayer) {
      polyVerticesLayer.style.display = 'none';
      polyVerticesLayer.innerHTML = '';
    }
  }

  function deselectShape() {
    selectedShape = null;
    transformOverlay.style.display = 'none';
    closeAllPopovers();
    if (rotateHandle) rotateHandle.style.display = 'none';
    selectionBox.classList.remove('has-rotate');
    selectionBox.style.transform = 'none';
    shadow.querySelectorAll('.df-polygon-ctrl').forEach(c => c.style.display = 'none');
    shadow.querySelectorAll('.df-resize-handle').forEach(h => {
      h.style.display = 'block';
    });
    if (curveBendHandle) curveBendHandle.style.display = 'none';
    if (curveP0Handle) curveP0Handle.style.display = 'none';
    if (curveP1Handle) curveP1Handle.style.display = 'none';
    if (curveGuideSvg) curveGuideSvg.style.display = 'none';
    if (polyVerticesLayer) {
      polyVerticesLayer.style.display = 'none';
      polyVerticesLayer.innerHTML = '';
    }
    if (actionPolyEditBtn) {
      actionPolyEditBtn.classList.remove('active-fill');
    }
  }

  // Modifies BORDER (stroke) color ONLY. Fill is 100% UNTOUCHED!
  function applyBorderColorToSelectedShape(hex) {
    if (!selectedShape) return;
    const isText = selectedShape.classList && selectedShape.classList.contains('df-annotation-text');
    const oldStroke = selectedShape.getAttribute('stroke') || selectedShape.getAttribute('data-color') || state.color;
    const shape = selectedShape;

    shape.setAttribute('stroke', hex);
    actionColorDot.style.backgroundColor = hex;
    actionColorDot.setAttribute('data-col', hex);
    applySwatchContrastClass(actionColorDot, hex);
    actionColorPopover.querySelectorAll('.df-action-color-circle').forEach(c => {
      c.classList.toggle('active-col', (c.getAttribute('data-col') || '').toLowerCase() === (hex || '').toLowerCase());
    });
    if (isText) {
      shape.setAttribute('data-color', hex);
      const geom = getShapeGeometry(shape);
      if (geom) setShapeGeometry(shape, { ...geom, color: hex });
    } else if (shape.tagName.toLowerCase() === 'g') {
      const polys = shape.querySelectorAll('polygon');
      polys.forEach(p => p.setAttribute('fill', hex));
      const line = shape.querySelector('line');
      if (line) line.setAttribute('stroke', hex);
    }

    dfPushUndo({
      type: 'modify',
      element: shape,
      undo: () => {
        shape.setAttribute('stroke', oldStroke);
        if (isText) {
          shape.setAttribute('data-color', oldStroke);
          const geom = getShapeGeometry(shape);
          if (geom) setShapeGeometry(shape, { ...geom, color: oldStroke });
        } else if (shape.tagName.toLowerCase() === 'g') {
          const polys = shape.querySelectorAll('polygon');
          polys.forEach(p => p.setAttribute('fill', oldStroke));
          const line = shape.querySelector('line');
          if (line) line.setAttribute('stroke', oldStroke);
        }
        if (selectedShape === shape) {
          actionColorDot.style.backgroundColor = oldStroke;
          actionColorDot.setAttribute('data-col', oldStroke);
          applySwatchContrastClass(actionColorDot, oldStroke);
          updateSelectionBox();
        }
      },
      redo: () => {
        shape.setAttribute('stroke', hex);
        if (isText) {
          shape.setAttribute('data-color', hex);
          const geom = getShapeGeometry(shape);
          if (geom) setShapeGeometry(shape, { ...geom, color: hex });
        } else if (shape.tagName.toLowerCase() === 'g') {
          const polys = shape.querySelectorAll('polygon');
          polys.forEach(p => p.setAttribute('fill', hex));
          const line = shape.querySelector('line');
          if (line) line.setAttribute('stroke', hex);
        }
        if (selectedShape === shape) {
          actionColorDot.style.backgroundColor = hex;
          actionColorDot.setAttribute('data-col', hex);
          applySwatchContrastClass(actionColorDot, hex);
          updateSelectionBox();
        }
      }
    });
    state.redoStack = [];
  }

  // Modifies FILL color ONLY. Border (stroke) is 100% UNTOUCHED!
  function applyFillColorToSelectedShape(colorOrNone) {
    if (!selectedShape) return;
    const shape = selectedShape;
    const tag = shape.tagName.toLowerCase();
    if (tag !== 'rect' && tag !== 'ellipse' && tag !== 'polygon') return;

    const oldFill = shape.getAttribute('fill') || 'none';
    const oldOpacity = shape.getAttribute('fill-opacity');
    const isClearing = !colorOrNone || colorOrNone === 'none';

    if (isClearing) {
      shape.setAttribute('fill', 'none');
      shape.removeAttribute('fill-opacity');
      actionFillBtn.classList.remove('active-fill');
    } else {
      shape.setAttribute('fill', colorOrNone);
      shape.setAttribute('fill-opacity', '0.28');
      actionFillBtn.classList.add('active-fill');
    }
    const activeFillVal = isClearing ? 'none' : colorOrNone;
    actionFillPopover.querySelectorAll('.df-action-color-circle').forEach(c => {
      c.classList.toggle('active-col', (c.getAttribute('data-col') || '').toLowerCase() === activeFillVal.toLowerCase());
    });

    dfPushUndo({
      type: 'modify',
      element: shape,
      undo: () => {
        if (!oldFill || oldFill === 'none') {
          shape.setAttribute('fill', 'none');
          shape.removeAttribute('fill-opacity');
          if (selectedShape === shape) actionFillBtn.classList.remove('active-fill');
        } else {
          shape.setAttribute('fill', oldFill);
          if (oldOpacity) shape.setAttribute('fill-opacity', oldOpacity);
          else shape.setAttribute('fill-opacity', '0.28');
          if (selectedShape === shape) actionFillBtn.classList.add('active-fill');
        }
        updateSelectionBox();
      },
      redo: () => {
        if (isClearing) {
          shape.setAttribute('fill', 'none');
          shape.removeAttribute('fill-opacity');
          if (selectedShape === shape) actionFillBtn.classList.remove('active-fill');
        } else {
          shape.setAttribute('fill', colorOrNone);
          shape.setAttribute('fill-opacity', '0.28');
          if (selectedShape === shape) actionFillBtn.classList.add('active-fill');
        }
        updateSelectionBox();
      }
    });
    state.redoStack = [];
  }

  function deleteSelectedShape() {
    if (!selectedShape) return;
    const el = selectedShape;
    const isText = el.classList && el.classList.contains('df-annotation-text');
    const parent = el.parentElement;
    if (parent) {
      dfPushUndo({ type: 'delete', element: el, parent });
      state.redoStack = [];
      el.remove();
      showToast('Deleted');
    }
    deselectShape();
  }

  actionColorBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = actionColorPopover.style.display === 'none';
    if (willOpen) {
      if (actionFontPopover) actionFontPopover.style.display = 'none';
      actionFillPopover.style.display = 'none';
      selectionBox?.classList.add('popover-open');
      transformOverlay?.classList.add('popover-open');
      if (rotateHandle) rotateHandle.style.display = 'none';
      actionColorPopover.style.display = 'grid';
    } else {
      closeAllPopovers();
    }
  });

  actionFillBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = actionFillPopover.style.display === 'none';
    if (willOpen) {
      if (actionFontPopover) actionFontPopover.style.display = 'none';
      actionColorPopover.style.display = 'none';
      selectionBox?.classList.add('popover-open');
      transformOverlay?.classList.add('popover-open');
      if (rotateHandle) rotateHandle.style.display = 'none';
      actionFillPopover.style.display = 'grid';
    } else {
      closeAllPopovers();
    }
  });

  actionCloneBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllPopovers();
    if (!selectedShape) return;
    const parent = selectedShape.parentElement;
    if (!parent) return;

    const clone = selectedShape.cloneNode(true);
    clone._dfAnchorEl = selectedShape._dfAnchorEl || null;
    clone._dfPageNum = selectedShape._dfPageNum || selectedShape.getAttribute('data-df-page') || null;
    if (clone._dfPageNum) clone.setAttribute('data-df-page', clone._dfPageNum);
    const geom = getShapeGeometry(selectedShape);
    const shiftedGeom = moveShapeGeometry(geom, 18, 18);
    setShapeGeometry(clone, shiftedGeom);
    if (selectedShape._dfPoints) {
      clone._dfPoints = selectedShape._dfPoints.map(p => ({ x: p.x + 18, y: p.y + 18 }));
      clone.setAttribute('d', buildSmoothD(clone._dfPoints));
    }

    parent.appendChild(clone);
    dfPushUndo({ type: 'create', element: clone, parent });
    state.redoStack = [];
    selectShape(clone);
  });

  actionDelBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllPopovers();
    deleteSelectedShape();
  });

  actionTextEditBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllPopovers();
    editSelectedText();
  });

  actionTextDecBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllPopovers();
    changeSelectedTextSize(-2);
  });

  actionTextIncBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllPopovers();
    changeSelectedTextSize(+2);
  });

  actionTextFontBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    actionColorPopover.style.display = 'none';
    actionFillPopover.style.display = 'none';
    if (!actionFontPopover) return;
    const isShowing = actionFontPopover.style.display !== 'none';
    if (isShowing) {
      closeAllPopovers();
    } else {
      selectionBox?.classList.add('popover-open');
      transformOverlay?.classList.add('popover-open');
      if (rotateHandle) rotateHandle.style.display = 'none';

      const currentFontKey = (selectedShape && selectedShape.getAttribute('data-font-key')) || state.textFontKey || 'sans';
      renderActionFontPopover(currentFontKey);

      // Smart Viewport Placement: Check space above vs below so popover is NEVER cut off at top of screen
      const bar = shadow.getElementById('df-action-bar');
      const barRect = bar ? bar.getBoundingClientRect() : { top: 300, bottom: 330, left: 100, right: 200 };
      const spaceAbove = barRect.top - 12;
      const spaceBelow = window.innerHeight - barRect.bottom - 12;
      const idealHeight = 290;

      if (spaceAbove < 220 && spaceBelow > spaceAbove) {
        actionFontPopover.classList.add('flipped-bottom-popover');
        const maxH = Math.min(idealHeight, Math.max(160, Math.floor(spaceBelow)));
        actionFontPopover.style.maxHeight = `${maxH}px`;
      } else {
        actionFontPopover.classList.remove('flipped-bottom-popover');
        const maxH = Math.min(idealHeight, Math.max(160, Math.floor(spaceAbove)));
        actionFontPopover.style.maxHeight = `${maxH}px`;
      }

      actionFontPopover.style.display = 'flex';

      // Auto-scroll active font item into view instantly
      requestAnimationFrame(() => {
        const activeItem = actionFontPopover.querySelector('.df-font-item.active');
        if (activeItem) {
          activeItem.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        }
      });
    }
  });

  actionTextRotateBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllPopovers();
    rotateSelectedText(90);
  });

  // Badge is display-only, no click handler

  actionTextStyleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllPopovers();
    toggleTextAnnotationStyle(selectedShape);
  });

  actionPolyDecBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllPopovers();
    changeSelectedPolygonSides(-1);
  });

  actionPolyIncBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllPopovers();
    changeSelectedPolygonSides(+1);
  });

  actionPolyEditBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllPopovers();
    if (!selectedShape) return;
    const geom = getShapeGeometry(selectedShape);
    if (!geom || geom.type !== 'polygon') return;

    const isCustom = !!(geom.customPoints && geom.customPoints.length >= 3);
    if (!isCustom) {
      // Regular polygon: convert to custom polygon with draggable vertices!
      const sides = geom.sides || parseInt(selectedShape.getAttribute('data-sides'), 10) || 6;
      const pts = computeRegularPolygonPointsArray(geom.x, geom.y, geom.w, geom.h, sides);
      const oldGeom = { ...geom };
      const newGeom = {
        ...geom,
        customPoints: pts
      };
      setShapeGeometry(selectedShape, newGeom);
      isPolyEditingVertices = true;
      actionPolyEditBtn.classList.add('active-fill');
      actionPolyEditBtn.title = 'Exit Vertex Edit Mode';
      updateSelectionBox();
      selectShape(selectedShape);
      showToast(`Polygon converted to ${pts.length} editable vertices`);
      dfPushUndo({
        type: 'modify',
        element: selectedShape,
        undo: () => { setShapeGeometry(selectedShape, oldGeom); updateSelectionBox(); selectShape(selectedShape); },
        redo: () => { setShapeGeometry(selectedShape, newGeom); updateSelectionBox(); selectShape(selectedShape); }
      });
      state.redoStack = [];
      return;
    }

    isPolyEditingVertices = !isPolyEditingVertices;
    actionPolyEditBtn.classList.toggle('active-fill', isPolyEditingVertices);
    actionPolyEditBtn.title = isPolyEditingVertices ? 'Exit Vertex Edit Mode' : 'Edit Polygon Vertices';
    updateSelectionBox();
    if (isPolyEditingVertices) {
      shadow.querySelectorAll('.df-resize-handle').forEach(h => { h.style.display = 'none'; });
    } else {
      shadow.querySelectorAll('.df-resize-handle').forEach(h => { h.style.display = 'block'; });
    }
    showToast(isPolyEditingVertices ? 'Vertex Edit Mode: Drag points to reshape' : 'Vertex Edit Mode Off');
  });

  // Isolate Pointerdown & Wheel Scrolling: Prevent underlying page from deselecting or scrolling
  actionFontPopover?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });
  actionColorPopover?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });
  actionFillPopover?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });

  actionFontPopover?.addEventListener('wheel', (e) => {
    e.stopPropagation();
    actionFontPopover.scrollTop += e.deltaY;
    e.preventDefault();
  }, { passive: false });

  actionColorPopover?.addEventListener('wheel', (e) => {
    e.stopPropagation();
    actionColorPopover.scrollTop += e.deltaY;
    e.preventDefault();
  }, { passive: false });

  actionFillPopover?.addEventListener('wheel', (e) => {
    e.stopPropagation();
    actionFillPopover.scrollTop += e.deltaY;
    e.preventDefault();
  }, { passive: false });

  dragArea.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    e.preventDefault();
    closeAllPopovers();
    if (selectedShape && selectedShape.classList && selectedShape.classList.contains('df-annotation-text')) {
      editSelectedText();
    }
  });

  // Drag & Move Interaction
  let isMovingShape = false;
  let isResizingShape = false;
  let currentResizeHandle = null;
  let moveStartLocal = null;
  let initShapeGeom = null;
  let shapeContainer = null;

  dragArea.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (!selectedShape) return;

    closeAllPopovers();

    isMovingShape = true;
    dragArea.setPointerCapture(e.pointerId);

    shapeContainer = getElementContainer(selectedShape);
    moveStartLocal = getTargetCoords(e, shapeContainer);
    initShapeGeom = getShapeGeometry(selectedShape);
  });

  dragArea.addEventListener('pointermove', (e) => {
    if (!isMovingShape || !selectedShape || !initShapeGeom) return;
    const currentLocal = getTargetCoords(e, shapeContainer);
    const dx = currentLocal.x - moveStartLocal.x;
    const dy = currentLocal.y - moveStartLocal.y;

    const newGeom = moveShapeGeometry(initShapeGeom, dx, dy);
    setShapeGeometry(selectedShape, newGeom);
    updateSelectionBox();
  });

  dragArea.addEventListener('pointerup', (e) => {
    if (!isMovingShape) return;
    isMovingShape = false;
    lastShapeSelectTime = Date.now();
    const sp = getCurrentScrollPos(selectedShape);
    selectScrollY = sp.y;
    selectScrollX = sp.x;
    try { dragArea.releasePointerCapture(e.pointerId); } catch (_) {}

    if (selectedShape && initShapeGeom) {
      const oldGeom = initShapeGeom;
      const newGeom = getShapeGeometry(selectedShape);
      const shape = selectedShape;
      if (JSON.stringify(oldGeom) !== JSON.stringify(newGeom)) {
        dfPushUndo({
          type: 'modify',
          element: shape,
          undo: () => { setShapeGeometry(shape, oldGeom); updateSelectionBox(); },
          redo: () => { setShapeGeometry(shape, newGeom); updateSelectionBox(); }
        });
        state.redoStack = [];
      }
    }
  });

  // Corner Resize Interaction
  shadow.querySelectorAll('.df-resize-handle').forEach(handle => {
    handle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!selectedShape) return;

      closeAllPopovers();

      isResizingShape = true;
      currentResizeHandle = handle.getAttribute('data-handle');
      handle.setPointerCapture(e.pointerId);

      shapeContainer = getElementContainer(selectedShape);
      moveStartLocal = getTargetCoords(e, shapeContainer);
      initShapeGeom = getShapeGeometry(selectedShape);
    });

    handle.addEventListener('pointermove', (e) => {
      if (!isResizingShape || !selectedShape || !currentResizeHandle || !initShapeGeom) return;
      const currentLocal = getTargetCoords(e, shapeContainer);
      const dx = currentLocal.x - moveStartLocal.x;
      const dy = currentLocal.y - moveStartLocal.y;

      const newGeom = resizeShapeGeometry(initShapeGeom, currentResizeHandle, dx, dy);
      setShapeGeometry(selectedShape, newGeom);
      updateSelectionBox();
      if (newGeom && newGeom.type === 'text-annotation') {
        const sizeVal = shadow.getElementById('df-action-text-size-val');
        if (sizeVal) sizeVal.textContent = `${newGeom.fontSize}`;
      }
    });

    handle.addEventListener('pointerup', (e) => {
      if (!isResizingShape) return;
      isResizingShape = false;
      lastShapeSelectTime = Date.now();
      const sp = getCurrentScrollPos(selectedShape);
      selectScrollY = sp.y;
      selectScrollX = sp.x;
      currentResizeHandle = null;
      try { handle.releasePointerCapture(e.pointerId); } catch (_) {}

      if (selectedShape && initShapeGeom) {
        const oldGeom = initShapeGeom;
        const newGeom = getShapeGeometry(selectedShape);
        const shape = selectedShape;
        if (JSON.stringify(oldGeom) !== JSON.stringify(newGeom)) {
          dfPushUndo({
            type: 'modify',
            element: shape,
            undo: () => {
              setShapeGeometry(shape, oldGeom);
              updateSelectionBox();
              if (selectedShape === shape && oldGeom.type === 'text-annotation') {
                const sv = shadow.getElementById('df-action-text-size-val');
                if (sv) sv.textContent = `${oldGeom.fontSize}`;
              }
            },
            redo: () => {
              setShapeGeometry(shape, newGeom);
              updateSelectionBox();
              if (selectedShape === shape && newGeom.type === 'text-annotation') {
                const sv = shadow.getElementById('df-action-text-size-val');
                if (sv) sv.textContent = `${newGeom.fontSize}`;
              }
            }
          });
          state.redoStack = [];
        }
      }
    });
  });

  // Interactive 360° Rotation Handle
  let isRotatingShape = false;
  let rotateStartAngle = 0;
  let rotateInitRotation = 0;
  let rotateCenterClientX = 0;
  let rotateCenterClientY = 0;
  let rotateInitGeom = null;

  if (rotateHandle) {
    const onRotatePointerMove = (e) => {
      if (!isRotatingShape || !selectedShape || !rotateInitGeom) return;
      const currentAngle = Math.atan2(e.clientY - rotateCenterClientY, e.clientX - rotateCenterClientX) * (180 / Math.PI);
      const angleDiff = currentAngle - rotateStartAngle;
      let newRot = Math.round((rotateInitRotation + angleDiff) % 360);
      if (newRot < 0) newRot += 360;

      // Hold Shift for 15° snapping, or magnetic snapping near primary axes (0, 90, 180, 270)
      if (e.shiftKey) {
        newRot = Math.round(newRot / 15) * 15 % 360;
      } else {
        [0, 90, 180, 270, 360].forEach(snap => {
          if (Math.abs(newRot - (snap % 360)) < 3.5) {
            newRot = snap % 360;
          }
        });
      }

      const updatedGeom = { ...rotateInitGeom, rotation: newRot };
      setShapeGeometry(selectedShape, updatedGeom);
      updateSelectionBox();
    };

    const finishRotation = (e) => {
      if (!isRotatingShape) return;
      isRotatingShape = false;
      rotateHandle.classList.remove('rotating');
      try { rotateHandle.releasePointerCapture(e.pointerId); } catch (_) {}
      window.removeEventListener('pointermove', onRotatePointerMove);
      window.removeEventListener('pointerup', finishRotation);
      window.removeEventListener('pointercancel', finishRotation);

      if (selectedShape && rotateInitGeom) {
        const oldGeom = rotateInitGeom;
        const newGeom = getShapeGeometry(selectedShape);
        const shape = selectedShape;
        if (oldGeom.rotation !== newGeom.rotation) {
          dfPushUndo({
            type: 'modify',
            element: shape,
            undo: () => {
              setShapeGeometry(shape, oldGeom);
              updateSelectionBox();
            },
            redo: () => {
              setShapeGeometry(shape, newGeom);
              updateSelectionBox();
            }
          });
          state.redoStack = [];
          showToast(`Rotated: ${newGeom.rotation || 0}°`);
        }
      }
    };

    rotateHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!selectedShape) return;
      const isText = selectedShape.classList && selectedShape.classList.contains('df-annotation-text');
      if (!isText) return;

      isRotatingShape = true;
      rotateHandle.classList.add('rotating');
      try { rotateHandle.setPointerCapture(e.pointerId); } catch (_) {}

      rotateInitGeom = getShapeGeometry(selectedShape);
      rotateInitRotation = rotateInitGeom.rotation || 0;

      const svgEl = selectedShape.closest('svg');
      const svgRect = svgEl ? svgEl.getBoundingClientRect() : { left: 0, top: 0 };
      rotateCenterClientX = svgRect.left + rotateInitGeom.boxX + rotateInitGeom.boxW / 2;
      rotateCenterClientY = svgRect.top + rotateInitGeom.boxY + rotateInitGeom.boxH / 2;

      rotateStartAngle = Math.atan2(e.clientY - rotateCenterClientY, e.clientX - rotateCenterClientX) * (180 / Math.PI);

      window.addEventListener('pointermove', onRotatePointerMove);
      window.addEventListener('pointerup', finishRotation);
      window.addEventListener('pointercancel', finishRotation);
    });

    rotateHandle.addEventListener('pointermove', onRotatePointerMove);
    rotateHandle.addEventListener('pointerup', finishRotation);
    rotateHandle.addEventListener('pointercancel', finishRotation);

    rotateHandle.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!selectedShape) return;
      const geom = getShapeGeometry(selectedShape);
      if (!geom || geom.type !== 'text-annotation') return;
      if (!geom.rotation) return;

      const oldGeom = { ...geom };
      const updatedGeom = { ...geom, rotation: 0 };
      setShapeGeometry(selectedShape, updatedGeom);
      updateSelectionBox();

      dfPushUndo({
        type: 'modify',
        element: selectedShape,
        undo: () => { setShapeGeometry(selectedShape, oldGeom); updateSelectionBox(); },
        redo: () => { setShapeGeometry(selectedShape, updatedGeom); updateSelectionBox(); }
      });
      state.redoStack = [];
      showToast('Rotation reset to 0°');
    });
  }

  // Smart Curve Handles Interaction (Bend Control Point + Endpoints P0 & P1)
  let isBendingCurve = false;
  let isMovingCurveP0 = false;
  let isMovingCurveP1 = false;
  let isMovingPolyVertex = false;
  let activePolyVertexIdx = null;

  if (curveBendHandle) {
    const startBendingCurve = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!selectedShape) return;
      const geom = getShapeGeometry(selectedShape);
      if (!geom || geom.type !== 'curve') return;

      isBendingCurve = true;
      try {
        const captureTarget = (e.target && typeof e.target.setPointerCapture === 'function') ? e.target : curveBendHandle;
        captureTarget.setPointerCapture(e.pointerId);
      } catch (_) {}
      shapeContainer = getElementContainer(selectedShape);
      initShapeGeom = geom;
    };

    curveBendHandle.addEventListener('pointerdown', startBendingCurve);
    if (curveGuideHit) {
      curveGuideHit.addEventListener('pointerdown', startBendingCurve);
      curveGuideHit.addEventListener('pointermove', (e) => {
        if (!isBendingCurve || !selectedShape || !initShapeGeom || initShapeGeom.type !== 'curve') return;
        const currentLocal = getTargetCoords(e, shapeContainer);
        const newGeom = {
          ...initShapeGeom,
          cx: currentLocal.x,
          cy: currentLocal.y
        };
        setShapeGeometry(selectedShape, newGeom);
        updateSelectionBox();
      });
      curveGuideHit.addEventListener('pointerup', (e) => {
        if (!isBendingCurve) return;
        isBendingCurve = false;
        lastShapeSelectTime = Date.now();
        const sp = getCurrentScrollPos(selectedShape);
        selectScrollY = sp.y;
        selectScrollX = sp.x;
        try { e.target.releasePointerCapture(e.pointerId); } catch (_) {}
        if (selectedShape && initShapeGeom) {
          const oldGeom = initShapeGeom;
          const newGeom = getShapeGeometry(selectedShape);
          const shape = selectedShape;
          if (JSON.stringify(oldGeom) !== JSON.stringify(newGeom)) {
            dfPushUndo({
              type: 'modify',
              element: shape,
              undo: () => { setShapeGeometry(shape, oldGeom); updateSelectionBox(); },
              redo: () => { setShapeGeometry(shape, newGeom); updateSelectionBox(); }
            });
            state.redoStack = [];
          }
        }
      });
    }

    curveBendHandle.addEventListener('pointermove', (e) => {
      if (!isBendingCurve || !selectedShape || !initShapeGeom || initShapeGeom.type !== 'curve') return;
      const currentLocal = getTargetCoords(e, shapeContainer);
      const newGeom = {
        ...initShapeGeom,
        cx: currentLocal.x,
        cy: currentLocal.y
      };
      setShapeGeometry(selectedShape, newGeom);
      updateSelectionBox();
    });

    curveBendHandle.addEventListener('pointerup', (e) => {
      if (!isBendingCurve) return;
      isBendingCurve = false;
      lastShapeSelectTime = Date.now();
      const sp = getCurrentScrollPos(selectedShape);
      selectScrollY = sp.y;
      selectScrollX = sp.x;
      try { curveBendHandle.releasePointerCapture(e.pointerId); } catch (_) {}

      if (selectedShape && initShapeGeom) {
        const oldGeom = initShapeGeom;
        const newGeom = getShapeGeometry(selectedShape);
        const shape = selectedShape;
        if (JSON.stringify(oldGeom) !== JSON.stringify(newGeom)) {
          dfPushUndo({
            type: 'modify',
            element: shape,
            undo: () => { setShapeGeometry(shape, oldGeom); updateSelectionBox(); },
            redo: () => { setShapeGeometry(shape, newGeom); updateSelectionBox(); }
          });
          state.redoStack = [];
        }
      }
    });
  }

  if (curveP0Handle) {
    curveP0Handle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!selectedShape) return;
      const geom = getShapeGeometry(selectedShape);
      if (!geom || geom.type !== 'curve') return;

      isMovingCurveP0 = true;
      try { curveP0Handle.setPointerCapture(e.pointerId); } catch (_) {}
      shapeContainer = getElementContainer(selectedShape);
      initShapeGeom = geom;
    });

    curveP0Handle.addEventListener('pointermove', (e) => {
      if (!isMovingCurveP0 || !selectedShape || !initShapeGeom || initShapeGeom.type !== 'curve') return;
      const currentLocal = getTargetCoords(e, shapeContainer);
      const newGeom = {
        ...initShapeGeom,
        x0: currentLocal.x,
        y0: currentLocal.y
      };
      setShapeGeometry(selectedShape, newGeom);
      updateSelectionBox();
    });

    curveP0Handle.addEventListener('pointerup', (e) => {
      if (!isMovingCurveP0) return;
      isMovingCurveP0 = false;
      lastShapeSelectTime = Date.now();
      const sp = getCurrentScrollPos(selectedShape);
      selectScrollY = sp.y;
      selectScrollX = sp.x;
      try { curveP0Handle.releasePointerCapture(e.pointerId); } catch (_) {}

      if (selectedShape && initShapeGeom) {
        const oldGeom = initShapeGeom;
        const newGeom = getShapeGeometry(selectedShape);
        const shape = selectedShape;
        if (JSON.stringify(oldGeom) !== JSON.stringify(newGeom)) {
          dfPushUndo({
            type: 'modify',
            element: shape,
            undo: () => { setShapeGeometry(shape, oldGeom); updateSelectionBox(); },
            redo: () => { setShapeGeometry(shape, newGeom); updateSelectionBox(); }
          });
          state.redoStack = [];
        }
      }
    });
  }

  if (curveP1Handle) {
    curveP1Handle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (!selectedShape) return;
      const geom = getShapeGeometry(selectedShape);
      if (!geom || geom.type !== 'curve') return;

      isMovingCurveP1 = true;
      try { curveP1Handle.setPointerCapture(e.pointerId); } catch (_) {}
      shapeContainer = getElementContainer(selectedShape);
      initShapeGeom = geom;
    });

    curveP1Handle.addEventListener('pointermove', (e) => {
      if (!isMovingCurveP1 || !selectedShape || !initShapeGeom || initShapeGeom.type !== 'curve') return;
      const currentLocal = getTargetCoords(e, shapeContainer);
      const newGeom = {
        ...initShapeGeom,
        x1: currentLocal.x,
        y1: currentLocal.y
      };
      setShapeGeometry(selectedShape, newGeom);
      updateSelectionBox();
    });

    curveP1Handle.addEventListener('pointerup', (e) => {
      if (!isMovingCurveP1) return;
      isMovingCurveP1 = false;
      lastShapeSelectTime = Date.now();
      const sp = getCurrentScrollPos(selectedShape);
      selectScrollY = sp.y;
      selectScrollX = sp.x;
      try { curveP1Handle.releasePointerCapture(e.pointerId); } catch (_) {}

      if (selectedShape && initShapeGeom) {
        const oldGeom = initShapeGeom;
        const newGeom = getShapeGeometry(selectedShape);
        const shape = selectedShape;
        if (JSON.stringify(oldGeom) !== JSON.stringify(newGeom)) {
          dfPushUndo({
            type: 'modify',
            element: shape,
            undo: () => { setShapeGeometry(shape, oldGeom); updateSelectionBox(); },
            redo: () => { setShapeGeometry(shape, newGeom); updateSelectionBox(); }
          });
          state.redoStack = [];
        }
      }
    });
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function distToQuadBezier(px, py, x0, y0, cx, cy, x1, y1) {
    let minDist = Infinity;
    let prevX = x0;
    let prevY = y0;
    const steps = 16;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const inv = 1 - t;
      const curX = inv * inv * x0 + 2 * inv * t * cx + t * t * x1;
      const curY = inv * inv * y0 + 2 * inv * t * cy + t * t * y1;
      const d = distToSegment(px, py, prevX, prevY, curX, curY);
      if (d < minDist) minDist = d;
      prevX = curX;
      prevY = curY;
    }
    return minDist;
  }

  // Hit-testing to select existing shapes (only selectable geometric shapes & text notes — never freehand <path> strokes)
  function findDrawnElementAtClientPoint(clientX, clientY) {
    const layers = getActiveSvgLayers();
    for (let l = layers.length - 1; l >= 0; l--) {
      const layer = layers[l];
      const target = getDrawingTarget(layer);
      const children = target.children;
      if (!children || children.length === 0) continue;

      const container = (layer.id === 'drawflow-svg-layer') ? null : layer.parentElement;
      let localCoords = null;

      // Selectable geometric shapes (lines, arrows, curves, rects, ellipses, polygons, text notes)
      for (let i = children.length - 1; i >= 0; i--) {
        const el = children[i];
        const tag = el.tagName.toLowerCase();
        if (tag === 'path' && el.getAttribute('data-shape') !== 'curve') continue; // Freehand strokes are not selectable shapes; never block clicks beneath them!
        if (el.style && el.style.display === 'none') continue;
        if (el.classList && (el.classList.contains('df-vanishing-stroke') || el.classList.contains('df-star-marker') || el.classList.contains('df-star-trail-group') || el.classList.contains('df-stamp-item') || el.classList.contains('df-stamp-trail-group'))) continue;

        if (!localCoords) {
          localCoords = getTargetCoords({ clientX, clientY }, container);
        }

        // Quadratic Curves: mathematically accurate bezier distance
        if (tag === 'path' && el.getAttribute('data-shape') === 'curve') {
          const geom = getShapeGeometry(el);
          if (geom) {
            const hitDist = distToQuadBezier(localCoords.x, localCoords.y, geom.x0, geom.y0, geom.cx, geom.cy, geom.x1, geom.y1);
            const strokeW = parseFloat(el.getAttribute('stroke-width')) || 4;
            if (hitDist <= Math.max(16, strokeW + 10)) {
              return el;
            }
          }
          continue;
        }

        // Lines and Arrows: mathematically accurate segment distance
        if (tag === 'line' || (tag === 'g' && el.querySelector?.('line'))) {
          const geom = getShapeGeometry(el);
          if (geom && (geom.type === 'line' || geom.type === 'arrow' || geom.type === 'double-arrow')) {
            const hitDist = distToSegment(localCoords.x, localCoords.y, geom.x1, geom.y1, geom.x2, geom.y2);
            const strokeW = parseFloat(el.getAttribute('stroke-width')) || 4;
            if (hitDist <= Math.max(16, strokeW + 10)) {
              return el;
            }
          } else {
            const rect = el.getBoundingClientRect();
            const pad = 12;
            if (clientX >= rect.left - pad && clientX <= rect.right + pad &&
                clientY >= rect.top - pad && clientY <= rect.bottom + pad) {
              return el;
            }
          }
          continue;
        }

        // Text Annotations: data-box hit-testing with generous padding, 360° rotation support & client rect fallback
        if (el.classList && el.classList.contains('df-annotation-text')) {
          const rect = el.getBoundingClientRect();
          const pad = 12;
          if (rect && rect.width > 0 &&
              clientX >= rect.left - pad && clientX <= rect.right + pad &&
              clientY >= rect.top - pad && clientY <= rect.bottom + pad) {
            return el;
          }

          const bx = parseFloat(el.getAttribute('data-box-x'));
          const by = parseFloat(el.getAttribute('data-box-y'));
          const bw = parseFloat(el.getAttribute('data-box-w'));
          const bh = parseFloat(el.getAttribute('data-box-h'));
          if (!isNaN(bx) && !isNaN(by) && !isNaN(bw) && !isNaN(bh)) {
            let px = localCoords.x;
            let py = localCoords.y;
            const rot = parseFloat(el.getAttribute('data-rotation')) || 0;
            if (rot) {
              const cx = bx + bw / 2;
              const cy = by + bh / 2;
              const rad = -rot * Math.PI / 180;
              const cos = Math.cos(rad);
              const sin = Math.sin(rad);
              const dx = px - cx;
              const dy = py - cy;
              px = cx + dx * cos - dy * sin;
              py = cy + dx * sin + dy * cos;
            }
            if (px >= bx - 10 && px <= bx + bw + 10 &&
                py >= by - 10 && py <= by + bh + 10) {
              return el;
            }
          }
          continue;
        }

        // Polygons (Custom Freeform or Regular): Mathematically Exact Edge & Ray-Casting Interior Hit Testing
        if (tag === 'polygon') {
          const geom = getShapeGeometry(el);
          let pts = (geom && geom.customPoints && geom.customPoints.length) ? geom.customPoints : null;
          if (!pts || !pts.length) {
            const rawPts = el.getAttribute('points');
            if (rawPts) {
              pts = rawPts.trim().split(/\s+/).map(pair => {
                const [px, py] = pair.split(',').map(Number);
                return { x: px, y: py };
              }).filter(p => !isNaN(p.x) && !isNaN(p.y));
            }
          }

          if (pts && pts.length >= 3) {
            // 1. Check distance to every polygon edge (boundary stroke)
            let minEdgeDist = Infinity;
            for (let k = 0; k < pts.length; k++) {
              const p1 = pts[k];
              const p2 = pts[(k + 1) % pts.length];
              const d = distToSegment(localCoords.x, localCoords.y, p1.x, p1.y, p2.x, p2.y);
              if (d < minEdgeDist) minEdgeDist = d;
            }
            const strokeW = parseFloat(el.getAttribute('stroke-width')) || 4;
            const hitThreshold = Math.max(16, strokeW + 12);
            if (minEdgeDist <= hitThreshold) {
              return el;
            }

            // 2. If polygon has a fill, check interior with Ray-Casting point-in-polygon
            const fillAttr = el.getAttribute('fill');
            const isFilled = fillAttr && fillAttr !== 'none';
            if (isFilled) {
              let inside = false;
              for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
                const xi = pts[i].x, yi = pts[i].y;
                const xj = pts[j].x, yj = pts[j].y;
                const intersect = ((yi > localCoords.y) !== (yj > localCoords.y)) &&
                  (localCoords.x < (xj - xi) * (localCoords.y - yi) / (yj - yi) + xi);
                if (intersect) inside = !inside;
              }
              if (inside) {
                return el;
              }
            }
          } else {
            const rect = el.getBoundingClientRect();
            if (clientX >= rect.left - 10 && clientX <= rect.right + 10 &&
                clientY >= rect.top - 10 && clientY <= rect.bottom + 10) {
              return el;
            }
          }
          continue;
        }

        // Rectangles, Ellipses, Text
        const rect = el.getBoundingClientRect();
        const pad = 10;
        if (
          clientX >= rect.left - pad &&
          clientX <= rect.right + pad &&
          clientY >= rect.top - pad &&
          clientY <= rect.bottom + pad
        ) {
          const fillAttr = el.getAttribute('fill');
          const isUnfilled = !fillAttr || fillAttr === 'none';
          if (isUnfilled && rect.width > 56 && rect.height > 56) {
            const borderBand = Math.max(18, (parseFloat(el.getAttribute('stroke-width')) || 4) + 12);
            const inHollowCenter = (
              clientX > rect.left + borderBand &&
              clientX < rect.right - borderBand &&
              clientY > rect.top + borderBand &&
              clientY < rect.bottom - borderBand
            );
            if (inHollowCenter && typeof isClickableControlElement === 'function' && isClickableControlElement(null, clientX, clientY)) {
              continue;
            }
          }
          return el;
        }
      }
    }
    return null;
  }

  // Instant Deselect on intentional page scroll or wheel gesture
  window.addEventListener('scroll', () => {
    if (!checkValidOrCleanup() || !selectedShape) return;
    if (isMovingShape || isResizingShape) return;

    // Grace period: ignore micro-shifts right after drawing / selecting
    if (Date.now() - lastShapeSelectTime < 600) {
      updateSelectionBox();
      return;
    }

    // Only deselect if there is actual, noticeable page/container scroll delta (> 10px)
    const curScroll = getCurrentScrollPos(selectedShape);
    const dy = Math.abs(curScroll.y - selectScrollY);
    const dx = Math.abs(curScroll.x - selectScrollX);
    if (dy > 10 || dx > 10) {
      deselectShape();
    } else {
      updateSelectionBox();
    }
  }, { passive: true, capture: true, signal: instanceSignal });

  window.addEventListener('wheel', (e) => {
    if (!checkValidOrCleanup() || !selectedShape) return;
    if (isMovingShape || isResizingShape) return;

    // Grace period: ignore trackpad momentum wheel events right after drag release
    if (Date.now() - lastShapeSelectTime < 600) return;

    // If mouse wheel is inside the action bar or popovers, allow it
    if (isClickInsideSelectedShapeControls(e)) return;

    // Do NOT deselect if any font, color, or fill popover is open
    const isPopoverOpen = (actionFontPopover && actionFontPopover.style.display !== 'none') ||
                          (actionColorPopover && actionColorPopover.style.display !== 'none') ||
                          (actionFillPopover && actionFillPopover.style.display !== 'none');
    if (isPopoverOpen) return;

    // If intentional trackpad/mouse wheel gesture (> 10px delta), deselect
    if (Math.abs(e.deltaY) > 10 || Math.abs(e.deltaX) > 10) {
      deselectShape();
    }
  }, { passive: true, capture: true, signal: instanceSignal });

  window.addEventListener('resize', () => {
    if (!checkValidOrCleanup()) return;
    if (selectedShape) updateSelectionBox();
  }, { passive: true, signal: instanceSignal });

  // Ultra-Clean Apple-Style Color Studio: 12 Signature Presets + 4 Recent Custom Colors (4x4 Grid)
  const PRESET_COLORS = [
    { name: 'Sun Yellow', hex: '#FFE600' },
    { name: 'Vibrant Red', hex: '#FF3B30' },
    { name: 'Neon Green', hex: '#34C759' },
    { name: 'Apple Blue', hex: '#007AFF' },
    { name: 'Electric Cyan', hex: '#00D2FF' },
    { name: 'Sunset Orange', hex: '#FF9500' },
    { name: 'Royal Purple', hex: '#AF52DE' },
    { name: 'Hot Pink', hex: '#FF2D55' },
    { name: 'Soft Coral', hex: '#FF6B6B' },
    { name: 'Mint Teal', hex: '#30B0C7' },
    { name: 'Rose Pink', hex: '#FF69B4' },
    { name: 'Deep Indigo', hex: '#5856D6' }
  ];

  // The 4th line (last line) dynamically holds the last 4 custom colors chosen by user
  let recentCustomColors = ['#FFFFFF', '#8E8E93', '#1C1C1E', '#A2845E'];

  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['df_recent_colors'], (res) => {
        if (res && Array.isArray(res.df_recent_colors) && res.df_recent_colors.length > 0) {
          recentCustomColors = res.df_recent_colors.slice(0, 4);
          renderColorStudioGrid();
        }
      });
    }
  } catch (_) {}

  function renderColorStudioGrid() {
    const colorGridContainer = shadow.getElementById('df-color-grid');
    if (!colorGridContainer) return;
    colorGridContainer.innerHTML = '';

    const cur = (state.color || '#FFE600').toLowerCase();

    // Rows 1-3: 12 Core Presets
    PRESET_COLORS.forEach(item => {
      const dot = document.createElement('button');
      dot.className = 'df-color-dot' + (item.hex.toLowerCase() === cur ? ' selected' : '');
      dot.style.setProperty('--df-dot-col', item.hex);
      dot.setAttribute('data-color', item.hex);
      applySwatchContrastClass(dot, item.hex);
      dot.setAttribute('data-tip', item.name);
      dot.title = item.name;
      dot.type = 'button';
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        setColor(item.hex, false);
      });
      colorGridContainer.appendChild(dot);
    });

    // Row 4: Last 4 Custom Colors chosen by user
    recentCustomColors.slice(0, 4).forEach((hex, idx) => {
      const dot = document.createElement('button');
      dot.className = 'df-color-dot df-dot-recent' + (hex.toLowerCase() === cur ? ' selected' : '');
      dot.style.setProperty('--df-dot-col', hex);
      dot.setAttribute('data-color', hex);
      applySwatchContrastClass(dot, hex);
      dot.setAttribute('data-tip', `Custom ${idx + 1}: ${hex}`);
      dot.title = `Custom: ${hex}`;
      dot.type = 'button';
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        setColor(hex, false);
      });
      colorGridContainer.appendChild(dot);
    });
  }

  renderColorStudioGrid();

  function hslToHex(h, s, l) {
    s /= 100;
    l /= 100;
    const a = s * Math.min(l, 1 - l);
    const f = n => {
      const k = (n + h / 30) % 12;
      const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
      return Math.round(255 * color).toString(16).padStart(2, '0');
    };
    return ('#' + f(0) + f(8) + f(4)).toUpperCase();
  }

  function hexToHsl(hex) {
    const fallbackH = (typeof customH === 'number' && !isNaN(customH)) ? customH : 54;
    if (!hex) return { h: fallbackH, s: 100, l: 50 };
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    if (hex.length !== 6) return { h: fallbackH, s: 100, l: 50 };
    const r = parseInt(hex.substring(0, 2), 16) / 255;
    const g = parseInt(hex.substring(2, 4), 16) / 255;
    const b = parseInt(hex.substring(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = fallbackH;
    let s = 0, l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h = Math.round(h * 60);
    }
    return { h, s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  let customH = 54, customS = 100, customL = 50;

  function updateCustomStudioUI(hex, updateHueSlider = false, updateHexField = true) {
    const liveSwatch = shadow.getElementById('df-custom-live-swatch');
    if (liveSwatch) {
      liveSwatch.style.backgroundColor = hex;
      liveSwatch.setAttribute('data-color', hex);
      applySwatchContrastClass(liveSwatch, hex);
    }

    const hexInp = shadow.getElementById('df-custom-hex-input');
    if (hexInp && updateHexField) {
      hexInp.value = hex.replace('#', '').toUpperCase();
    }

    const hueSl = shadow.getElementById('df-custom-hue-slider');
    if (hueSl && updateHueSlider) {
      hueSl.value = customH;
    }

    const shadeSl = shadow.getElementById('df-custom-shade-slider');
    if (shadeSl) {
      shadeSl.value = customL;
      const pureHueHex = hslToHex(customH, 100, 50);
      shadeSl.style.background = `linear-gradient(to right, #000000 0%, ${pureHueHex} 50%, #ffffff 100%)`;
    }

    const hueHint = shadow.getElementById('df-custom-hue-val');
    if (hueHint) hueHint.textContent = `${customH}°`;

    const shadeHint = shadow.getElementById('df-custom-shade-val');
    if (shadeHint) shadeHint.textContent = `${customL}%`;
  }

  function syncCustomStudioWithHex(hex, updateHexField = true) {
    if (!hex) return;
    const upper = hex.toUpperCase();
    if (upper === '#000000') {
      customL = 0;
      // Preserve customH!
    } else if (upper === '#FFFFFF') {
      customL = 100;
      // Preserve customH!
    } else {
      const hsl = hexToHsl(hex);
      customH = hsl.h;
      customS = hsl.s;
      customL = hsl.l;
    }
    const currentHex = (customL === 0) ? '#000000' : (customL === 100 ? '#FFFFFF' : hslToHex(customH, customS, customL));
    updateCustomStudioUI(currentHex, true, updateHexField);
  }

  function setColor(hex, isCustom = false) {
    if (!hex) return;
    state.color = hex;
    state.highlighterColor = hex;
    updateColorSwatch();

    if (isCustom) {
      const upper = hex.toUpperCase();
      recentCustomColors = [upper, ...recentCustomColors.filter(c => c.toUpperCase() !== upper)].slice(0, 4);
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.set({ df_recent_colors: recentCustomColors });
        }
      } catch (_) {}
      renderColorStudioGrid();
    } else {
      // Update active highlight on dots
      const cur = hex.toLowerCase();
      shadow.querySelectorAll('.df-color-dot').forEach(dot => {
        const c = (dot.getAttribute('data-color') || '').toLowerCase();
        dot.classList.toggle('selected', c === cur);
      });
    }

    // Sync Custom Studio Controls to this color
    syncCustomStudioWithHex(hex);

    const previewDot = shadow.getElementById('df-preview-dot');
    if (previewDot) previewDot.style.backgroundColor = hex;

    if (typeof updateHighlighterPreview === 'function') updateHighlighterPreview();
    if (typeof updateDrawPreview === 'function') updateDrawPreview();
    if (typeof updateShapesPreview === 'function') updateShapesPreview();
    if (state.active && typeof saveSessionState === 'function') saveSessionState();
  }

  // Available Shapes in Unified Shape Menu (10 core geometric shapes in clean 5x2 grid, 3x2 in fill mode)
  const SHAPE_DEFINITIONS = [
    { id: 'rect', name: 'Rectangle', key: 'R', icon: ICONS.rect },
    { id: 'rounded-rect', name: 'Rounded Box', key: 'U', icon: ICONS.roundedRect },
    { id: 'circle', name: 'Circle', key: 'C', icon: ICONS.circle },
    { id: 'triangle', name: 'Triangle', key: 'G', icon: ICONS.triangle },
    { id: 'diamond', name: 'Diamond', key: 'K', icon: ICONS.diamond },
    { id: 'polygon', name: 'Polygon', key: 'P', icon: ICONS.polygon },
    { id: 'line', name: 'Line', key: 'I', icon: ICONS.line },
    { id: 'arrow', name: 'Arrow', key: 'A', icon: ICONS.arrow },
    { id: 'double-arrow', name: 'Double Arrow', key: 'D', icon: ICONS.doubleArrow },
    { id: 'curve', name: 'Quadratic Curve', key: 'Q', icon: ICONS.curve }
  ];

  const SHAPE_TOOLS = SHAPE_DEFINITIONS.map(s => s.id);
  const NON_FILLABLE_SHAPES = ['arrow', 'double-arrow', 'line', 'curve'];
  function isShapeTool(tool) {
    return SHAPE_TOOLS.includes(tool);
  }

  function updateColorSwatch() {
    const col = state.color || '#FFE600';
    const chip = shadow.getElementById('df-color-active-chip');
    if (chip) {
      chip.style.background = col;
      chip.setAttribute('data-color', col);
      applySwatchContrastClass(chip, col);
    }
    const cb = shadow.getElementById('df-color-btn');
    if (cb) {
      cb.style.setProperty('--df-active-color', col);
    }
    const isLightTheme = state.theme === 'light';
    const lum = getHexLuminance(col);
    // Light theme me bhi true ink color dikhao (jaise dark theme + baki colours) —
    // bright yellow ko grey me mat badlo. Dark me near-black ab bhi light-grey taaki dikhe.
    let displayCol = col;
    if (!isLightTheme && lum < 0.20) {
      displayCol = '#E5E5EA';
    }
    const hlBtn = shadow.getElementById('df-highlighter-btn');
    if (hlBtn) {
      hlBtn.style.setProperty('--df-hl-color', displayCol);
    }
    const drawBtn = shadow.getElementById('df-draw-btn');
    if (drawBtn) {
      drawBtn.style.setProperty('--df-pen-color', displayCol);
    }
    const shapeBtn = shadow.getElementById('df-shape-btn');
    if (shapeBtn) {
      shapeBtn.style.setProperty('--df-shape-color', displayCol);
    }
    if (typeof updateShapesPreview === 'function') {
      updateShapesPreview();
    }
    if (state.laserTheme === 'sync') {
      updateLaserToolbarButton();
      if (typeof updateLaserPreview === 'function') updateLaserPreview();
    }

    // Sync Vanishing Pen Dynamic Neon Glow & Cursor to active color
    const neonProfile = getVanishingGlowProfile(col);
    document.documentElement.style.setProperty('--df-neon-color', neonProfile.color);
    document.documentElement.style.setProperty('--df-neon-glow-outer', neonProfile.outer);
    document.documentElement.style.setProperty('--df-neon-glow-ambient', neonProfile.ambient);
    document.documentElement.style.setProperty('--df-cur-vanishing', getVanishingCursorCss(col));
  }

  function getActiveLaserTheme() {
    if (state.laserTheme === 'sync') {
      const col = state.color || '#10b981';
      return { name: 'Toolbar Sync', color: col, glow: col, core: '#ffffff' };
    }
    return LASER_THEMES[state.laserTheme] || LASER_THEMES.emerald;
  }

  // Live Presenter Laser Toolbar Button Visual Sync
  function updateLaserToolbarButton() {
    const laserBtn = shadow.getElementById('df-laser-btn');
    const th = getActiveLaserTheme();
    const col = (th.color === 'sync') ? (state.color || '#10b981') : th.color;
    if (laserBtn) {
      laserBtn.style.setProperty('--df-laser-active-color', col);
    }
    const iconSpan = shadow.getElementById('df-laser-active-icon');
    if (iconSpan) {
      iconSpan.innerHTML = ICONS.laser;
    }
  }

  // --- REVIEW STAMPS & STICKERS MAPS & SYNC ---
  const stampActiveIconMap = {
    check: ICONS.stampCheck,
    cross: ICONS.stampCross,
    star: ICONS.stampStar,
    fire: ICONS.stampFire,
    heart: ICONS.stampHeart,
    target: ICONS.stampTarget,
    thumbsUp: ICONS.stampThumbsUp,
    thumbsDown: ICONS.stampThumbsDown,
    flag: ICONS.stampFlag,
    question: ICONS.stampQuestion,
    warning: ICONS.stampWarning,
    clown: ICONS.stampClown,
    lightbulb: ICONS.stampClown
  };

  const stampNameMap = {
    check: 'Checkmark',
    cross: 'Cross Mark',
    star: 'Star',
    fire: 'Fire',
    heart: 'Heart',
    target: 'Target',
    thumbsUp: 'Thumbs Up',
    thumbsDown: 'Thumbs Down',
    flag: 'Flag',
    question: 'Question',
    warning: 'Warning',
    clown: 'Clown',
    lightbulb: 'Clown'
  };

  function getReactionCursorCss(stampType = 'heart') {
    if (stampType === 'lightbulb') stampType = 'clown';
    const EMOJI_CURSOR_MAP = {
      fire: '🔥',
      target: '🎯',
      thumbsUp: '👍',
      thumbsDown: '👎',
      flag: '⛳️',
      question: '❓',
      warning: '⚠️',
      clown: '🤡'
    };
    let svg = '';
    if (stampType === 'check') {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none"><circle cx="15" cy="15" r="10.5" fill="#34C759" stroke="#ffffff" stroke-width="1.6"/><path d="M10.4 15.2L13.5 18.3L19.8 11.8" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    } else if (stampType === 'cross') {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none"><circle cx="15" cy="15" r="10.5" fill="#FF3B30" stroke="#ffffff" stroke-width="1.6"/><path d="M11.3 11.3L18.7 18.7M18.7 11.3L11.3 18.7" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    } else if (stampType === 'star') {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none"><path d="M15 3.5L18.4 10.6L26.2 11.7L20.5 17.2L21.9 25L15 21.3L8.1 25L9.5 17.2L3.8 11.7L11.6 10.6Z" fill="#FF9500" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    } else if (stampType === 'heart') {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30" fill="none"><path transform="translate(3, 3)" d="M12 21.35L10.55 20.03C5.4 15.36 2 12.28 2 8.5C2 5.42 4.42 3 7.5 3C9.24 3 10.91 3.81 12 5.09C13.09 3.81 14.76 3 16.5 3C19.58 3 22 5.42 22 8.5C22 12.28 18.6 15.36 13.45 20.04Z" fill="#FF2D55" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
    } else {
      const emoji = EMOJI_CURSOR_MAP[stampType] || '🔥';
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 30 30"><text x="15" y="16" text-anchor="middle" dominant-baseline="central" font-size="21" font-family="Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif">${emoji}</text></svg>`;
    }
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") 15 15, crosshair`;
  }

  function updateStampToolbarButton() {
    const iconEl = shadow.getElementById('df-stamp-active-icon');
    if (iconEl) {
      iconEl.innerHTML = ICONS.stampBadge;
    }
    const isStampActive = (state.tool === 'stamp' || state.tool === 'star');
    shadow.querySelectorAll('.df-stamp-dot-btn').forEach(btn => {
      btn.classList.toggle('active-stamp', isStampActive && btn.getAttribute('data-stamp') === state.stampType);
    });
    const activeType = (state.tool === 'star') ? 'star' : (state.stampType || 'heart');
    document.documentElement.style.setProperty('--df-cur-star', getReactionCursorCss(activeType));
  }

  function setStampType(type) {
    state.stampType = type;
    if (state.tool !== 'stamp') {
      setTool('stamp');
    }
    updateStampToolbarButton();
  }

  function setStampSize(size) {
    state.stampSize = size;
    state.stampSizePx = (size === 'S') ? 22 : ((size === 'L') ? 48 : 34);
    shadow.querySelectorAll('.df-stamp-size-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-size') === size);
    });
  }

  function updateDrawToolbarButton() {
    const drawBtn = shadow.getElementById('df-draw-btn');
    const drawActiveIcon = shadow.getElementById('df-draw-active-icon');
    const drawOptPen = shadow.getElementById('df-draw-opt-pen');
    const drawOptVanishing = shadow.getElementById('df-draw-opt-vanishing');
    const isVanishing = (state.drawSubTool === 'vanishing');
    const isDrawToolActive = (state.tool === 'pen' || state.tool === 'vanishing');

    if (drawBtn) {
      drawBtn.classList.toggle('active', isDrawToolActive);
      drawBtn.classList.toggle('df-mode-vanishing', isVanishing);
      drawBtn.setAttribute('data-tool', isVanishing ? 'vanishing' : 'pen');
      drawBtn.setAttribute('data-tip', isVanishing ? 'Vanishing Pen' : 'Draw Pen');
      const textSpan = drawBtn.querySelector('.df-draw-text');
      if (textSpan) {
        textSpan.textContent = isVanishing ? 'Vanish' : 'Draw';
      }
    }
    if (drawActiveIcon) {
      drawActiveIcon.innerHTML = isVanishing ? ICONS.vanishing : ICONS.pen;
    }
    if (drawOptPen) drawOptPen.classList.toggle('active', !isVanishing);
    if (drawOptVanishing) drawOptVanishing.classList.toggle('active', isVanishing);
  }

  let isSyncingToolFromDom = false;

  // Set Active Tool
  function setTool(toolName) {
    if (isDrawing) {
      isDrawing = false;
      currentElement = null;
    }
    if (typeof cancelFreeformPolygon === 'function' && freeformPolyState && freeformPolyState.active && toolName !== 'polygon') {
      cancelFreeformPolygon();
    }
    isSlashingStars = false;
    state.tool = toolName;
    try {
      document.documentElement.setAttribute('data-df-tool', toolName);
      if (!isSyncingToolFromDom) {
        document.dispatchEvent(new CustomEvent('__DRAWFLOW_TOOL_SYNC__', {
          detail: { tool: toolName, instanceId: INSTANCE_ID }
        }));
      }
    } catch (_) {}
    if (isShapeTool(toolName)) {
      state.currentShapeTool = toolName;
      if (NON_FILLABLE_SHAPES.includes(toolName) && state.fillShape) {
        state.fillShape = false;
        const ft = shadow.getElementById('df-fill-toggle');
        if (ft) ft.checked = false;
      }
    }
    if (toolName === 'pen' || toolName === 'vanishing') {
      state.drawSubTool = toolName;
    } else if (toolName !== 'cursor') {
      state.drawSubTool = 'pen';
      const drawBtn = shadow.getElementById('df-draw-btn');
      if (drawBtn) {
        drawBtn.classList.remove('df-mode-vanishing');
      }
    }
    updateColorSwatch();
    if (toolName !== 'pen' && toolName !== 'vanishing') {
      shadow.getElementById('df-draw-popout')?.classList.remove('open');
      shadow.getElementById('df-draw-picker-wrapper')?.classList.remove('open');
    }
    if (toolName !== 'highlighter') {
      shadow.getElementById('df-highlighter-popout')?.classList.remove('open');
      shadow.getElementById('df-highlighter-picker-wrapper')?.classList.remove('open');
    }
    if (!isShapeTool(toolName)) {
      shadow.getElementById('df-shapes-popout')?.classList.remove('open');
      shadow.getElementById('df-shape-picker-wrapper')?.classList.remove('open');
    }
    if (toolName !== 'stamp' && toolName !== 'star') {
      shadow.getElementById('df-stamp-popout')?.classList.remove('open');
      shadow.getElementById('df-stamp-picker-wrapper')?.classList.remove('open');
    }
    if (toolName !== 'laser') {
      shadow.getElementById('df-laser-popout')?.classList.remove('open');
      shadow.getElementById('df-laser-picker-wrapper')?.classList.remove('open');
      shadow.getElementById('df-spotlight-popout')?.classList.remove('open');
      shadow.getElementById('df-spotlight-picker-wrapper')?.classList.remove('open');
      laserHoverPos = null;
      laserRibbonPoints = [];
      laserSparks = [];
      laserShockwaves = [];
      if (laserCtx && laserCanvas) {
        laserCtx.clearRect(0, 0, laserCanvas.width, laserCanvas.height);
      }
      if (laserAnimId) {
        cancelAnimationFrame(laserAnimId);
        laserAnimId = null;
      }
    }

    // Toggle active state on standard tool buttons
    shadow.querySelectorAll('[data-tool]').forEach(btn => {
      // In cursor mode, NO tool button is selected (clean idle toolbar)
      btn.classList.toggle('active', toolName !== 'cursor' && btn.getAttribute('data-tool') === toolName);
    });

    const hlBtn = shadow.getElementById('df-highlighter-btn');
    if (hlBtn) {
      hlBtn.classList.toggle('active', toolName === 'highlighter');
    }

    // Toggle active state and icon on Review Stamps button
    const stampBtn = shadow.getElementById('df-stamp-btn');
    if (stampBtn) {
      stampBtn.classList.toggle('active', toolName === 'stamp' || toolName === 'star');
    }
    if (typeof updateStampToolbarButton === 'function') {
      updateStampToolbarButton();
    }

    // Toggle active state, sub-tool icon and persistent label on Draw button (Pen or Vanishing Pen)
    updateDrawToolbarButton();

    // Toggle active state and icon on Unified Shape button
    const shapeBtn = shadow.getElementById('df-shape-btn');
    if (shapeBtn) {
      shapeBtn.classList.toggle('active', isShapeTool(toolName));
    }
    const shapeActiveIcon = shadow.getElementById('df-shape-active-icon');
    if (shapeActiveIcon) {
      shapeActiveIcon.innerHTML = ICONS.shapes;
    }
    if (isShapeTool(toolName) && typeof updateShapesPreview === 'function') {
      updateShapesPreview();
    }

    // Update active highlight in Shapes popout grid
    shadow.querySelectorAll('.df-shape-icon-btn').forEach(card => {
      card.classList.toggle('active-shape', card.getAttribute('data-shape-id') === state.currentShapeTool);
    });

    document.documentElement.style.cursor = '';
    document.documentElement.classList.remove('df-draw-active', 'df-draw-eraser', 'df-draw-text', 'df-draw-vanishing', 'df-draw-highlighter', 'df-draw-star', 'df-draw-laser', 'df-over-clickable');
    if (toolName === 'eraser') {
      document.documentElement.classList.add('df-draw-eraser');
    } else if (toolName === 'text') {
      document.documentElement.classList.add('df-draw-text');
    } else if (toolName === 'vanishing') {
      document.documentElement.classList.add('df-draw-vanishing');
      document.documentElement.style.setProperty('--df-cur-vanishing', getVanishingCursorCss(state.color || '#FFE600'));
    } else if (toolName === 'highlighter') {
      document.documentElement.classList.add('df-draw-highlighter');
    } else if (toolName === 'star' || toolName === 'stamp') {
      document.documentElement.classList.add('df-draw-star');
    } else if (toolName === 'laser') {
      document.documentElement.classList.add('df-draw-laser');
      ensureLaserCanvas();
      startLaserLoop();
      updateLaserToolbarButton();
    } else if (toolName !== 'cursor') {
      document.documentElement.classList.add('df-draw-active');
    }

    updateAllLayersClass();

    if (typeof updateLayerInteractivity === 'function') {
      updateLayerInteractivity(lastClientX, lastClientY);
    }

    if (typeof updateDrawPreview === 'function') {
      updateDrawPreview();
    }

    if (toolName === 'highlighter') {
      if (!state.highlighterMode) {
        state.highlighterMode = 'freehand';
      }
      if (typeof updateHighlighterPreview === 'function') {
        updateHighlighterPreview();
      }
    }

    if (state.active && typeof saveSessionState === 'function') {
      saveSessionState();
      try {
        if (chrome?.runtime?.id) {
          chrome.runtime.sendMessage({
            type: 'DRAWFLOW_STATUS_CHANGED',
            active: true,
            theme: state.theme,
            tool: state.tool,
            ...(typeof getToolbarGeometry === 'function' ? getToolbarGeometry() : {})
          });
        }
      } catch (_) {}
    }
  }

  document.addEventListener('__DRAWFLOW_TOOL_SYNC__', (e) => {
    try {
      const detail = e?.detail;
      if (!detail || detail.instanceId === INSTANCE_ID || !detail.tool) return;
      if (state.active && state.tool !== detail.tool) {
        isSyncingToolFromDom = true;
        setTool(detail.tool);
        isSyncingToolFromDom = false;
      }
    } catch (_) {
      isSyncingToolFromDom = false;
    }
  }, { signal: instanceSignal });

  // Core Controls Elements Binding
  const colorBtn = shadow.getElementById('df-color-btn');
  const popout = shadow.getElementById('df-popout');
  const shapeBtn = shadow.getElementById('df-shape-btn');
  const shapesPopout = shadow.getElementById('df-shapes-popout');
  const shapesGrid = shadow.getElementById('df-shapes-grid');
  const highlighterPopout = shadow.getElementById('df-highlighter-popout');
  const laserPopout = shadow.getElementById('df-laser-popout');

  // Unified Popout Management System
  const ALL_STUDIO_POPOUTS = [
    { popId: 'df-stamp-popout', wrapId: 'df-stamp-picker-wrapper', triggerId: 'df-stamp-chevron-trigger' },
    { popId: 'df-popout', wrapId: 'df-color-picker-wrapper', btnId: 'df-color-btn', triggerId: 'df-color-chevron-trigger' },
    { popId: 'df-draw-popout', wrapId: 'df-draw-picker-wrapper', triggerId: 'df-draw-chevron-trigger' },
    { popId: 'df-highlighter-popout', wrapId: 'df-highlighter-picker-wrapper', triggerId: 'df-highlighter-chevron-trigger' },
    { popId: 'df-shapes-popout', wrapId: 'df-shape-picker-wrapper', triggerId: 'df-shape-chevron-trigger' },
    { popId: 'df-laser-popout', wrapId: 'df-laser-picker-wrapper', triggerId: 'df-laser-chevron-trigger' },
    { popId: 'df-spotlight-popout', wrapId: 'df-spotlight-picker-wrapper', triggerId: 'df-spotlight-chevron-trigger' }
  ];

  function closeAllPopouts(exceptId = null) {
    let closedAny = false;
    ALL_STUDIO_POPOUTS.forEach(({ popId, wrapId, btnId }) => {
      if (exceptId && (popId === exceptId || wrapId === exceptId)) return;
      const p = shadow.getElementById(popId);
      const w = wrapId ? shadow.getElementById(wrapId) : null;
      const b = btnId ? shadow.getElementById(btnId) : null;
      if (p && p.classList.contains('open')) {
        p.classList.remove('open');
        closedAny = true;
      }
      if (w && w.classList.contains('open')) {
        w.classList.remove('open');
        closedAny = true;
      }
      if (b && b.classList.contains('active')) {
        b.classList.remove('active');
      }
    });
    return closedAny;
  }

  function getOpenPopout() {
    return shadow.querySelector('.df-popout.open, #df-draw-popout.open, #df-highlighter-popout.open, #df-shapes-popout.open, #df-stamp-popout.open, #df-laser-popout.open, #df-spotlight-popout.open');
  }

  function getOpenPopoutConfig() {
    for (const cfg of ALL_STUDIO_POPOUTS) {
      const p = shadow.getElementById(cfg.popId);
      if (p && p.classList.contains('open')) {
        return cfg;
      }
    }
    return null;
  }

  // Toggle or Set Tool:
  // If the clicked tool is ALREADY active, disable it and revert to normal cursor!
  function toggleOrSetTool(toolName) {
    if (state.tool === toolName || (isShapeTool(toolName) && isShapeTool(state.tool)) || (toolName === 'stamp' && (state.tool === 'stamp' || state.tool === 'star'))) {
      setTool('cursor');
    } else {
      setTool(toolName);
    }
  }

  setTool('cursor'); // Start inactive in normal cursor mode until launched
  updateLaserToolbarButton(); // Initialize laser button indicator & icon
  if (typeof updateHighlighterPreview === 'function') updateHighlighterPreview();
  if (typeof updateDrawPreview === 'function') updateDrawPreview();
  if (typeof updateShapesPreview === 'function') updateShapesPreview();
  if (typeof updateLaserPreview === 'function') updateLaserPreview();

  // Regular Tool Buttons Click (Main Button Body Click -> 1-Click Toggle Tool ON / OFF to cursor)
  shadow.querySelectorAll('[data-tool]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      // If click originated from the chevron trigger, let chevron listener handle it
      if (e.target && e.target.closest && e.target.closest('.df-chevron-trigger')) {
        return;
      }
      // Smart split-button detection: only if click is strictly inside the chevron element bounds
      const chevronEl = btn.querySelector('.df-chevron-trigger');
      if (chevronEl) {
        const chevRect = chevronEl.getBoundingClientRect();
        if (chevRect.width > 0 && e.clientX >= chevRect.left) {
          e.stopPropagation();
          e.preventDefault();
          chevronEl.click();
          return;
        }
      }
      e.stopPropagation();
      const t = btn.getAttribute('data-tool');

      // Close all studio popouts on tool toggle
      closeAllPopouts();

      if (btn.id === 'df-draw-btn') {
        // If already in drawing mode (pen or vanishing), 1-click toggles OFF to cursor
        if (state.tool === 'pen' || state.tool === 'vanishing') {
          setTool('cursor');
        } else {
          // Re-activate active drawing tool (pen or vanishing)
          setTool(state.drawSubTool || 'pen');
        }
        return;
      }

      // 1-Click Toggle: If already active -> turns OFF to normal cursor! If inactive -> turns ON!
      toggleOrSetTool(t);
    });
  });

  // Self-heal instance ownership whenever user interacts with this toolbar
  try {
    shadow.addEventListener('pointerdown', () => {
      try {
        if (chrome?.runtime?.id) {
          isContextInvalidated = false;
          window.__DRAWFLOW_INSTANCE_ID__ = INSTANCE_ID;
          document.documentElement.setAttribute('data-drawflow-instance', INSTANCE_ID);
        }
      } catch (_) {}
    }, true);
  } catch (_) {}

  // Update Live Highlighter Preview
  function updateHighlighterPreview() {
    const previewPath = shadow.getElementById('df-hl-preview-path');
    const sliderVal = shadow.getElementById('df-hl-slider-val');
    const hlSlider = shadow.getElementById('df-hl-thickness-slider');
    const presetBtns = shadow.querySelectorAll('.df-hl-preset-btn');
    const hlOptFreehand = shadow.getElementById('df-hl-opt-freehand');
    const hlOptLine = shadow.getElementById('df-hl-opt-line');
    if (!previewPath) return;

    const col = state.color || '#FFE600';
    const w = state.highlighterWidth || 28;
    const isLineMode = state.highlighterMode === 'line';
    const isLightTheme = state.theme === 'light';
    const lum = getHexLuminance(col);

    previewPath.setAttribute('stroke', col);
    const previewStrokeWidth = Math.min(24, Math.max(10, Math.round(w * 0.65)));
    previewPath.setAttribute('stroke-width', previewStrokeWidth);
    previewPath.setAttribute('d', isLineMode
      ? 'M 14 16 L 186 16'
      : 'M 12 16 C 55 8, 85 24, 130 16 C 152 12, 170 14, 188 16');

    if (!isLightTheme && lum < 0.20) {
      previewPath.style.filter = 'drop-shadow(0 0 1.5px rgba(255, 255, 255, 0.72))';
    } else if (isLightTheme && lum > 0.84) {
      previewPath.style.filter = 'drop-shadow(0 0 1.5px rgba(15, 23, 42, 0.52))';
    } else {
      previewPath.style.filter = 'none';
    }

    if (sliderVal) sliderVal.textContent = w + 'px';
    if (hlSlider && parseInt(hlSlider.value, 10) !== w) {
      hlSlider.value = w;
    }

    presetBtns.forEach(btn => {
      const btnW = parseInt(btn.getAttribute('data-width'), 10);
      btn.classList.toggle('active', btnW === w);
    });

    if (hlOptFreehand) hlOptFreehand.classList.toggle('active', !isLineMode);
    if (hlOptLine) hlOptLine.classList.toggle('active', isLineMode);
  }

  // Highlighter Mode Buttons (Freehand vs Straight Line)
  const hlOptFreehandBtn = shadow.getElementById('df-hl-opt-freehand');
  if (hlOptFreehandBtn) {
    hlOptFreehandBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      state.highlighterMode = 'freehand';
      if (state.tool !== 'highlighter') {
        setTool('highlighter');
        shadow.getElementById('df-highlighter-popout')?.classList.add('open');
        shadow.getElementById('df-highlighter-picker-wrapper')?.classList.add('open');
      }
      updateHighlighterPreview();
      if (state.active && typeof saveSessionState === 'function') saveSessionState();
    });
  }

  const hlOptLineBtn = shadow.getElementById('df-hl-opt-line');
  if (hlOptLineBtn) {
    hlOptLineBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      state.highlighterMode = 'line';
      if (state.tool !== 'highlighter') {
        setTool('highlighter');
        shadow.getElementById('df-highlighter-popout')?.classList.add('open');
        shadow.getElementById('df-highlighter-picker-wrapper')?.classList.add('open');
      }
      updateHighlighterPreview();
      if (state.active && typeof saveSessionState === 'function') saveSessionState();
    });
  }

  // Highlighter Preset Buttons
  shadow.querySelectorAll('.df-hl-preset-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const w = parseInt(btn.getAttribute('data-width'), 10);
      if (w) {
        state.highlighterWidth = w;
        if (state.tool !== 'highlighter') {
          setTool('highlighter');
          shadow.getElementById('df-highlighter-popout')?.classList.add('open');
          shadow.getElementById('df-highlighter-picker-wrapper')?.classList.add('open');
        }
        updateHighlighterPreview();
        if (state.active && typeof saveSessionState === 'function') saveSessionState();
      }
    });
  });

  // Highlighter Thickness Slider
  const hlSlider = shadow.getElementById('df-hl-thickness-slider');
  if (hlSlider) {
    hlSlider.value = state.highlighterWidth || 28;
    hlSlider.addEventListener('input', (e) => {
      state.highlighterWidth = parseInt(e.target.value, 10);
      if (state.tool !== 'highlighter') {
        setTool('highlighter');
        shadow.getElementById('df-highlighter-popout')?.classList.add('open');
        shadow.getElementById('df-highlighter-picker-wrapper')?.classList.add('open');
      }
      updateHighlighterPreview();
      if (state.active && typeof saveSessionState === 'function') saveSessionState();
    });
  }

  // Update Live Draw Preview
  function updateDrawPreview() {
    const previewPath = shadow.getElementById('df-draw-preview-path');
    const sliderVal = shadow.getElementById('df-draw-slider-val');
    const drawSlider = shadow.getElementById('df-draw-thickness-slider');
    const presetBtns = shadow.querySelectorAll('.df-draw-preset-btn');
    const penModeBtn = shadow.getElementById('df-draw-opt-pen');
    const vanishingModeBtn = shadow.getElementById('df-draw-opt-vanishing');
    const drawPop = shadow.getElementById('df-draw-popout');
    if (!previewPath) return;

    const isVanishing = state.tool === 'vanishing' || state.drawSubTool === 'vanishing';
    const col = state.color || '#FFE600';
    const w = state.width || 4;
    const isLightTheme = state.theme === 'light';
    const lum = getHexLuminance(col);

    previewPath.setAttribute('stroke', col);
    const visualWidth = Math.min(20, Math.max(2.5, w));
    previewPath.setAttribute('stroke-width', visualWidth);
    previewPath.setAttribute('d', 'M 12 16 C 55 8, 85 24, 130 16 C 152 12, 170 14, 188 16');

    if (isVanishing) {
      const glowProf = getVanishingGlowProfile(col);
      previewPath.style.filter = glowProf.filter;
      previewPath.style.setProperty('--df-neon-color', glowProf.color);
      previewPath.style.setProperty('--df-neon-glow-outer', glowProf.outer);
      previewPath.style.setProperty('--df-neon-glow-ambient', glowProf.ambient);
      previewPath.classList.add('df-vanishing-stroke');
      previewPath.setAttribute('stroke-opacity', '0.96');
    } else {
      previewPath.classList.remove('df-vanishing-stroke');
      if (!isLightTheme && lum < 0.20) {
        previewPath.style.filter = 'drop-shadow(0 0 1.5px rgba(255, 255, 255, 0.72))';
      } else if (isLightTheme && lum > 0.84) {
        previewPath.style.filter = 'drop-shadow(0 0 1.5px rgba(15, 23, 42, 0.52))';
      } else {
        previewPath.style.filter = 'none';
      }
      previewPath.setAttribute('stroke-opacity', '1');
    }

    if (sliderVal) sliderVal.textContent = w + 'px';
    if (drawSlider && parseInt(drawSlider.value, 10) !== w) {
      drawSlider.value = w;
    }

    presetBtns.forEach(btn => {
      const btnW = parseInt(btn.getAttribute('data-width'), 10);
      btn.classList.toggle('active', btnW === w);
    });

    if (penModeBtn) penModeBtn.classList.toggle('active', !isVanishing);
    if (vanishingModeBtn) vanishingModeBtn.classList.toggle('active', isVanishing);
  }

  // Draw Studio Preset Buttons
  shadow.querySelectorAll('.df-draw-preset-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const w = parseInt(btn.getAttribute('data-width'), 10);
      if (w) {
        state.width = w;
        if (state.tool !== 'pen' && state.tool !== 'vanishing') {
          setTool(state.drawSubTool || 'pen');
          shadow.getElementById('df-draw-popout')?.classList.add('open');
          shadow.getElementById('df-draw-picker-wrapper')?.classList.add('open');
        }
        updateDrawPreview();
        if (typeof updateShapesPreview === 'function') updateShapesPreview();
        const genSlider = shadow.getElementById('df-width-slider');
        if (genSlider) genSlider.value = w;
        const genVal = shadow.getElementById('df-width-val');
        if (genVal) genVal.textContent = w;
        const genDot = shadow.getElementById('df-preview-dot');
        if (genDot) {
          genDot.style.width = `${Math.min(22, w)}px`;
          genDot.style.height = `${Math.min(22, w)}px`;
        }
        if (state.active && typeof saveSessionState === 'function') saveSessionState();
      }
    });
  });

  // Draw Studio Thickness Slider
  const drawThicknessSlider = shadow.getElementById('df-draw-thickness-slider');
  if (drawThicknessSlider) {
    drawThicknessSlider.value = state.width || 4;
    drawThicknessSlider.addEventListener('input', (e) => {
      state.width = parseInt(e.target.value, 10);
      if (state.tool !== 'pen' && state.tool !== 'vanishing') {
        setTool(state.drawSubTool || 'pen');
        shadow.getElementById('df-draw-popout')?.classList.add('open');
        shadow.getElementById('df-draw-picker-wrapper')?.classList.add('open');
      }
      updateDrawPreview();
      if (typeof updateShapesPreview === 'function') updateShapesPreview();
      const genSlider = shadow.getElementById('df-width-slider');
      if (genSlider) genSlider.value = state.width;
      const genVal = shadow.getElementById('df-width-val');
      if (genVal) genVal.textContent = state.width;
      const genDot = shadow.getElementById('df-preview-dot');
      if (genDot) {
        genDot.style.width = `${Math.min(22, state.width)}px`;
        genDot.style.height = `${Math.min(22, state.width)}px`;
      }
      if (state.active && typeof saveSessionState === 'function') saveSessionState();
    });
  }

  // --- APPLE CLASSIC PRESENTER LASER CONTROLS ---
  function updateLaserPreview() {
    const th = getActiveLaserTheme();
    const rawSt = state.laserStyle || 'stream';
    const isStardust = (rawSt === 'stardust' || rawSt === 'comet' || rawSt === 'sparkle');
    const isPlasma = (rawSt === 'plasma' || rawSt === 'electric' || rawSt === 'glow');
    const st = isStardust ? 'stardust' : (isPlasma ? 'plasma' : 'stream');
    const sz = state.laserDotSize || 4;

    const col = (th.color === 'sync') ? (state.color || '#10B981') : th.color;
    const glowCol = (th.glow === 'sync') ? (state.color || '#34d399') : th.glow;
    const isLightTheme = state.theme === 'light';
    const previewCoreCol = isLightTheme ? '#1d1d1f' : '#ffffff';

    const headerIcon = shadow.getElementById('df-laser-header-icon');
    if (headerIcon) {
      headerIcon.style.color = col;
    }

    const glowPath = shadow.getElementById('df-laser-preview-glow-path');
    const midPath = shadow.getElementById('df-laser-preview-path');
    const corePath = shadow.getElementById('df-laser-preview-core');
    const dotGlow = shadow.getElementById('df-laser-preview-dot-glow');
    const dotMid = shadow.getElementById('df-laser-preview-dot-mid');
    const dotCore = shadow.getElementById('df-laser-preview-dot-core');
    const stardustGrp = shadow.getElementById('df-laser-preview-stardust');
    const plasmaGrp = shadow.getElementById('df-laser-preview-plasma');

    // Smartly damped preview head radii: remains sleek & elegant at any slider value
    const rMid = Math.min(3.8, 1.8 + Math.sqrt(sz) * 0.4);
    const rCore = Math.max(1.0, rMid * 0.4);
    const rGlow = Math.min(7.0, rMid * 1.6);

    if (dotGlow) {
      dotGlow.setAttribute('r', rGlow);
      dotGlow.setAttribute('fill', glowCol);
    }
    if (dotMid) {
      dotMid.setAttribute('r', rMid);
      dotMid.setAttribute('fill', col);
    }
    if (dotCore) {
      dotCore.setAttribute('r', rCore);
      dotCore.setAttribute('fill', previewCoreCol);
    }

    const smoothD = 'M 14 17 C 55 10, 85 24, 135 17 C 152 14, 166 16, 178 17';
    const plasmaD = 'M 14 17 L 38 12 L 48 20 L 75 11 L 88 22 L 115 13 L 132 23 L 155 12 L 168 19 L 178 17';

    if (glowPath && midPath && corePath) {
      if (st === 'stardust') {
        glowPath.style.display = 'block';
        glowPath.setAttribute('d', smoothD);
        glowPath.setAttribute('stroke', glowCol);
        glowPath.setAttribute('stroke-width', Math.min(3.0, 1.4 + sz * 0.06));
        glowPath.setAttribute('stroke-opacity', '0.22');

        midPath.style.display = 'block';
        midPath.setAttribute('d', smoothD);
        midPath.setAttribute('stroke', col);
        midPath.setAttribute('stroke-width', Math.min(1.8, 0.9 + sz * 0.04));

        corePath.style.display = 'none';
        if (dotGlow) dotGlow.style.display = 'none';
        if (dotMid) dotMid.style.display = 'none';
        if (dotCore) dotCore.style.display = 'none';

        if (stardustGrp) {
          stardustGrp.style.display = 'inline';
          stardustGrp.querySelectorAll('circle').forEach(c => c.setAttribute('fill', col));
          stardustGrp.querySelectorAll('path').forEach(p => p.setAttribute('fill', previewCoreCol));
          const starTip = shadow.getElementById('df-laser-preview-star-tip');
          if (starTip) starTip.setAttribute('fill', previewCoreCol);
        }
        if (plasmaGrp) plasmaGrp.style.display = 'none';
      } else if (st === 'plasma') {
        glowPath.style.display = 'block';
        glowPath.setAttribute('d', plasmaD);
        glowPath.setAttribute('stroke', glowCol);
        glowPath.setAttribute('stroke-width', Math.min(9.0, 4.5 + sz * 0.2));
        glowPath.setAttribute('stroke-opacity', '0.45');

        midPath.style.display = 'block';
        midPath.setAttribute('d', plasmaD);
        midPath.setAttribute('stroke', col);
        midPath.setAttribute('stroke-width', Math.min(3.8, 1.8 + sz * 0.09));

        corePath.style.display = 'block';
        corePath.setAttribute('d', plasmaD);
        corePath.setAttribute('stroke', previewCoreCol);
        corePath.setAttribute('stroke-width', Math.min(1.5, 0.8 + sz * 0.03));

        if (dotGlow) dotGlow.style.display = 'block';
        if (dotMid) dotMid.style.display = 'block';
        if (dotCore) dotCore.style.display = 'block';

        if (stardustGrp) stardustGrp.style.display = 'none';
        if (plasmaGrp) {
          plasmaGrp.style.display = 'inline';
          plasmaGrp.querySelectorAll('path').forEach(p => p.setAttribute('stroke', previewCoreCol));
        }
      } else {
        // Stream (Silky ribbon)
        glowPath.style.display = 'block';
        glowPath.setAttribute('d', smoothD);
        glowPath.setAttribute('stroke', glowCol);
        glowPath.setAttribute('stroke-width', Math.min(8.5, 4.0 + sz * 0.2));
        glowPath.setAttribute('stroke-opacity', '0.35');

        midPath.style.display = 'block';
        midPath.setAttribute('d', smoothD);
        midPath.setAttribute('stroke', col);
        midPath.setAttribute('stroke-width', Math.min(3.8, 1.8 + sz * 0.09));

        corePath.style.display = 'block';
        corePath.setAttribute('d', smoothD);
        corePath.setAttribute('stroke', previewCoreCol);
        corePath.setAttribute('stroke-width', Math.min(1.5, 0.8 + sz * 0.03));

        if (dotGlow) dotGlow.style.display = 'block';
        if (dotMid) dotMid.style.display = 'block';
        if (dotCore) dotCore.style.display = 'block';

        if (stardustGrp) stardustGrp.style.display = 'none';
        if (plasmaGrp) plasmaGrp.style.display = 'none';
      }
    }

    const sliderVal = shadow.getElementById('df-laser-slider-val');
    const slider = shadow.getElementById('df-laser-slider');
    if (sliderVal) sliderVal.textContent = sz + 'px';
    if (slider && parseInt(slider.value, 10) !== sz) slider.value = sz;

    shadow.querySelectorAll('.df-laser-mode-btn').forEach(btn => {
      const bStyle = btn.getAttribute('data-style');
      btn.classList.toggle('active', bStyle === st);
    });

    shadow.querySelectorAll('.df-laser-theme-swatch').forEach(sw => {
      sw.classList.toggle('active', sw.getAttribute('data-theme') === state.laserTheme);
    });
  }

  // 1. Mode Buttons (Stream, Comet, Glow)
  shadow.querySelectorAll('.df-laser-mode-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const st = btn.getAttribute('data-style');
      if (!st) return;
      state.laserStyle = st;
      if (state.tool !== 'laser') {
        setTool('laser');
        shadow.getElementById('df-laser-popout')?.classList.add('open');
        shadow.getElementById('df-laser-picker-wrapper')?.classList.add('open');
      }
      updateLaserPreview();
      updateLaserToolbarButton();
      if (state.active && typeof saveSessionState === 'function') saveSessionState();
    });
  });

  // 2. Theme Swatches (Ruby, Emerald, Sapphire, Solar, Sync)
  shadow.querySelectorAll('.df-laser-palette-row .df-laser-theme-swatch').forEach(swatch => {
    swatch.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const th = swatch.getAttribute('data-theme');
      if (!LASER_THEMES[th]) return;
      state.laserTheme = th;
      if (th !== 'sync') {
        state.laserColor = LASER_THEMES[th].color;
      }
      if (state.tool !== 'laser') {
        setTool('laser');
        shadow.getElementById('df-laser-popout')?.classList.add('open');
        shadow.getElementById('df-laser-picker-wrapper')?.classList.add('open');
      }
      updateLaserPreview();
      updateLaserToolbarButton();
      if (state.active && typeof saveSessionState === 'function') saveSessionState();
    });
  });

  // 3. Precision Range Slider
  const laserSlider = shadow.getElementById('df-laser-slider');
  if (laserSlider) {
    laserSlider.value = state.laserDotSize || 4;
    laserSlider.addEventListener('input', (e) => {
      const sz = parseInt(e.target.value, 10);
      state.laserDotSize = sz;
      state.laserBeamWidth = sz;
      if (state.tool !== 'laser') {
        setTool('laser');
        shadow.getElementById('df-laser-popout')?.classList.add('open');
        shadow.getElementById('df-laser-picker-wrapper')?.classList.add('open');
      }
      updateLaserPreview();
      if (state.active && typeof saveSessionState === 'function') saveSessionState();
    });
  }

  // Populate Clean Shapes Grid (Icon-only, Apple Minimalist)
  if (shapesGrid) {
    shapesGrid.innerHTML = '';
    SHAPE_DEFINITIONS.forEach(def => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `df-shape-icon-btn ${def.id === state.currentShapeTool ? 'active-shape' : ''}`;
      btn.setAttribute('data-shape-id', def.id);
      btn.title = def.name;
      btn.innerHTML = def.icon;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setTool(def.id);
        updateShapesPreview();
      });
      shapesGrid.appendChild(btn);
    });
  }

  // Live Shapes Popout State & Controls
  function updateShapesPreview() {
    const slider = shadow.getElementById('df-shapes-thickness-slider');
    const sliderVal = shadow.getElementById('df-shapes-slider-val');
    const outlineBtn = shadow.getElementById('df-shapes-opt-outline');
    const fillBtn = shadow.getElementById('df-shapes-opt-fill');
    const shPopout = shadow.getElementById('df-shapes-popout');

    const isFilled = !!state.fillShape;
    if (isFilled && NON_FILLABLE_SHAPES.includes(state.currentShapeTool)) {
      state.currentShapeTool = 'rect';
    }
    const currentTool = state.currentShapeTool || 'rect';
    const w = state.width || 4;

    if (sliderVal) {
      sliderVal.textContent = `${w}px`;
    }
    if (slider && parseInt(slider.value, 10) !== w) {
      slider.value = w;
    }

    // Sync Outline vs Fill mode buttons and popout class
    if (outlineBtn) outlineBtn.classList.toggle('active', !isFilled);
    if (fillBtn) fillBtn.classList.toggle('active', isFilled);
    if (shPopout) shPopout.classList.toggle('df-fill-mode', isFilled);

    // Update grid visibility (hide arrow, double-arrow, line in Fill mode) and active state
    shadow.querySelectorAll('.df-shape-icon-btn').forEach(card => {
      const shapeId = card.getAttribute('data-shape-id');
      const hideInFill = isFilled && NON_FILLABLE_SHAPES.includes(shapeId);
      card.style.display = hideInFill ? 'none' : '';
      card.classList.toggle('active-shape', shapeId === currentTool);
    });
  }

  // Shapes Outline vs Fill Toggle
  const shapeOptOutline = shadow.getElementById('df-shapes-opt-outline');
  if (shapeOptOutline) {
    shapeOptOutline.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      updateFillState(false);
      if (!isShapeTool(state.tool)) {
        setTool(state.currentShapeTool || 'rect');
        shadow.getElementById('df-shapes-popout')?.classList.add('open');
        shadow.getElementById('df-shape-picker-wrapper')?.classList.add('open');
      }
      if (state.active && typeof saveSessionState === 'function') saveSessionState();
    });
  }

  const shapeOptFill = shadow.getElementById('df-shapes-opt-fill');
  if (shapeOptFill) {
    shapeOptFill.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      updateFillState(true);
      if (!isShapeTool(state.tool)) {
        setTool(state.currentShapeTool || 'rect');
        shadow.getElementById('df-shapes-popout')?.classList.add('open');
        shadow.getElementById('df-shape-picker-wrapper')?.classList.add('open');
      }
      if (state.active && typeof saveSessionState === 'function') saveSessionState();
    });
  }

  // Shapes Thickness Slider
  const shapesThicknessSlider = shadow.getElementById('df-shapes-thickness-slider');
  if (shapesThicknessSlider) {
    shapesThicknessSlider.value = state.width || 4;
    shapesThicknessSlider.addEventListener('input', (e) => {
      state.width = parseInt(e.target.value, 10);
      if (!isShapeTool(state.tool)) {
        setTool(state.currentShapeTool || 'rect');
        shadow.getElementById('df-shapes-popout')?.classList.add('open');
        shadow.getElementById('df-shape-picker-wrapper')?.classList.add('open');
      }
      updateShapesPreview();
      if (typeof updateDrawPreview === 'function') updateDrawPreview();
      const genSlider = shadow.getElementById('df-width-slider');
      if (genSlider) genSlider.value = state.width;
      const genVal = shadow.getElementById('df-width-val');
      if (genVal) genVal.textContent = state.width;
      const genDot = shadow.getElementById('df-preview-dot');
      if (genDot) {
        genDot.style.width = `${Math.min(22, state.width)}px`;
        genDot.style.height = `${Math.min(22, state.width)}px`;
      }
      if (state.active && typeof saveSessionState === 'function') saveSessionState();
    });
  }



  // Unified Shape Button click handling (Main Button Body Click -> 1-Click Toggle Tool ON / OFF to cursor)
  if (shapeBtn) {
    shapeBtn.addEventListener('click', (e) => {
      // If click originated from the chevron trigger, let chevron listener handle it
      if (e.target && e.target.closest && e.target.closest('.df-chevron-trigger')) {
        return;
      }
      // Smart split-button detection: only if click is strictly inside the chevron element bounds
      const chevronEl = shapeBtn.querySelector('.df-chevron-trigger');
      if (chevronEl) {
        const chevRect = chevronEl.getBoundingClientRect();
        if (chevRect.width > 0 && e.clientX >= chevRect.left) {
          e.stopPropagation();
          e.preventDefault();
          chevronEl.click();
          return;
        }
      }
      e.stopPropagation();

      // Close all studio popouts
      popout.classList.remove('open');
      shadow.getElementById('df-color-picker-wrapper')?.classList.remove('open');
      highlighterPopout?.classList.remove('open');
      laserPopout?.classList.remove('open');
      shapesPopout?.classList.remove('open');
      shadow.getElementById('df-draw-popout')?.classList.remove('open');
      shadow.getElementById('df-draw-picker-wrapper')?.classList.remove('open');
      shadow.getElementById('df-highlighter-picker-wrapper')?.classList.remove('open');
      shadow.getElementById('df-laser-picker-wrapper')?.classList.remove('open');
      shadow.getElementById('df-spotlight-popout')?.classList.remove('open');
      shadow.getElementById('df-spotlight-picker-wrapper')?.classList.remove('open');
      shadow.getElementById('df-shape-picker-wrapper')?.classList.remove('open');

      // 1-Click Toggle: If already active shape -> turns OFF to normal cursor! If inactive -> turns ON current shape!
      const isCurrentlyShape = isShapeTool(state.tool);
      if (isCurrentlyShape) {
        setTool('cursor');
      } else {
        setTool(state.currentShapeTool || 'rect');
      }
    });
  }

  // --- CHEVRON TRIGGER LISTENERS (Click Small Arrow -> Open/Toggle Settings Studio Without Activating Tool) ---
  const drawChevronTrigger = shadow.getElementById('df-draw-chevron-trigger');
  if (drawChevronTrigger) {
    drawChevronTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const drawPop = shadow.getElementById('df-draw-popout');
      const drawWrap = shadow.getElementById('df-draw-picker-wrapper');
      const willOpen = !drawPop?.classList.contains('open');

      closeAllPopouts();

      drawPop?.classList.toggle('open', willOpen);
      drawWrap?.classList.toggle('open', willOpen);

      if (willOpen) {
        updateDrawPreview();
        if (typeof alignOpenPopouts === 'function') alignOpenPopouts();
      }
    });
  }

  const drawOptPen = shadow.getElementById('df-draw-opt-pen');
  if (drawOptPen) {
    drawOptPen.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      setTool('pen');
      updateDrawPreview();
    });
  }

  const drawOptVanishing = shadow.getElementById('df-draw-opt-vanishing');
  if (drawOptVanishing) {
    drawOptVanishing.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      setTool('vanishing');
      updateDrawPreview();
    });
  }

  const hlChevronTrigger = shadow.getElementById('df-highlighter-chevron-trigger');
  if (hlChevronTrigger) {
    hlChevronTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const hlPop = shadow.getElementById('df-highlighter-popout');
      const hlWrap = shadow.getElementById('df-highlighter-picker-wrapper');
      const willOpen = !hlPop?.classList.contains('open');

      closeAllPopouts();

      hlPop?.classList.toggle('open', willOpen);
      hlWrap?.classList.toggle('open', willOpen);

      if (willOpen) {
        updateHighlighterPreview();
        if (typeof alignOpenPopouts === 'function') alignOpenPopouts();
      }
    });
  }

  const shapeChevronTrigger = shadow.getElementById('df-shape-chevron-trigger');
  if (shapeChevronTrigger) {
    shapeChevronTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const shPop = shadow.getElementById('df-shapes-popout');
      const shWrap = shadow.getElementById('df-shape-picker-wrapper');
      const willOpen = !shPop?.classList.contains('open');

      closeAllPopouts();

      shPop?.classList.toggle('open', willOpen);
      shWrap?.classList.toggle('open', willOpen);

      if (willOpen) {
        if (typeof updateShapesPreview === 'function') updateShapesPreview();
        if (typeof alignOpenPopouts === 'function') alignOpenPopouts();
      }
    });
  }

  const laserChevronTrigger = shadow.getElementById('df-laser-chevron-trigger');
  if (laserChevronTrigger) {
    laserChevronTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const laserPop = shadow.getElementById('df-laser-popout');
      const laserWrap = shadow.getElementById('df-laser-picker-wrapper');
      const willOpen = !laserPop?.classList.contains('open');

      closeAllPopouts();

      laserPop?.classList.toggle('open', willOpen);
      laserWrap?.classList.toggle('open', willOpen);

      if (willOpen) {
        updateLaserPreview();
        if (typeof alignOpenPopouts === 'function') alignOpenPopouts();
      }
    });
  }

  // --- REVIEW STAMPS & STICKERS STUDIO BINDINGS ---
  const stampChevronTrigger = shadow.getElementById('df-stamp-chevron-trigger');
  if (stampChevronTrigger) {
    stampChevronTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const stampPop = shadow.getElementById('df-stamp-popout');
      const stampWrap = shadow.getElementById('df-stamp-picker-wrapper');
      const willOpen = !stampPop?.classList.contains('open');

      closeAllPopouts();

      stampPop?.classList.toggle('open', willOpen);
      stampWrap?.classList.toggle('open', willOpen);

      if (willOpen) {
        updateStampToolbarButton();
        if (typeof alignOpenPopouts === 'function') alignOpenPopouts();
      }
    });
  }

  shadow.querySelectorAll('.df-stamp-dot-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const s = btn.getAttribute('data-stamp');
      if (s) {
        setStampType(s);
      }
    });
  });

  shadow.querySelectorAll('.df-stamp-size-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const sz = btn.getAttribute('data-size');
      if (sz) {
        setStampSize(sz);
        if (state.tool !== 'stamp' && state.tool !== 'star') {
          setTool('stamp');
          shadow.getElementById('df-stamp-popout')?.classList.add('open');
          shadow.getElementById('df-stamp-picker-wrapper')?.classList.add('open');
        }
        if (state.active && typeof saveSessionState === 'function') saveSessionState();
      }
    });
  });

  const stampClearBtn = shadow.getElementById('df-stamp-clear-btn');
  if (stampClearBtn) {
    stampClearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      clearAllReactions();
    });
  }

  updateStampToolbarButton();
  updateDrawToolbarButton();

  colorBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !popout.classList.contains('open');
    closeAllPopouts();
    popout.classList.toggle('open', willOpen);
    shadow.getElementById('df-color-picker-wrapper')?.classList.toggle('open', willOpen);
    colorBtn.classList.toggle('active', willOpen);
    if (willOpen && typeof alignOpenPopouts === 'function') {
      alignOpenPopouts();
    }
  });

  // Prevent any click/tap inside popouts from closing them or bubbling
  ['#df-popout', '#df-draw-popout', '#df-highlighter-popout', '#df-shapes-popout', '#df-stamp-popout', '#df-laser-popout', '#df-spotlight-popout'].forEach(id => {
    const el = shadow.querySelector(id);
    if (el) {
      el.addEventListener('click', (e) => e.stopPropagation());
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('mousedown', (e) => e.stopPropagation());
    }
  });

  // Specifically guard sliders so dragging left/right never closes popouts or triggers drawing
  ['#df-draw-thickness-slider', '#df-hl-thickness-slider', '#df-shapes-thickness-slider', '#df-width-slider', '#df-laser-slider', '#df-spotlight-size-slider', '#df-spotlight-dim-slider', '#df-custom-hue-slider', '#df-custom-shade-slider'].forEach(id => {
    const slider = shadow.querySelector(id);
    if (slider) {
      slider.addEventListener('pointerdown', (e) => {
        isDraggingSlider = true;
        e.stopPropagation();
      });
      slider.addEventListener('mousedown', (e) => {
        isDraggingSlider = true;
        e.stopPropagation();
      });
      slider.addEventListener('click', (e) => {
        e.stopPropagation();
      });
      slider.addEventListener('input', (e) => {
        e.stopPropagation();
      });
    }
  });

  window.addEventListener('pointerup', () => {
    if (isDraggingSlider) {
      setTimeout(() => { isDraggingSlider = false; }, 120);
    }
  }, { capture: true, signal: instanceSignal });

  window.addEventListener('mouseup', () => {
    if (isDraggingSlider) {
      setTimeout(() => { isDraggingSlider = false; }, 120);
    }
  }, { capture: true, signal: instanceSignal });

  document.addEventListener('click', (e) => {
    if (!checkValidOrCleanup() || isDraggingSlider) return;
    const path = (typeof e.composedPath === 'function') ? e.composedPath() : [];
    if (path.includes(host) || path.includes(shadow) || host.contains(e.target) || shadow.contains(e.target)) {
      return;
    }
    closeAllPopouts();
  }, { signal: instanceSignal });

  // Apple Segmented Color Studio Tabs & Interactive Custom Studio Bindings
  const tabPalette = shadow.getElementById('df-color-tab-palette');
  const tabCustom = shadow.getElementById('df-color-tab-custom');
  const viewPalette = shadow.getElementById('df-color-view-palette');
  const viewCustom = shadow.getElementById('df-color-view-custom');

  function switchColorStudioTab(tab) {
    if (tab === 'palette') {
      tabPalette?.classList.add('active');
      tabCustom?.classList.remove('active');
      if (viewPalette) viewPalette.style.display = 'flex';
      if (viewCustom) viewCustom.style.display = 'none';
    } else {
      tabPalette?.classList.remove('active');
      tabCustom?.classList.add('active');
      if (viewPalette) viewPalette.style.display = 'none';
      if (viewCustom) viewCustom.style.display = 'flex';
      // Sync sliders with current color
      syncCustomStudioWithHex(state.color || '#FFE600');
    }
  }

  tabPalette?.addEventListener('click', (e) => {
    e.stopPropagation();
    switchColorStudioTab('palette');
  });

  tabCustom?.addEventListener('click', (e) => {
    e.stopPropagation();
    switchColorStudioTab('custom');
  });

  const customHueSlider = shadow.getElementById('df-custom-hue-slider');
  const customShadeSlider = shadow.getElementById('df-custom-shade-slider');
  const customHexInput = shadow.getElementById('df-custom-hex-input');
  const customCopyBtn = shadow.getElementById('df-custom-copy-btn');
  const customApplyBtn = shadow.getElementById('df-custom-apply-btn');

  if (customHueSlider) {
    customHueSlider.addEventListener('input', (e) => {
      e.stopPropagation();
      customH = parseInt(e.target.value, 10);
      // If currently black or white or zero saturation, automatically wake up to 50% lightness & 100% saturation!
      if (customL <= 5 || customL >= 95) {
        customL = 50;
      }
      if (customS < 20) {
        customS = 100;
      }
      const newHex = hslToHex(customH, customS, customL);
      updateCustomStudioUI(newHex, false, true);
      state.color = newHex;
      state.highlighterColor = newHex;
      updateColorSwatch();
    });
  }

  if (customShadeSlider) {
    customShadeSlider.addEventListener('input', (e) => {
      e.stopPropagation();
      customL = parseInt(e.target.value, 10);
      if (customS < 20 && customL > 5 && customL < 95) {
        customS = 100;
      }
      const newHex = (customL === 0) ? '#000000' : (customL === 100 ? '#FFFFFF' : hslToHex(customH, customS, customL));
      updateCustomStudioUI(newHex, false, true);
      state.color = newHex;
      state.highlighterColor = newHex;
      updateColorSwatch();
    });
  }

  if (customHexInput) {
    customHexInput.addEventListener('input', (e) => {
      e.stopPropagation();
      let val = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
      e.target.value = val;
      if (val.length === 6 || val.length === 3) {
        const fullHex = '#' + val.toUpperCase();
        syncCustomStudioWithHex(fullHex, false);
        state.color = fullHex;
        state.highlighterColor = fullHex;
        updateColorSwatch();
      }
    });
    customHexInput.addEventListener('click', (e) => e.stopPropagation());
    customHexInput.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        customApplyBtn?.click();
      }
    });
  }

  if (customCopyBtn) {
    customCopyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const currentHex = (customL === 0) ? '#000000' : (customL === 100 ? '#FFFFFF' : hslToHex(customH, customS, customL));
      if (navigator.clipboard) {
        navigator.clipboard.writeText(currentHex);
      }
      customCopyBtn.style.color = '#34C759';
      setTimeout(() => { customCopyBtn.style.color = ''; }, 900);
      showToast('Color copied');
    });
  }

  shadow.querySelectorAll('.df-color-shade-dot').forEach(dot => {
    dot.addEventListener('click', (e) => {
      e.stopPropagation();
      const c = dot.getAttribute('data-col');
      if (c) {
        if (c === '#000000') {
          customL = 0;
          // preserve customH!
        } else if (c === '#FFFFFF') {
          customL = 100;
          // preserve customH!
        } else {
          const hsl = hexToHsl(c);
          customH = hsl.h;
          customS = hsl.s;
          customL = hsl.l;
        }
        const newHex = (customL === 0) ? '#000000' : (customL === 100 ? '#FFFFFF' : hslToHex(customH, customS, customL));
        updateCustomStudioUI(newHex, true, true);
        state.color = newHex;
        state.highlighterColor = newHex;
        updateColorSwatch();
      }
    });
  });

  if (customApplyBtn) {
    customApplyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const chosenHex = (customL === 0) ? '#000000' : (customL === 100 ? '#FFFFFF' : hslToHex(customH, customS, customL));
      setColor(chosenHex, true);
      switchColorStudioTab('palette');
    });
  }

  setColor(state.color || '#FFE600');

  const widthSlider = shadow.getElementById('df-width-slider');
  const widthVal = shadow.getElementById('df-width-val');
  const previewDot = shadow.getElementById('df-preview-dot');
  widthSlider.addEventListener('input', (e) => {
    state.width = parseInt(e.target.value, 10);
    widthVal.textContent = state.width;
    previewDot.style.width = `${Math.min(22, state.width)}px`;
    previewDot.style.height = `${Math.min(22, state.width)}px`;
    if (typeof updateDrawPreview === 'function') {
      updateDrawPreview();
    }
    if (typeof updateShapesPreview === 'function') {
      updateShapesPreview();
    }
  });

  const fillToggle = shadow.getElementById('df-fill-toggle');

  function updateFillState(val) {
    state.fillShape = val;
    if (fillToggle) fillToggle.checked = val;
    if (val && NON_FILLABLE_SHAPES.includes(state.currentShapeTool)) {
      state.currentShapeTool = 'rect';
      if (isShapeTool(state.tool)) {
        setTool('rect');
      }
    }
    if (typeof updateShapesPreview === 'function') {
      updateShapesPreview();
    }
  }

  fillToggle?.addEventListener('change', (e) => updateFillState(e.target.checked));

  shadow.getElementById('df-eraser-select').addEventListener('change', (e) => {
    state.eraserMode = e.target.value;
  });

  // ═══════════════════════════════════════════════════════════════════════
  // SMART & ADVANCED ORIENTATION + DRAG + MINIMIZE CONTROLLER
  // • 1-Click Orientation Button (#df-orient-btn): Smoothly morphs & glides between Horizontal Top Bar & Vertical Side Dock
  // • Double-Click or Right-Click Grip (.df-drag-handle): Flips Horizontal <-> Vertical without minimizing
  // • Drag to Left/Right Screen Edge: Auto-snaps into Vertical Side Dock
  // • Drag to Top Screen Edge: Auto-snaps back into Horizontal Top Bar
  // • Single Click Grip (< 280ms & < 4px move): Minimizes toolbar to floating pill
  // ═══════════════════════════════════════════════════════════════════════

  const dragHandle = shadow.querySelector('.df-drag-handle');
  const orientBtn = shadow.getElementById('df-orient-btn');
  isDraggingToolbar = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartLeft = 0;
  let dragStartTop = 0;
  let dragStartTime = 0;
  let hasActuallyDragged = false;
  let isVerticalToolbar = false;
  let savedHorizontalPos = null;
  let savedVerticalPos = null;
  let hasCustomHorizontalPos = false;
  let hasCustomVerticalPos = false;
  let currentUiScale = 1;
  let dragHandleClickTimer = null;
  let lastDragHandleClickTime = 0;
  let morphTimer = null;

  function getSafeViewportDims() {
    const vw = Math.max(200, document.documentElement.clientWidth || window.innerWidth || 800);
    const vh = Math.max(160, document.documentElement.clientHeight || window.innerHeight || 600);
    const safeMargin = (vw < 480 || vh < 420) ? 6 : 10;
    return { vw, vh, safeMargin };
  }

  const POPOUT_TRIGGER_PAIRS = [
    { popId: 'df-popout', btnId: 'df-color-btn' },
    { popId: 'df-highlighter-popout', btnId: 'df-highlighter-btn' },
    { popId: 'df-draw-popout', btnId: 'df-draw-btn' },
    { popId: 'df-shapes-popout', btnId: 'df-shape-btn' },
    { popId: 'df-stamp-popout', btnId: 'df-stamp-btn' },
    { popId: 'df-laser-popout', btnId: 'df-laser-btn' },
    { popId: 'df-spotlight-popout', btnId: 'df-spotlight-btn' }
  ];

  function alignOpenPopouts() {
    const isVert = wrapper.classList.contains('df-vertical');
    const { vw, vh, safeMargin } = getSafeViewportDims();
    const scale = currentUiScale || 1;

    POPOUT_TRIGGER_PAIRS.forEach(({ popId, btnId }) => {
      const popEl = shadow.getElementById(popId);
      const btnEl = shadow.getElementById(btnId);
      if (!popEl) return;

      // Reset previous inline overrides before measuring
      popEl.style.removeProperty('--df-vpop-top');
      popEl.style.top = '';
      popEl.style.bottom = '';
      popEl.style.left = '';
      popEl.style.right = '';
      popEl.style.transform = '';

      if (!popEl.classList.contains('open')) {
        return;
      }

      const parentEl = popEl.offsetParent || wrapper;

      if (isVert) {
        popEl.style.setProperty('--df-vpop-top', '0px');
        const parentRect = parentEl.getBoundingClientRect();
        const trigRect = (btnEl || wrapper).getBoundingClientRect();
        let popRect = popEl.getBoundingClientRect();
        const popH = popRect.height || 230;

        let desiredViewportTop = trigRect.top - 6;
        const maxViewportTop = Math.max(safeMargin, vh - popH - safeMargin);
        desiredViewportTop = Math.max(safeMargin, Math.min(maxViewportTop, desiredViewportTop));
        const relTop = Math.round((desiredViewportTop - parentRect.top) / scale);
        popEl.style.setProperty('--df-vpop-top', `${relTop}px`);

        // Clamp horizontally if viewport is narrow in Vertical Mode
        popRect = popEl.getBoundingClientRect();
        if (popRect.right > vw - safeMargin || popRect.left < safeMargin) {
          let desiredLeft = popRect.left;
          if (desiredLeft + popRect.width > vw - safeMargin) {
            desiredLeft = vw - popRect.width - safeMargin;
          }
          if (desiredLeft < safeMargin) {
            desiredLeft = safeMargin;
          }
          const relLeft = Math.round((desiredLeft - parentRect.left) / scale);
          popEl.style.setProperty('left', `${relLeft}px`, 'important');
          popEl.style.setProperty('right', 'auto', 'important');
        }
      } else {
        const wrapRect = wrapper.getBoundingClientRect();
        let popRect = popEl.getBoundingClientRect();

        // Flip popout above toolbar if toolbar is near bottom of viewport
        if (wrapRect.bottom + popRect.height + 10 > vh && wrapRect.top > popRect.height + 12) {
          popEl.style.top = 'auto';
          popEl.style.bottom = 'calc(100% + 8px)';
        }

        // Clamp horizontally so popout never overflows left or right screen edges
        popRect = popEl.getBoundingClientRect();
        if (popRect.left < safeMargin || popRect.right > vw - safeMargin) {
          const parentRect = parentEl.getBoundingClientRect();
          let desiredLeft = popRect.left;
          if (desiredLeft + popRect.width > vw - safeMargin) {
            desiredLeft = vw - popRect.width - safeMargin;
          }
          if (desiredLeft < safeMargin) {
            desiredLeft = safeMargin;
          }
          const relLeft = Math.round((desiredLeft - parentRect.left) / scale);
          popEl.style.left = `${relLeft}px`;
          popEl.style.right = 'auto';
          popEl.style.transform = 'none';
        }
      }
    });
  }

  function adaptToolbarToViewport(options = {}) {
    if (!wrapper) return;
    const { vw, vh, safeMargin } = getSafeViewportDims();

    // 1. Keep Minimized Floating Pill inside screen bounds on resize
    if (minBadge && minBadge.classList.contains('open')) {
      const bRect = minBadge.getBoundingClientRect();
      if (bRect.width > 0) {
        const maxBLeft = Math.max(safeMargin, vw - bRect.width - safeMargin);
        const maxBTop = Math.max(safeMargin, vh - bRect.height - safeMargin);
        const clampedBLeft = Math.max(safeMargin, Math.min(maxBLeft, bRect.left));
        const clampedBTop = Math.max(safeMargin, Math.min(maxBTop, bRect.top));
        minBadge.style.left = `${Math.round(clampedBLeft)}px`;
        minBadge.style.top = `${Math.round(clampedBTop)}px`;
        minBadge.style.transform = 'none';
      }
    }

    // 2. Toggle Responsive Compact Mode for smaller / split-screen viewports
    const shouldCompact = (!isVerticalToolbar && (vw < 720 || vh < 480)) || (isVerticalToolbar && (vh < 620 || vw < 480));
    wrapper.classList.toggle('df-compact', shouldCompact);

    if (wrapper.classList.contains('hidden')) return;

    // 3. Measure natural unscaled toolbar dimensions and compute proportional fit scale
    const toolbarEl = shadow.getElementById('df-toolbar') || shadow.querySelector('.df-toolbar') || wrapper;
    const naturalW = Math.max(40, toolbarEl.offsetWidth || (isVerticalToolbar ? 52 : 780));
    const naturalH = Math.max(30, toolbarEl.offsetHeight || (isVerticalToolbar ? 560 : 50));

    const availW = Math.max(140, vw - safeMargin * 2);
    const availH = Math.max(100, vh - safeMargin * 2);
    currentUiScale = Math.max(0.45, Math.min(1, availW / naturalW, availH / naturalH));

    wrapper.style.setProperty('--df-ui-scale', currentUiScale.toFixed(4));
    wrapper.style.transformOrigin = '0 0';
    wrapper.style.transform = `scale(${currentUiScale.toFixed(4)})`;

    const scaledW = naturalW * currentUiScale;
    const scaledH = naturalH * currentUiScale;
    const maxLeft = Math.max(safeMargin, vw - scaledW - safeMargin);
    const maxTop = Math.max(safeMargin, vh - scaledH - safeMargin);

    let targetLeft;
    let targetTop;

    const explicitLeft = parseFloat(wrapper.style.left);
    const explicitTop = parseFloat(wrapper.style.top);
    const hasExplicitCoords = !Number.isNaN(explicitLeft) && !Number.isNaN(explicitTop) && wrapper.style.left.endsWith('px');

    if (!isVerticalToolbar && (!hasCustomHorizontalPos || options.recenterDefault || !hasExplicitCoords)) {
      targetLeft = Math.round((vw - scaledW) / 2);
      targetTop = (vh < 480 || vw < 520) ? 8 : 16;
    } else if (isVerticalToolbar && (!hasCustomVerticalPos || options.recenterDefault || !hasExplicitCoords)) {
      const isRight = wrapper.classList.contains('df-dock-right');
      targetLeft = isRight ? Math.round(vw - scaledW - safeMargin) : safeMargin;
      targetTop = Math.round((vh - scaledH) / 2);
    } else {
      const curRect = wrapper.getBoundingClientRect();
      targetLeft = hasExplicitCoords ? explicitLeft : curRect.left;
      targetTop = hasExplicitCoords ? explicitTop : curRect.top;
    }

    const clampedLeft = Math.round(Math.max(safeMargin, Math.min(maxLeft, targetLeft)));
    const clampedTop = Math.round(Math.max(safeMargin, Math.min(maxTop, targetTop)));

    const leftStr = `${clampedLeft}px`;
    const topStr = `${clampedTop}px`;
    if (wrapper.style.left !== leftStr) wrapper.style.left = leftStr;
    if (wrapper.style.top !== topStr) wrapper.style.top = topStr;

    if (clampedLeft + scaledW / 2 > vw / 2) {
      wrapper.classList.add('df-dock-right');
    } else {
      wrapper.classList.remove('df-dock-right');
    }

    alignOpenPopouts();
  }

  function updateOrientButtonUI() {
    if (!orientBtn) return;
    const gripHandle = shadow.getElementById('df-drag-handle');
    if (isVerticalToolbar) {
      orientBtn.innerHTML = ICONS.orientHorizontal;
      orientBtn.setAttribute('data-tip', 'Horizontal Bar');
      orientBtn.classList.add('active');
      if (gripHandle) gripHandle.setAttribute('data-tip', 'Drag: Move • Click: Minimize • 2×Click: Horizontal Bar');
    } else {
      orientBtn.innerHTML = ICONS.orientVertical;
      orientBtn.setAttribute('data-tip', 'Vertical Dock');
      orientBtn.classList.remove('active');
      if (gripHandle) gripHandle.setAttribute('data-tip', 'Drag: Move • Click: Minimize • 2×Click: Vertical Dock');
    }
    orientBtn.style.setProperty('cursor', 'pointer', 'important');
    if (gripHandle) {
      const curState = isDraggingToolbar ? 'grabbing' : 'grab';
      const curVar = isDraggingToolbar ? 'var(--df-cur-grabbing, grabbing)' : 'var(--df-cur-grab, grab)';
      gripHandle.style.setProperty('cursor', curState, 'important');
      gripHandle.style.setProperty('cursor', curVar, 'important');
    }
  }

  function setToolbarDirection(vertical, options = {}) {
    const opts = (typeof options === 'boolean') ? { showToastNotify: options, smartGlide: true } : options;
    const { showToastNotify = false, smartGlide = true, targetSide = null, anchorClientX = null, anchorClientY = null, customToast = null } = opts;

    const prevVertical = isVerticalToolbar;
    const prevRect = wrapper.getBoundingClientRect();

    // Ensure explicit pixel coordinates before morphing
    wrapper.style.left = `${Math.round(prevRect.left)}px`;
    wrapper.style.top = `${Math.round(prevRect.top)}px`;
    wrapper.style.transformOrigin = '0 0';
    wrapper.style.transform = `scale(${currentUiScale.toFixed(4)})`;

    if (prevVertical !== !!vertical) {
      if (!prevVertical) {
        savedHorizontalPos = { left: prevRect.left, top: prevRect.top };
      } else {
        savedVerticalPos = { left: prevRect.left, top: prevRect.top };
      }
    }

    isVerticalToolbar = !!vertical;
    if (smartGlide) {
      wrapper.classList.add('df-morphing');
      if (morphTimer) clearTimeout(morphTimer);
      morphTimer = setTimeout(() => wrapper.classList.remove('df-morphing'), 310);
    }

    wrapper.classList.toggle('df-vertical', isVerticalToolbar);
    updateOrientButtonUI();

    const { vw, vh, safeMargin } = getSafeViewportDims();
    const shouldCompact = (!isVerticalToolbar && (vw < 720 || vh < 480)) || (isVerticalToolbar && (vh < 620 || vw < 480));
    wrapper.classList.toggle('df-compact', shouldCompact);

    const toolbarEl = shadow.getElementById('df-toolbar') || shadow.querySelector('.df-toolbar') || wrapper;
    const naturalW = Math.max(40, toolbarEl.offsetWidth || (isVerticalToolbar ? 52 : 780));
    const naturalH = Math.max(30, toolbarEl.offsetHeight || (isVerticalToolbar ? 560 : 50));
    const availW = Math.max(140, vw - safeMargin * 2);
    const availH = Math.max(100, vh - safeMargin * 2);
    currentUiScale = Math.max(0.45, Math.min(1, availW / naturalW, availH / naturalH));

    wrapper.style.setProperty('--df-ui-scale', currentUiScale.toFixed(4));
    wrapper.style.transformOrigin = '0 0';
    wrapper.style.transform = `scale(${currentUiScale.toFixed(4)})`;

    const scaledW = naturalW * currentUiScale;
    const scaledH = naturalH * currentUiScale;
    const maxLeft = Math.max(safeMargin, vw - scaledW - safeMargin);
    const maxTop = Math.max(safeMargin, vh - scaledH - safeMargin);

    let nextLeft = prevRect.left;
    let nextTop = prevRect.top;

    if (targetSide === 'left' || targetSide === 'right') {
      nextLeft = (targetSide === 'right') ? (vw - scaledW - safeMargin) : safeMargin;
      const refY = (typeof anchorClientY === 'number') ? (anchorClientY - scaledH * 0.25) : prevRect.top;
      nextTop = Math.round(refY);
      hasCustomVerticalPos = true;
    } else if (targetSide === 'top') {
      const refX = (typeof anchorClientX === 'number') ? (anchorClientX - scaledW / 2) : ((vw - scaledW) / 2);
      nextLeft = Math.round(refX);
      nextTop = (vh < 480 || vw < 520) ? 8 : 16;
      hasCustomHorizontalPos = false;
    } else {
      if (isVerticalToolbar) {
        if (savedVerticalPos && hasCustomVerticalPos) {
          nextLeft = savedVerticalPos.left;
          nextTop = savedVerticalPos.top;
        } else {
          const prevCenterX = prevRect.left + prevRect.width / 2;
          const dockToRight = prevCenterX > vw * 0.58;
          nextLeft = dockToRight ? (vw - scaledW - safeMargin) : safeMargin;
          nextTop = Math.round((vh - scaledH) / 2);
        }
      } else {
        if (savedHorizontalPos && hasCustomHorizontalPos) {
          nextLeft = savedHorizontalPos.left;
          nextTop = savedHorizontalPos.top;
        } else {
          nextLeft = Math.round((vw - scaledW) / 2);
          nextTop = (vh < 480 || vw < 520) ? 8 : 16;
        }
      }
    }

    const clampedLeft = Math.round(Math.max(safeMargin, Math.min(maxLeft, nextLeft)));
    const clampedTop = Math.round(Math.max(safeMargin, Math.min(maxTop, nextTop)));

    const nextLeftStr = `${clampedLeft}px`;
    const nextTopStr = `${clampedTop}px`;
    if (wrapper.style.left !== nextLeftStr) wrapper.style.left = nextLeftStr;
    if (wrapper.style.top !== nextTopStr) wrapper.style.top = nextTopStr;

    if (clampedLeft + scaledW / 2 > vw / 2) {
      wrapper.classList.add('df-dock-right');
    } else {
      wrapper.classList.remove('df-dock-right');
    }

    requestAnimationFrame(() => alignOpenPopouts());

    if (showToastNotify) {
      showToast(customToast || (isVerticalToolbar ? 'Vertical Dock' : 'Horizontal Bar'));
    }
  }

  if (orientBtn) {
    orientBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      setToolbarDirection(!isVerticalToolbar, { showToastNotify: true, smartGlide: true });
    });
  }

  window.addEventListener('resize', () => {
    if (!checkValidOrCleanup()) return;
    adaptToolbarToViewport();
  }, { signal: instanceSignal });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      if (!checkValidOrCleanup()) return;
      adaptToolbarToViewport();
    }, { signal: instanceSignal });
  }
  try {
    if (typeof ResizeObserver === 'function' && document.documentElement) {
      const vpObserver = new ResizeObserver(() => {
        if (state.active) adaptToolbarToViewport();
      });
      vpObserver.observe(document.documentElement);
    }
  } catch (_) {}

  dragHandle.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    isDraggingToolbar = true;
    hasActuallyDragged = false;
    dragStartTime = Date.now();
    dragStartX = e.clientX;
    dragStartY = e.clientY;

    const rect = wrapper.getBoundingClientRect();
    dragStartLeft = rect.left;
    dragStartTop = rect.top;

    // Maintain scale transform with top-left origin so dragging has zero jump at any screen size
    wrapper.style.left = `${Math.round(dragStartLeft)}px`;
    wrapper.style.top = `${Math.round(dragStartTop)}px`;
    wrapper.style.transformOrigin = '0 0';
    wrapper.style.transform = `scale(${currentUiScale.toFixed(4)})`;

    wrapper.classList.remove('df-morphing');
    wrapper.classList.add('dragging');
    dragHandle.classList.add('dragging');
    dragHandle.style.setProperty('cursor', 'grabbing', 'important');
    dragHandle.style.setProperty('cursor', 'var(--df-cur-grabbing, grabbing)', 'important');
    try {
      document.documentElement.classList.add('df-toolbar-dragging');
      document.documentElement.style.setProperty('cursor', 'grabbing', 'important');
      document.documentElement.style.setProperty('cursor', 'var(--df-cur-grabbing, grabbing)', 'important');
    } catch (_) {}

    window.addEventListener('pointermove', onToolbarPointerMove, { passive: false });
    window.addEventListener('pointerup', onToolbarPointerUp);
    window.addEventListener('pointercancel', onToolbarPointerUp);

    e.preventDefault();
    e.stopPropagation();
  });

  function onToolbarPointerMove(e) {
    if (!isDraggingToolbar) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    const dist = Math.hypot(dx, dy);

    // Detect intentional drag movement or long-press hold move
    if (dist >= 3 || (Date.now() - dragStartTime > 140 && dist >= 1)) {
      hasActuallyDragged = true;
      if (dragHandleClickTimer) {
        clearTimeout(dragHandleClickTimer);
        dragHandleClickTimer = null;
      }
    }

    if (hasActuallyDragged) {
      const { vw, vh, safeMargin } = getSafeViewportDims();
      const rect = wrapper.getBoundingClientRect();
      const maxLeft = Math.max(safeMargin, vw - rect.width - safeMargin);
      const maxTop = Math.max(safeMargin, vh - rect.height - safeMargin);

      const targetLeft = Math.round(Math.max(safeMargin, Math.min(maxLeft, dragStartLeft + dx)));
      const targetTop = Math.round(Math.max(safeMargin, Math.min(maxTop, dragStartTop + dy)));

      wrapper.style.left = `${targetLeft}px`;
      wrapper.style.top = `${targetTop}px`;

      if (targetLeft + rect.width / 2 > vw / 2) {
        wrapper.classList.add('df-dock-right');
      } else {
        wrapper.classList.remove('df-dock-right');
      }

      // Magnetic Edge Auto-Dock Preview
      const nearSideEdge = !isVerticalToolbar && (e.clientX <= 42 || e.clientX >= vw - 42);
      const nearTopBarZone = isVerticalToolbar && (e.clientY <= 38 && e.clientX > 70 && e.clientX < vw - 70);
      wrapper.classList.toggle('df-snap-preview', nearSideEdge || nearTopBarZone);

      alignOpenPopouts();
    }
  }

  function minimizeToolbarToPill() {
    wrapper.classList.add('hidden');
    wrapper.style.display = 'none';
    minBadge.classList.add('open');
    shadow.getElementById('df-popout')?.classList.remove('open');
    shadow.getElementById('df-color-picker-wrapper')?.classList.remove('open');
    colorBtn?.classList.remove('active');
    shadow.getElementById('df-shapes-popout')?.classList.remove('open');
    shadow.getElementById('df-draw-popout')?.classList.remove('open');
    shadow.getElementById('df-draw-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-highlighter-popout')?.classList.remove('open');
    shadow.getElementById('df-laser-popout')?.classList.remove('open');
    shadow.getElementById('df-highlighter-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-laser-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-spotlight-popout')?.classList.remove('open');
    shadow.getElementById('df-spotlight-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-shape-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-stamp-popout')?.classList.remove('open');
    shadow.getElementById('df-stamp-picker-wrapper')?.classList.remove('open');
    adaptToolbarToViewport();
    saveSessionState();
    showToast('Toolbar Minimized');
  }

  function onToolbarPointerUp(e) {
    if (!isDraggingToolbar) return;
    isDraggingToolbar = false;

    window.removeEventListener('pointermove', onToolbarPointerMove);
    window.removeEventListener('pointerup', onToolbarPointerUp);
    window.removeEventListener('pointercancel', onToolbarPointerUp);

    wrapper.classList.remove('dragging');
    wrapper.classList.remove('df-snap-preview');
    dragHandle.classList.remove('dragging');
    dragHandle.style.setProperty('cursor', 'grab', 'important');
    dragHandle.style.setProperty('cursor', 'var(--df-cur-grab, grab)', 'important');
    try {
      document.documentElement.classList.remove('df-toolbar-dragging');
      document.documentElement.style.removeProperty('cursor');
    } catch (_) {}

    const duration = Date.now() - dragStartTime;
    const dist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);

    // If dragged to screen side edge while horizontal -> Auto-Dock Vertically!
    if (hasActuallyDragged) {
      const { vw } = getSafeViewportDims();
      if (!isVerticalToolbar && (e.clientX <= 42 || e.clientX >= vw - 42)) {
        savedHorizontalPos = { left: dragStartLeft, top: dragStartTop };
        const side = (e.clientX >= vw / 2) ? 'right' : 'left';
        setToolbarDirection(true, {
          showToastNotify: true,
          smartGlide: true,
          targetSide: side,
          anchorClientY: e.clientY,
          customToast: 'Auto-Docked Vertically (Drag to top or click icon for Horizontal)'
        });
        return;
      }
      if (isVerticalToolbar && (e.clientY <= 38 && e.clientX > 70 && e.clientX < vw - 70)) {
        savedVerticalPos = { left: dragStartLeft, top: dragStartTop };
        setToolbarDirection(false, {
          showToastNotify: true,
          smartGlide: true,
          targetSide: 'top',
          anchorClientX: e.clientX,
          customToast: 'Auto-Docked Horizontally'
        });
        return;
      }
      const curRect = wrapper.getBoundingClientRect();
      if (isVerticalToolbar) {
        hasCustomVerticalPos = true;
        savedVerticalPos = { left: curRect.left, top: curRect.top };
      } else {
        hasCustomHorizontalPos = true;
        savedHorizontalPos = { left: curRect.left, top: curRect.top };
      }
      alignOpenPopouts();
      return;
    }

    // Quick click on grip: distinguish Single Click (Minimize) vs Double Click (Flip Orientation)
    if (!hasActuallyDragged && dist < 4 && duration < 280) {
      e.stopPropagation();
      const now = Date.now();
      if (now - lastDragHandleClickTime < 300) {
        // Double-click detected! Cancel pending minimize and flip orientation
        if (dragHandleClickTimer) {
          clearTimeout(dragHandleClickTimer);
          dragHandleClickTimer = null;
        }
        lastDragHandleClickTime = 0;
        setToolbarDirection(!isVerticalToolbar, { showToastNotify: true, smartGlide: true });
        return;
      }
      lastDragHandleClickTime = now;
      if (dragHandleClickTimer) clearTimeout(dragHandleClickTimer);
      dragHandleClickTimer = setTimeout(() => {
        dragHandleClickTimer = null;
        minimizeToolbarToPill();
      }, 230);
    }
  }

  dragHandle.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (dragHandleClickTimer) {
      clearTimeout(dragHandleClickTimer);
      dragHandleClickTimer = null;
    }
    lastDragHandleClickTime = 0;
  });

  dragHandle.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragHandleClickTimer) {
      clearTimeout(dragHandleClickTimer);
      dragHandleClickTimer = null;
    }
    setToolbarDirection(!isVerticalToolbar, { showToastNotify: true, smartGlide: true });
  });

  // Snapshot current toolbar geometry for background session sync
  function getToolbarGeometry() {
    try {
      const explicitL = wrapper ? parseFloat(wrapper.style.left) : NaN;
      const explicitT = wrapper ? parseFloat(wrapper.style.top) : NaN;
      const r = wrapper ? wrapper.getBoundingClientRect() : null;
      const cL = !isNaN(explicitL) ? explicitL : (r ? r.left : null);
      const cT = !isNaN(explicitT) ? explicitT : (r ? r.top : null);
      return {
        posX: (typeof cL === 'number' && !isNaN(cL)) ? Math.round(cL) : null,
        posY: (typeof cT === 'number' && !isNaN(cT)) ? Math.round(cT) : null,
        hasCustomPos: isVerticalToolbar ? hasCustomVerticalPos : hasCustomHorizontalPos,
        isVertical: !!isVerticalToolbar,
        dockRight: wrapper ? wrapper.classList.contains('df-dock-right') : false,
        drawSubTool: state.drawSubTool || 'pen',
        currentShapeTool: state.currentShapeTool || 'rect',
        color: state.color || '#FFE600',
        width: state.width || 4,
        highlighterColor: state.highlighterColor || '#FFE600',
        highlighterWidth: state.highlighterWidth || 28,
        highlighterMode: state.highlighterMode || 'freehand',
        fillShape: !!state.fillShape,
        stampType: state.stampType || 'heart',
        stampSize: state.stampSize || 'M'
      };
    } catch (_) {
      return {};
    }
  }

  function saveSessionState() {
    try {
      const explicitLeft = wrapper ? parseFloat(wrapper.style.left) : NaN;
      const explicitTop = wrapper ? parseFloat(wrapper.style.top) : NaN;
      const rect = wrapper ? wrapper.getBoundingClientRect() : null;
      const curLeft = !isNaN(explicitLeft) ? explicitLeft : (rect ? rect.left : null);
      const curTop = !isNaN(explicitTop) ? explicitTop : (rect ? rect.top : null);

      const payload = {
        active: !!state.active,
        minimized: minBadge ? minBadge.classList.contains('open') : false,
        tool: state.tool || 'cursor',
        url: ((typeof dfPersistNormalizeUrl === 'function') ? dfPersistNormalizeUrl() : String(location.href || '').split('#')[0]),
        drawSubTool: state.drawSubTool || 'pen',
        currentShapeTool: state.currentShapeTool || 'rect',
        stampType: state.stampType || 'heart',
        stampSize: state.stampSize || 'M',
        color: state.color || '#FFE600',
        width: state.width || 4,
        highlighterColor: state.highlighterColor || '#FFE600',
        highlighterWidth: state.highlighterWidth || 28,
        highlighterMode: state.highlighterMode || 'freehand',
        fillShape: !!state.fillShape,
        isVertical: !!isVerticalToolbar,
        dockRight: wrapper ? wrapper.classList.contains('df-dock-right') : false,
        posX: (state.active && typeof curLeft === 'number' && !isNaN(curLeft)) ? Math.round(curLeft) : null,
        posY: (state.active && typeof curTop === 'number' && !isNaN(curTop)) ? Math.round(curTop) : null,
        hasCustomPos: state.active ? (isVerticalToolbar ? hasCustomVerticalPos : hasCustomHorizontalPos) : false,
        uiScale: currentUiScale,
        theme: state.theme || 'light',
        updatedAt: Date.now()
      };
      setSessionOpenFlag(!!state.active);
      sessionStorage.setItem(SS_STATE_KEY, JSON.stringify(payload));
      if (chrome?.storage?.local) {
        chrome.storage.local.set({ df_active_session: payload });
      }
    } catch (_) {}
  }

  function loadSessionState() {
    try {
      const raw = sessionStorage.getItem(SS_STATE_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (_) {}
    return null;
  }

  function dfSessionIsSamePage(saved) {
    try {
      if (!saved || typeof saved !== 'object') return false;
      if (!saved.url) return true;
      const cur = (typeof dfPersistNormalizeUrl === 'function') ? dfPersistNormalizeUrl() : String(location.href || '').split('#')[0];
      return saved.url === cur;
    } catch (_) {}
    return false;
  }

  function applySessionSettings(saved) {
    if (!saved || typeof saved !== 'object') return;
    if (saved.color) state.color = saved.color;
    if (typeof saved.width === 'number' && !isNaN(saved.width)) {
      state.width = Math.max(1, Math.min(32, Math.round(saved.width)));
    }
    if (saved.highlighterColor) state.highlighterColor = saved.highlighterColor;
    if (typeof saved.highlighterWidth === 'number' && !isNaN(saved.highlighterWidth)) {
      state.highlighterWidth = Math.max(14, Math.min(60, Math.round(saved.highlighterWidth)));
    }
    if (saved.highlighterMode === 'line' || saved.highlighterMode === 'freehand') {
      state.highlighterMode = saved.highlighterMode;
    } else {
      state.highlighterMode = 'freehand';
    }
    shadow.getElementById('df-hl-opt-freehand')?.classList.toggle('active', state.highlighterMode === 'freehand');
    shadow.getElementById('df-hl-opt-line')?.classList.toggle('active', state.highlighterMode === 'line');
    if (saved.drawSubTool === 'pen' || saved.drawSubTool === 'vanishing') {
      state.drawSubTool = saved.drawSubTool;
    } else {
      state.drawSubTool = 'pen';
    }
    if (saved.currentShapeTool && isShapeTool(saved.currentShapeTool)) {
      state.currentShapeTool = saved.currentShapeTool;
    }
    if (saved.stampType) {
      state.stampType = saved.stampType;
      if (typeof updateStampToolbarButton === 'function') {
        updateStampToolbarButton();
      }
    }
    if (saved.stampSize && typeof setStampSize === 'function') {
      setStampSize(saved.stampSize);
    }
    if (typeof saved.fillShape === 'boolean') {
      state.fillShape = saved.fillShape;
      const ft = shadow.getElementById('df-fill-toggle');
      if (ft) ft.checked = saved.fillShape;
    }
    if (typeof updateColorSwatch === 'function') updateColorSwatch();
    if (typeof updateHighlighterPreview === 'function') updateHighlighterPreview();
    if (typeof updateDrawPreview === 'function') updateDrawPreview();
    if (typeof updateDrawToolbarButton === 'function') updateDrawToolbarButton();
    if (typeof updateShapesPreview === 'function') updateShapesPreview();
    if (typeof updateLaserPreview === 'function') updateLaserPreview();
    if (typeof saved.isVertical === 'boolean' && saved.isVertical !== isVerticalToolbar && typeof setToolbarDirection === 'function') {
      setToolbarDirection(saved.isVertical, { showToastNotify: false, smartGlide: false });
    }
  }

  // Complete Exit & Deactivate Engine
  function deactivateDrawFlow(showToastMsg = true) {
    state.active = false;
    hasCustomHorizontalPos = false;
    hasCustomVerticalPos = false;
    savedHorizontalPos = null;
    savedVerticalPos = null;
    if (wrapper) {
      wrapper.style.left = '';
      wrapper.style.top = '';
      wrapper.classList.remove('df-dock-right');
    }
    if (minBadge) {
      minBadge.classList.remove('open');
      minBadge.style.left = '';
      minBadge.style.top = '';
      minBadge.style.transform = '';
    }
    try {
      setSessionOpenFlag(false);
      if (chrome?.storage?.local) {
        chrome.storage.local.set({
          df_active_session: { active: false, updatedAt: Date.now() }
        });
      }
      saveSessionState();
    } catch (_) {}

    if (typeof tourAutoStartTimer !== 'undefined' && tourAutoStartTimer) {
      clearTimeout(tourAutoStartTimer);
      tourAutoStartTimer = null;
    }
    if (typeof tourRootEl !== 'undefined' && (tourRootEl || tourBackdropEl)) {
      endTour(false);
    }

    try { setSketchOpen(false); } catch (_) {}

    // 1. Hide toolbar and minimized pill
    wrapper.classList.add('hidden');
    wrapper.style.display = 'none';
    minBadge.classList.remove('open');

    // 2. Close all popouts
    shadow.getElementById('df-popout')?.classList.remove('open');
    shadow.getElementById('df-color-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-shapes-popout')?.classList.remove('open');
    shadow.getElementById('df-draw-popout')?.classList.remove('open');
    shadow.getElementById('df-draw-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-highlighter-popout')?.classList.remove('open');
    shadow.getElementById('df-highlighter-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-laser-popout')?.classList.remove('open');
    shadow.getElementById('df-laser-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-spotlight-popout')?.classList.remove('open');
    shadow.getElementById('df-spotlight-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-shape-picker-wrapper')?.classList.remove('open');
    shadow.getElementById('df-stamp-popout')?.classList.remove('open');
    shadow.getElementById('df-stamp-picker-wrapper')?.classList.remove('open');

    // 3. Deselect any active shape selection
    deselectShape();

    // 4. Switch tool to cursor / normal browsing mode
    state.highlighterMode = 'freehand';
    setTool('cursor');

    // 5. Remove all drawing cursor / active classes from documentElement
    document.documentElement.style.cursor = '';
    document.documentElement.classList.remove(
      'df-draw-active',
      'df-draw-eraser',
      'df-draw-text',
      'df-draw-vanishing',
      'df-draw-highlighter',
      'df-draw-star',
      'df-draw-laser',
      'df-over-clickable',
      'df-probe-native-cursor'
    );

    // 6. Hide & passthrough all SVG layers so everything disappears when closed
    const layers = document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg');
    layers.forEach(l => {
      l.style.display = 'none';
      l.classList.add('df-layer-passthrough');
      l.classList.remove('df-layer-active', 'df-cursor-eraser', 'df-cursor-highlighter', 'df-cursor-text', 'df-cursor-star', 'df-cursor-laser');
    });

    // 6b. Unsaved session drawings clear karo (Manual Save model: bina Save ke OFF→ON par fresh mile)
    // Save button wala snapshot storage me safe rahega, wapas ON par wahi restore hoga.
    try {
      layers.forEach(l => {
        const target = (typeof getDrawingTarget === 'function') ? getDrawingTarget(l) : l;
        while (target.firstChild) target.removeChild(target.firstChild);
      });
      state.undoStack = [];
      state.redoStack = [];
    } catch (_) {}

    // 7. Stop laser animation loop if running and clean up canvas
    if (laserAnimId) {
      cancelAnimationFrame(laserAnimId);
      laserAnimId = null;
    }
    laserHoverPos = null;
    laserRibbonPoints = [];
    laserSparks = [];
    laserShockwaves = [];
    if (laserCtx && laserCanvas) {
      laserCtx.clearRect(0, 0, laserCanvas.width, laserCanvas.height);
    }

    // 8. Clean up any open inline text editor
    shadow.querySelectorAll('.df-text-input-box, .df-text-editor-card').forEach(input => input.remove());

    // 9. Deactivate spotlight if active
    if (typeof setSpotlightActive === 'function') {
      setSpotlightActive(false);
    }

    // 10. Notify extension popup / background of status change
    try {
      chrome.runtime.sendMessage({ type: 'DRAWFLOW_STATUS_CHANGED', active: false });
    } catch (_) {}

    // 11. Show toast notification so user knows how to bring it back
    if (showToastMsg) {
      showToast('Drawly Closed');
    }
  }

  function activateDrawFlow(showToastMsg = true, isAutoResume = false, externalSession = null) {
    if (typeof host !== 'undefined' && host) {
      try {
        host.removeAttribute('data-df-dead');
        host.style.display = 'block';
      } catch (_) {}
    }
    if (!checkValidOrCleanup()) return;

    // Check if toolbar is ALREADY active, mounted, and visible:
    const isAlreadyActiveAndVisible = state.active && wrapper && !wrapper.classList.contains('hidden') && wrapper.style.visibility !== 'hidden';
    if (isAlreadyActiveAndVisible) {
      // If already active and visible, DO NOT re-trigger entrance animation or flicker!
      const saved = externalSession || loadSessionState();
      if (saved && isAutoResume) {
        applySessionSettings(saved);
      }
      return;
    }

    const saved = {
      ...(externalSession || loadSessionState() || {}),
      ...DF_PREFERRED_DEFAULTS
    };

    // 1. Purge any stale root elements without triggering exit clicks
    document.querySelectorAll('#drawflow-overlay-root').forEach(el => {
      if (el !== host) {
        try {
          el.setAttribute('data-df-dead', '1');
          el.remove();
        } catch (_) {}
      }
    });

    state.active = true;
    try {
      setSessionOpenFlag(true);
    } catch (_) {}

    // Theme: Default to white / light mode, or restore saved theme (NO dark mode flash!)
    const activeTheme = (saved && saved.theme) ? saved.theme : (state.theme || 'light');
    try { setDrawFlowTheme(activeTheme, false); } catch (_) {}

    // 2. Ensure host is firmly connected to DOM (prefer document.body) and visible
    const targetParent = document.body || document.documentElement;
    if (targetParent && (!host.isConnected || host.parentElement !== targetParent)) {
      try {
        targetParent.appendChild(host);
      } catch (_) {}
    }
    host.removeAttribute('data-df-dead');
    host.style.display = 'block';

    // 3. Ensure wrapper and minBadge are present in shadow
    if (!shadow.contains(wrapper)) {
      try { shadow.appendChild(wrapper); } catch (_) {}
    }
    if (!shadow.contains(minBadge)) {
      try { shadow.appendChild(minBadge); } catch (_) {}
    }

    const startMinimized = !!(isAutoResume && saved && saved.minimized);
    // 4. Freeze transitions & keep invisible while geometry & orientation are computed
    wrapper.classList.add('df-no-transition');
    wrapper.classList.remove('df-revealed');
    if (startMinimized) {
      wrapper.classList.add('hidden');
      wrapper.style.display = 'none';
      wrapper.style.visibility = 'hidden';
      minBadge.classList.add('open');
    } else {
      wrapper.style.visibility = 'hidden';
      wrapper.classList.remove('hidden');
      wrapper.style.display = '';
      minBadge.classList.remove('open');
    }

    if (!isAutoResume) {
      // Fresh manual activation after being turned OFF: clear any old drag/custom coordinates
      hasCustomHorizontalPos = false;
      hasCustomVerticalPos = false;
      savedHorizontalPos = null;
      savedVerticalPos = null;
      if (wrapper) {
        wrapper.style.left = '';
        wrapper.style.top = '';
      }
    }

    // 5. Pre-apply orientation & saved geometry before first paint
    if (saved && typeof saved.isVertical === 'boolean') {
      isVerticalToolbar = !!saved.isVertical;
      wrapper.classList.toggle('df-vertical', isVerticalToolbar);
      if (saved.dockRight) {
        wrapper.classList.add('df-dock-right');
      } else {
        wrapper.classList.remove('df-dock-right');
      }
      updateOrientButtonUI();
    }

    // 6. Pre-apply saved coordinates if present (only during active session auto-resume / refresh)
    if (isAutoResume && saved && typeof saved.posX === 'number' && typeof saved.posY === 'number' && !isNaN(saved.posX) && !isNaN(saved.posY)) {
      wrapper.style.left = `${Math.round(saved.posX)}px`;
      wrapper.style.top = `${Math.round(saved.posY)}px`;
      if (isVerticalToolbar) {
        hasCustomVerticalPos = !!saved.hasCustomPos;
      } else {
        hasCustomHorizontalPos = !!saved.hasCustomPos;
      }
    }

    // Ensure main SVG layer is created & connected to document.body
    getOrCreateSvgLayer(null);

    // Restore SVG layers visibility & clear any stale clip-path
    const layers = document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg');
    layers.forEach(l => {
      l.style.display = '';
      l.style.clipPath = '';
      try { if (typeof dfPersistObserveLayer === 'function') dfPersistObserveLayer(l); } catch (_) {}
    });
    if (typeof syncStickyTopHeadersZIndex === 'function') {
      syncStickyTopHeadersZIndex(true);
    }

    // Manually saved notes (Save button) wapas lao — ek baar per page load, bina toast ke
    try { if (typeof dfPersistRestoreNow === 'function') dfPersistRestoreNow(); } catch (_) {}

    if (isAutoResume && saved) {
      applySessionSettings(saved);
      const targetTool = (saved.tool && saved.tool !== 'cursor')
        ? saved.tool
        : (saved.drawSubTool || 'pen');
      setTool(targetTool);
    } else {
      // Apply the local defaults before the toolbar becomes visible.
      applySessionSettings(saved);
      state.highlighterMode = 'freehand';
      setTool('pen');
    }

    // 7. Measure natural dimensions and clamp to viewport with precision
    adaptToolbarToViewport({ recenterDefault: !isAutoResume });

    saveSessionState();

    if (startMinimized) {
      wrapper.classList.remove('df-no-transition');
      wrapper.classList.add('hidden');
      wrapper.style.display = 'none';
      wrapper.style.visibility = 'hidden';
      minBadge.classList.add('open');
      adaptToolbarToViewport();
    } else {
      // 8. Silky Apple Spring Entrance Reveal in ONE single continuous stroke
      // Force a single reflow while invisible so browser pre-bakes the layout
      void wrapper.offsetWidth;

      // Remove df-no-transition, activate df-revealed, and unhide in the same synchronous frame
      wrapper.classList.remove('df-no-transition');
      wrapper.classList.add('df-revealed');
      wrapper.style.visibility = '';

      // Clean up df-revealed class once entrance animation completes
      setTimeout(() => {
        wrapper.classList.remove('df-revealed');
      }, 360);
    }

    try {
      chrome.runtime.sendMessage({
        type: 'DRAWFLOW_STATUS_CHANGED',
        active: true,
        theme: state.theme,
        tool: state.tool,
        ...getToolbarGeometry()
      });
    } catch (_) {}

    if (showToastMsg && !startMinimized) {
      showToast('Drawly Activated');
    }

    // First-time interactive guided tour check (ONLY for brand-new users on their very first manual activation)
    // Local customization: tour disabled because most tools are hidden from the toolbar.
    if (false && !isAutoResume) {
      try {
        chrome.storage.local.get(['drawly_tour_done_v1', 'drawly_onboarding_shown'], (data) => {
          const isDone = !!(data?.drawly_tour_done_v1 || data?.drawly_onboarding_shown);
          const isSessionDone = sessionStorage.getItem('drawly_tour_done_session') === '1';
          const isLocalDone = localStorage.getItem('drawly_tour_done_v1') === '1';
          if (!isDone && !isSessionDone && !isLocalDone) {
            // Pre-emptively record that onboarding was offered so no other page/tab ever auto-triggers it
            if (chrome?.storage?.local) {
              chrome.storage.local.set({
                drawly_tour_done_v1: true,
                drawly_onboarding_shown: true
              }).catch(() => {});
            }
            try { sessionStorage.setItem('drawly_tour_done_session', '1'); } catch (_) {}
            try { localStorage.setItem('drawly_tour_done_v1', '1'); } catch (_) {}

            if (typeof tourAutoStartTimer !== 'undefined' && tourAutoStartTimer) {
              clearTimeout(tourAutoStartTimer);
            }
            tourAutoStartTimer = setTimeout(() => {
              tourAutoStartTimer = null;
              if (state.active && !tourRootEl) {
                startInteractiveTour(false);
              }
            }, 600);
          }
        });
      } catch (_) {}
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // ADVANCED GUIDED ONBOARDING TOUR SYSTEM (Spotlight Walkthrough)
  // ═══════════════════════════════════════════════════════════════════════

  // Toolbar children mapped to minimum tour step index for Progressive Reveal (16 steps)
  // Step 0 shows only drag handle. Each subsequent step reveals the next tool.
  const TOOLBAR_CHILD_STEPS = [
    0,  // 0: df-drag-handle
    1,  // 1: divider 1
    1,  // 2: df-color-picker-wrapper (Color Studio)
    2,  // 3: divider 2
    2,  // 4: df-highlighter-picker-wrapper (Highlighter)
    3,  // 5: df-draw-picker-wrapper (Draw Pen)
    4,  // 6: df-eraser-btn (Eraser)
    5,  // 7: divider 3
    5,  // 8: df-shape-picker-wrapper (Shapes)
    6,  // 9: df-stamp-picker-wrapper (Stickers)
    7,  // 10: df-text-btn (Text)
    8,  // 11: df-laser-picker-wrapper (Laser Pointer)
    9,  // 12: df-spotlight-picker-wrapper (Spotlight)
    10, // 13: divider 4
    10, // 14: df-undo-btn (Undo)
    10, // 15: df-redo-btn (Redo)
    11, // 16: df-camera-btn (Screenshot)
    12, // 17: df-save-btn (Auto-Save)
    13, // 18: df-trash-btn (Clear All)
    14, // 19: divider 5
    14, // 20: df-orient-btn (Orientation)
    15  // 21: df-exit-btn (Close)
  ];

  function updateTourToolStates(currentStepIndex) {
    const toolbar = shadow.querySelector('.df-toolbar');
    if (!toolbar) return;
    const children = Array.from(toolbar.children);
    children.forEach((el, idx) => {
      const minStep = (idx < TOOLBAR_CHILD_STEPS.length) ? TOOLBAR_CHILD_STEPS[idx] : 0;
      // All tools are always physically displayed (full toolbar visible, no display: none)
      el.style.display = '';
      el.style.visibility = '';

      if (el.classList.contains('df-divider')) {
        if (minStep <= currentStepIndex) {
          el.classList.add('df-tour-visited-divider');
        } else {
          el.classList.remove('df-tour-visited-divider');
        }
      } else {
        const btn = el.classList.contains('df-btn') ? el : el.querySelector('.df-btn') || el;
        if (minStep < currentStepIndex) {
          // Previously visited/revealed tools: illuminated
          el.classList.add('df-tour-visited-tool');
          btn.classList.add('df-tour-visited-tool');
        } else {
          // Upcoming tools: dim (halka dikhe)
          el.classList.remove('df-tour-visited-tool');
          btn.classList.remove('df-tour-visited-tool');
        }
      }
    });
  }

  function resetTourToolStates() {
    const toolbar = shadow.querySelector('.df-toolbar');
    if (!toolbar) return;
    Array.from(toolbar.children).forEach(el => {
      el.style.display = '';
      el.style.visibility = '';
      el.classList.remove('df-tour-visited-tool', 'df-tour-visited-divider', 'df-tour-active-tool');
    });
    toolbar.querySelectorAll('.df-tour-visited-tool, .df-tour-visited-divider, .df-tour-active-tool').forEach(el => {
      el.classList.remove('df-tour-visited-tool', 'df-tour-visited-divider', 'df-tour-active-tool');
      el.style.display = '';
      el.style.visibility = '';
    });
  }

  function closeAllTourPopouts() {
    shadow.querySelectorAll('.df-popout.open, .df-highlighter-popout.open, .df-draw-popout.open, .df-shape-popout.open, .df-stamp-popout.open, .df-laser-popout.open, .df-spotlight-popout.open').forEach(p => p.classList.remove('open'));
    shadow.querySelectorAll('.df-highlighter-picker-wrapper.open, .df-draw-picker-wrapper.open, .df-shape-picker-wrapper.open, .df-stamp-picker-wrapper.open, .df-laser-picker-wrapper.open, .df-spotlight-picker-wrapper.open').forEach(p => p.classList.remove('open'));
  }

  const TOUR_STEPS = [
    {
      id: 'df-drag-handle',
      icon: ICONS.drag,
      title: 'Move Toolbar',
      desc: 'Drag this to move the toolbar anywhere on your screen. Click it once to hide, or double-click to dock to the side.'
    },
    {
      id: 'df-color-btn',
      icon: ICONS.palette,
      title: 'Colors',
      desc: 'Choose any color to draw with, or make your own custom color with the slider.'
    },
    {
      id: 'df-highlighter-btn',
      icon: ICONS.highlighter,
      title: 'Highlighter',
      desc: 'Highlight important text and images without covering them up.'
    },
    {
      id: 'df-draw-btn',
      icon: ICONS.pen,
      title: 'Draw Pen',
      desc: 'Draw freehand on any webpage or video. You can also turn on disappearing ink that fades away.'
    },
    {
      id: 'df-eraser-btn',
      icon: ICONS.eraser,
      title: 'Eraser',
      desc: 'Click or drag over any drawing to erase it.'
    },
    {
      id: 'df-shape-btn',
      icon: ICONS.shapes,
      title: 'Shapes & Arrows',
      desc: 'Add neat boxes, circles, lines, and arrows to point things out.'
    },
    {
      id: 'df-stamp-btn',
      icon: ICONS.stampBadge,
      title: 'Stickers',
      desc: 'Drop quick checkmarks, stars, fire, and warning icons on the page. Double-click any sticker to remove it.'
    },
    {
      id: 'df-text-btn',
      icon: ICONS.text,
      title: 'Text Notes',
      desc: 'Click anywhere on the webpage to type notes.'
    },
    {
      id: 'df-laser-btn',
      icon: ICONS.laser,
      title: 'Laser Pointer',
      desc: 'Point and highlight anything on your screen with a glowing laser trail that fades away.'
    },
    {
      id: 'df-spotlight-btn',
      icon: ICONS.spotlight,
      title: 'Spotlight',
      desc: 'Darken the rest of the page to shine a bright light only on what you choose.'
    },
    {
      ids: ['df-undo-btn', 'df-redo-btn'],
      id: 'df-undo-btn',
      icon: ICONS.undoRedo,
      title: 'Undo & Redo',
      desc: 'Made a mistake? Click Undo to go back, or Redo to bring it back.'
    },
    {
      id: 'df-camera-btn',
      icon: ICONS.camera,
      title: 'Screenshot',
      desc: 'Take a picture of your screen with all your drawings and save it in one click.'
    },
    {
      id: 'df-save-btn',
      icon: ICONS.save,
      title: 'Save',
      desc: 'Your drawings stay saved on this page, even if you close or refresh it.'
    },
    {
      id: 'df-trash-btn',
      icon: ICONS.trash,
      title: 'Clear Screen',
      desc: 'Erase all drawings at once. You can always click Undo if done by mistake.'
    },
    {
      id: 'df-orient-btn',
      icon: ICONS.orientVertical,
      title: 'Side Dock',
      desc: 'Switch the toolbar between a top bar and a vertical side bar.'
    },
    {
      id: 'df-exit-btn',
      icon: ICONS.close,
      title: 'Close Drawly',
      desc: 'Close Drawly anytime. You can reopen it with 1 click from the extension icon.'
    }
  ];

  let activeTourIndex = 0;
  let tourBackdropEl = null;
  let tourRootEl = null;
  let isVibratingCard = false;
  let tourAutoStartTimer = null;

  function onTourKeydown(e) {
    if (!tourRootEl) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      endTour(false);
    } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
      e.preventDefault();
      if (activeTourIndex < TOUR_STEPS.length - 1) {
        activeTourIndex++;
        renderTourStep(activeTourIndex);
      } else {
        endTour(true);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (activeTourIndex > 0) {
        activeTourIndex--;
        renderTourStep(activeTourIndex);
      }
    }
  }

  function startInteractiveTour(force = false) {
    if (tourAutoStartTimer) {
      clearTimeout(tourAutoStartTimer);
      tourAutoStartTimer = null;
    }
    isVibratingCard = false;

    if (tourRootEl) {
      try { tourRootEl.remove(); } catch (_) {}
      tourRootEl = null;
    }
    if (tourBackdropEl) {
      try { tourBackdropEl.remove(); } catch (_) {}
      tourBackdropEl = null;
    }

    if (!force) {
      try {
        const done = sessionStorage.getItem('drawly_tour_done_session') || localStorage.getItem('drawly_tour_done_v1');
        if (done === '1') return;
      } catch (_) {}
      if (chrome?.storage?.local) {
        chrome.storage.local.set({
          drawly_tour_done_v1: true,
          drawly_onboarding_shown: true
        }).catch(() => {});
      }
      try { sessionStorage.setItem('drawly_tour_done_session', '1'); } catch (_) {}
      try { localStorage.setItem('drawly_tour_done_v1', '1'); } catch (_) {}
    } else {
      try {
        sessionStorage.removeItem('drawly_tour_done_session');
      } catch (_) {}
    }

    // Ensure Drawly toolbar is active and unhidden
    if (!state.active) {
      activateDrawFlow(false);
    }

    // Guarantee host element is firmly mounted in DOM and visible
    const targetParent = document.body || document.documentElement;
    if (targetParent && (!host.isConnected || host.parentElement !== targetParent)) {
      try { targetParent.appendChild(host); } catch (_) {}
    }
    host.removeAttribute('data-df-dead');
    host.style.display = 'block';

    // Ensure wrapper is attached to shadow, unhidden, and minBadge closed
    if (!shadow.contains(wrapper)) {
      try { shadow.appendChild(wrapper); } catch (_) {}
    }
    if (minBadge) {
      minBadge.classList.remove('open');
    }
    wrapper.classList.remove('hidden');
    wrapper.style.display = '';

    // Switch to horizontal layout if currently vertical for clean progressive walkthrough
    if (isVerticalToolbar) {
      setToolbarDirection(false, { smartGlide: false, showToastNotify: false });
    }

    closeAllTourPopouts();

    // Ensure entire toolbar is in normal display and centered cleanly
    resetTourToolStates();

    // Disable transition on wrapper during recenter so it snaps directly to center with ZERO drift
    const savedWrapperTransition = wrapper.style.transition;
    wrapper.style.transition = 'none';
    wrapper.classList.remove('df-morphing');
    hasCustomHorizontalPos = false;
    hasCustomVerticalPos = false;
    savedHorizontalPos = null;
    savedVerticalPos = null;

    adaptToolbarToViewport({ recenterDefault: true });
    void wrapper.offsetWidth;

    activeTourIndex = 0;
    createTourElements();

    // Prevent spotlight box and card from sliding from (0,0) on first render
    const spotBox = tourRootEl?.querySelector('#df-tour-spotlight-box');
    const card = tourRootEl?.querySelector('#df-tour-card');
    if (spotBox) spotBox.style.transition = 'none';
    if (card) card.style.transition = 'none';

    renderTourStep(0);
    if (card) void card.offsetWidth;
    if (spotBox) void spotBox.offsetWidth;

    // Use double rAF to guarantee sub-pixel layout is 100% settled, then re-enable smooth step-to-step transitions
    requestAnimationFrame(() => {
      if (activeTourIndex === 0 && tourRootEl) {
        renderTourStep(0);
      }
      requestAnimationFrame(() => {
        if (activeTourIndex === 0 && tourRootEl) {
          renderTourStep(0);
        }
        if (spotBox) spotBox.style.transition = '';
        if (card) card.style.transition = '';
        wrapper.style.transition = savedWrapperTransition;
      });
    });

    window.removeEventListener('resize', onTourReposition);
    window.removeEventListener('scroll', onTourReposition);
    window.removeEventListener('keydown', onTourKeydown);

    window.addEventListener('resize', onTourReposition, { passive: true });
    window.addEventListener('scroll', onTourReposition, { passive: true });
    window.addEventListener('keydown', onTourKeydown);
  }

  function pulseTourCardAttention() {
    const card = tourRootEl?.querySelector('#df-tour-card');
    if (!card || isVibratingCard) return;

    isVibratingCard = true;

    if (typeof card.animate === 'function') {
      const anim = card.animate([
        {
          transform: 'scale3d(1, 1, 1)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.72), 0 0 1px rgba(0, 122, 255, 0.35)'
        },
        {
          // 1. Soft fluid squash inward
          transform: 'scale3d(0.965, 0.985, 1)',
          boxShadow: '0 16px 38px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(0, 122, 255, 0.2)',
          offset: 0.26
        },
        {
          // 2. Smooth jelly stretch & royal blue ambient halo
          transform: 'scale3d(1.022, 0.985, 1)',
          boxShadow: '0 28px 65px rgba(0, 0, 0, 0.78), 0 0 0 2.5px rgba(0, 122, 255, 0.32), 0 0 22px rgba(0, 122, 255, 0.4)',
          offset: 0.55
        },
        {
          // 3. Fluid counter-balance
          transform: 'scale3d(0.990, 1.012, 1)',
          boxShadow: '0 26px 62px rgba(0, 0, 0, 0.74), 0 0 0 1.5px rgba(0, 122, 255, 0.2), 0 0 12px rgba(0, 122, 255, 0.2)',
          offset: 0.75
        },
        {
          // 4. Subtle dampening
          transform: 'scale3d(1.004, 0.997, 1)',
          offset: 0.88
        },
        {
          // 5. Rest state
          transform: 'scale3d(1, 1, 1)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.72), 0 0 1px rgba(0, 122, 255, 0.35)',
          offset: 1.0
        }
      ], {
        duration: 680,
        easing: 'cubic-bezier(0.22, 0.9, 0.32, 1)'
      });

      const unlock = () => {
        isVibratingCard = false;
      };
      anim.onfinish = unlock;
      anim.oncancel = unlock;
    } else {
      card.classList.add('df-card-bounce');
      setTimeout(() => {
        card.classList.remove('df-card-bounce');
        isVibratingCard = false;
      }, 690);
    }
  }

  function createTourElements() {
    // 1. Standalone Ambient Backdrop (z-index: 2147483640 - strictly BEHIND toolbar at z-index 2147483647)
    tourBackdropEl = document.createElement('div');
    tourBackdropEl.className = 'df-tour-backdrop';
    tourBackdropEl.id = 'df-tour-backdrop';
    const triggerEvt = window.PointerEvent ? 'pointerdown' : 'mousedown';
    ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu'].forEach(evt => {
      tourBackdropEl.addEventListener(evt, (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (evt === triggerEvt) {
          pulseTourCardAttention();
        }
      });
    });
    shadow.appendChild(tourBackdropEl);

    // 2. Tour Overlay UI (z-index: 2147483650 - strictly ABOVE toolbar)
    tourRootEl = document.createElement('div');
    tourRootEl.className = 'df-tour-root';
    tourRootEl.id = 'df-tour-root';

    tourRootEl.innerHTML = `
      <div class="df-tour-spotlight-box" id="df-tour-spotlight-box"></div>
      <div class="df-tour-card df-card-entering" id="df-tour-card">
        <div class="df-tour-card-header">
          <div class="df-tour-step-badge">
            <span>STEP</span>
            <span id="df-tour-step-current">1</span>
            <span>OF</span>
            <span id="df-tour-step-total">${TOUR_STEPS.length}</span>
          </div>
          <div class="df-tour-progress-dots" id="df-tour-dots"></div>
          <button class="df-tour-close-btn" id="df-tour-close-btn" type="button" title="Close tour (Esc)">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="df-tour-body">
          <div class="df-tour-title-row">
            <span class="df-tour-icon" id="df-tour-icon"></span>
            <h3 class="df-tour-title" id="df-tour-title"></h3>
          </div>
          <p class="df-tour-desc" id="df-tour-desc"></p>
        </div>
        <div class="df-tour-footer">
          <button class="df-tour-btn df-tour-btn-skip" id="df-tour-skip-btn" type="button">Skip</button>
          <div class="df-tour-nav-btns">
            <button class="df-tour-btn df-tour-btn-back" id="df-tour-back-btn" type="button">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
              <span>Back</span>
            </button>
            <button class="df-tour-btn df-tour-btn-next" id="df-tour-next-btn" type="button">
              <span>Next</span>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;

    shadow.appendChild(tourRootEl);

    const initialCard = tourRootEl.querySelector('#df-tour-card');
    if (initialCard) {
      initialCard.addEventListener('animationend', () => {
        initialCard.classList.remove('df-card-entering');
      }, { once: true });
      setTimeout(() => {
        initialCard?.classList.remove('df-card-entering');
      }, 300);
    }

    // 3. Spotlight annotation box click guard: intercepts clicks on the active tool bezel so buttons underneath don't fire
    const spotBox = tourRootEl.querySelector('#df-tour-spotlight-box');
    if (spotBox) {
      ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu'].forEach(evt => {
        spotBox.addEventListener(evt, (e) => {
          e.stopPropagation();
          e.preventDefault();
          if (evt === triggerEvt) {
            pulseTourCardAttention();
          }
        });
      });
    }

    // Event listeners
    const closeBtn = tourRootEl.querySelector('#df-tour-close-btn');
    closeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      endTour(false);
    });

    const skipBtn = tourRootEl.querySelector('#df-tour-skip-btn');
    skipBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      endTour(false);
    });

    const backBtn = tourRootEl.querySelector('#df-tour-back-btn');
    backBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activeTourIndex > 0) {
        activeTourIndex--;
        renderTourStep(activeTourIndex);
      }
    });

    const nextBtn = tourRootEl.querySelector('#df-tour-next-btn');
    nextBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activeTourIndex < TOUR_STEPS.length - 1) {
        activeTourIndex++;
        renderTourStep(activeTourIndex);
      } else {
        endTour(true);
      }
    });
  }

  function getTourTargetEl(id) {
    if (!shadow || !id) return null;
    try {
      if (typeof shadow.getElementById === 'function') {
        const el = shadow.getElementById(id);
        if (el) return el;
      }
    } catch (_) {}
    try {
      return shadow.querySelector(`#${CSS.escape ? CSS.escape(id) : id}`);
    } catch (_) {
      return null;
    }
  }

  function renderTourStep(index) {
    if (!tourRootEl) return;
    const step = TOUR_STEPS[index];
    if (!step) return;

    const targetIds = (step.ids && step.ids.length) ? step.ids : [step.id];
    let targetEls = targetIds.map(id => getTourTargetEl(id)).filter(Boolean);
    if (!targetEls.length) {
      const fallback = getTourTargetEl('df-toolbar') || wrapper;
      if (fallback) targetEls = [fallback];
    }
    if (!targetEls.length) return;

    // 1. Update visited/dim states across full toolbar (upcoming tools stay softly dimmed)
    updateTourToolStates(index);

    // 2. Elevate active tool(s) (100% full brightness, un-dimmed, single spotlight border)
    shadow.querySelectorAll('.df-tour-active-tool').forEach(el => el.classList.remove('df-tour-active-tool'));
    targetEls.forEach(el => {
      el.classList.add('df-tour-active-tool');
      el.classList.remove('df-tour-visited-tool');
      const innerBtn = el.classList.contains('df-btn') ? el : el.querySelector('.df-btn');
      if (innerBtn) {
        innerBtn.classList.add('df-tour-active-tool');
        innerBtn.classList.remove('df-tour-visited-tool');
      }
    });
    wrapper.classList.add('df-tour-in-progress');

    // 3. Move crisp minimalist Apple spotlight bezel frame smoothly on top of toolbar
    let minTop = Infinity;
    let minLeft = Infinity;
    let maxBottom = -Infinity;
    let maxRight = -Infinity;

    targetEls.forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        if (rect.top < minTop) minTop = rect.top;
        if (rect.left < minLeft) minLeft = rect.left;
        if (rect.bottom > maxBottom) maxBottom = rect.bottom;
        if (rect.right > maxRight) maxRight = rect.right;
      }
    });

    if (!Number.isFinite(minTop) || !Number.isFinite(minLeft)) {
      const wrapRect = wrapper.getBoundingClientRect();
      if (wrapRect.width > 0 && wrapRect.height > 0) {
        minTop = wrapRect.top;
        minLeft = wrapRect.left;
        maxBottom = wrapRect.top + wrapRect.height;
        maxRight = wrapRect.left + wrapRect.width;
      } else {
        const vw = window.innerWidth;
        minLeft = Math.round(vw / 2 - 160);
        maxRight = Math.round(vw / 2 + 160);
        minTop = 16;
        maxBottom = 60;
      }
    }

    const unionWidth = Math.max(20, maxRight - minLeft);
    const unionHeight = Math.max(20, maxBottom - minTop);
    const pad = 2;
    const spotBox = tourRootEl.querySelector('#df-tour-spotlight-box');
    if (spotBox) {
      spotBox.style.display = 'block';
      spotBox.style.opacity = '1';
      spotBox.style.top = `${Math.round(minTop - pad)}px`;
      spotBox.style.left = `${Math.round(minLeft - pad)}px`;
      spotBox.style.width = `${Math.round(unionWidth + pad * 2)}px`;
      spotBox.style.height = `${Math.round(unionHeight + pad * 2)}px`;
      spotBox.style.borderRadius = (step.id === 'df-drag-handle') ? '8px' : (unionWidth > 48 ? '10px' : '8px');
      spotBox.classList.toggle('df-spotlight-exit', step.id === 'df-exit-btn');
    }

    // 4. Update step badge & texts (100% clean SVG icons, zero emojis)
    const currentEl = tourRootEl.querySelector('#df-tour-step-current');
    const totalEl = tourRootEl.querySelector('#df-tour-step-total');
    const iconEl = tourRootEl.querySelector('#df-tour-icon');
    const titleEl = tourRootEl.querySelector('#df-tour-title');
    const descEl = tourRootEl.querySelector('#df-tour-desc');
    const backBtn = tourRootEl.querySelector('#df-tour-back-btn');
    const nextBtn = tourRootEl.querySelector('#df-tour-next-btn');

    if (currentEl) currentEl.textContent = String(index + 1);
    if (totalEl) totalEl.textContent = String(TOUR_STEPS.length);
    if (iconEl) {
      iconEl.innerHTML = step.icon;
      iconEl.classList.toggle('df-exit-step-icon', step.id === 'df-exit-btn');
    }
    if (titleEl) titleEl.textContent = step.title;
    if (descEl) descEl.textContent = step.desc;

    // 5. Update dots
    const dotsContainer = tourRootEl.querySelector('#df-tour-dots');
    if (dotsContainer) {
      dotsContainer.innerHTML = '';
      TOUR_STEPS.forEach((_, i) => {
        const dot = document.createElement('span');
        dot.className = `df-tour-dot ${i === index ? 'active' : ''}`;
        dot.title = `Step ${i + 1}: ${TOUR_STEPS[i].title}`;
        dot.addEventListener('click', (e) => {
          e.stopPropagation();
          activeTourIndex = i;
          renderTourStep(i);
        });
        dotsContainer.appendChild(dot);
      });
      const activeDot = dotsContainer.children[index];
      if (activeDot && dotsContainer.scrollTo) {
        dotsContainer.scrollTo({
          left: activeDot.offsetLeft - dotsContainer.offsetWidth / 2 + 10,
          behavior: 'smooth'
        });
      }
    }

    // 6. Update nav buttons (clean text & SVG arrows, zero emojis)
    if (backBtn) {
      backBtn.style.display = (index === 0) ? 'none' : 'inline-flex';
    }
    if (nextBtn) {
      if (index === TOUR_STEPS.length - 1) {
        nextBtn.innerHTML = `<span>Start Drawing</span> <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;
        nextBtn.classList.add('finish');
      } else {
        nextBtn.innerHTML = `<span>Next</span> <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`;
        nextBtn.classList.remove('finish');
      }
    }

    // 7. Position floating tooltip card safely inside viewport
    const card = tourRootEl.querySelector('#df-tour-card');
    if (card) {
      const cardW = card.offsetWidth || 336;
      const cardH = card.offsetHeight || 160;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // Position below the button with safe margin; flip above if near bottom
      let top = maxBottom + pad + 12;
      if (top + cardH > vh - 16) {
        top = Math.max(16, minTop - pad - cardH - 12);
      }
      let left = (minLeft + unionWidth / 2) - (cardW / 2);
      left = Math.max(16, Math.min(vw - cardW - 16, left));

      card.style.top = `${Math.round(top)}px`;
      card.style.left = `${Math.round(left)}px`;
    }
  }

  function onTourReposition() {
    if (tourRootEl) {
      renderTourStep(activeTourIndex);
    }
  }

  function endTour(completed = false) {
    if (!tourRootEl && !tourBackdropEl) return;
    isVibratingCard = false;
    window.removeEventListener('resize', onTourReposition);
    window.removeEventListener('scroll', onTourReposition);
    window.removeEventListener('keydown', onTourKeydown);

    // 1. Restore all toolbar tools to full brightness & interactive mode
    resetTourToolStates();

    shadow.querySelectorAll('.df-tour-active-tool').forEach(el => el.classList.remove('df-tour-active-tool'));
    wrapper.classList.remove('df-tour-in-progress');

    // 2. Ensure Drawly toolbar & state are fully active, visible and un-minimized
    state.active = true;
    try { setSessionOpenFlag(true); } catch (_) {}
    wrapper.classList.remove('hidden');
    wrapper.style.display = '';
    if (minBadge) minBadge.classList.remove('open');
    adaptToolbarToViewport();
    saveSessionState();

    try {
      chrome.runtime.sendMessage({
        type: 'DRAWFLOW_STATUS_CHANGED',
        active: true,
        theme: state.theme,
        tool: state.tool,
        ...getToolbarGeometry()
      });
    } catch (_) {}

    // 3. Gracefully fade out tour backdrop and UI
    if (tourBackdropEl) {
      tourBackdropEl.style.transition = 'opacity 0.2s ease';
      tourBackdropEl.style.opacity = '0';
      tourBackdropEl.style.pointerEvents = 'none';
    }
    if (tourRootEl) {
      tourRootEl.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      tourRootEl.style.opacity = '0';
      tourRootEl.style.pointerEvents = 'none';
    }

    setTimeout(() => {
      tourBackdropEl?.remove();
      tourBackdropEl = null;
      tourRootEl?.remove();
      tourRootEl = null;
    }, 220);

    try {
      sessionStorage.setItem('drawly_tour_done_session', '1');
      localStorage.setItem('drawly_tour_done_v1', '1');
      if (chrome?.storage?.local) {
        chrome.storage.local.set({
          drawly_tour_done_v1: true,
          drawly_onboarding_shown: true
        }).catch(() => {});
      }
    } catch (_) {}

    // 4. Always activate Drawly and trigger the bottom 'Drawly Activated' toast notification
    showToast('Drawly Activated');
  }

  // Tour Safety Guard: Intercept & block all pointer/mouse interactions on the entire toolbar during the feature tour
  const tourTriggerEvt = window.PointerEvent ? 'pointerdown' : 'mousedown';
  ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu'].forEach(evtType => {
    wrapper.addEventListener(evtType, (e) => {
      if (tourRootEl || wrapper.classList.contains('df-tour-in-progress')) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        e.preventDefault();
        if (evtType === tourTriggerEvt) {
          pulseTourCardAttention();
        }
      }
    }, true); // useCapture: true ensures it intercepts BEFORE any child button or drag listener
  });

  // Complete Exit Button (Toolbar)
  const exitBtn = shadow.getElementById('df-exit-btn');
  if (exitBtn) {
    exitBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deactivateDrawFlow(true);
    });
  }

  // ═══════════════════════════════════════════════════════════════════════
  // MINIMIZED BADGE CONTROLLER (Mousepad & Mouse Optimized)
  // • Long Click / Drag: Moves badge anywhere across the screen
  // • Quick Click: Expands / Restores toolbar
  // • Close Button: Completely exits Drawly
  // ═══════════════════════════════════════════════════════════════════════

  let isDraggingMinBadge = false;
  let minBadgeStartX = 0;
  let minBadgeStartY = 0;
  let minBadgeStartLeft = 0;
  let minBadgeStartTop = 0;
  let minBadgeStartTime = 0;
  let minBadgeHasDragged = false;

  minBadge.setAttribute('data-tip', 'Drag: Move anywhere • Click: Expand Drawly');

  minBadge.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target && (e.target.id === 'df-min-close-btn' || e.target.closest('#df-min-close-btn'))) return;

    isDraggingMinBadge = true;
    minBadgeHasDragged = false;
    minBadgeStartTime = Date.now();
    minBadgeStartX = e.clientX;
    minBadgeStartY = e.clientY;

    const rect = minBadge.getBoundingClientRect();
    minBadgeStartLeft = rect.left;
    minBadgeStartTop = rect.top;

    minBadge.style.left = `${minBadgeStartLeft}px`;
    minBadge.style.top = `${minBadgeStartTop}px`;
    minBadge.style.transform = 'none';

    minBadge.classList.add('dragging');

    window.addEventListener('pointermove', onMinBadgePointerMove, { passive: false });
    window.addEventListener('pointerup', onMinBadgePointerUp);
    window.addEventListener('pointercancel', onMinBadgePointerUp);

    e.preventDefault();
    e.stopPropagation();
  });

  function onMinBadgePointerMove(e) {
    if (!isDraggingMinBadge) return;
    const dx = e.clientX - minBadgeStartX;
    const dy = e.clientY - minBadgeStartY;
    const dist = Math.hypot(dx, dy);

    if (dist >= 3 || (Date.now() - minBadgeStartTime > 140 && dist >= 1)) {
      minBadgeHasDragged = true;
    }

    if (minBadgeHasDragged) {
      const { vw, vh, safeMargin } = getSafeViewportDims();
      const rect = minBadge.getBoundingClientRect();
      const maxLeft = Math.max(safeMargin, vw - rect.width - safeMargin);
      const maxTop = Math.max(safeMargin, vh - rect.height - safeMargin);

      const targetLeft = Math.max(safeMargin, Math.min(maxLeft, minBadgeStartLeft + dx));
      const targetTop = Math.max(safeMargin, Math.min(maxTop, minBadgeStartTop + dy));

      minBadge.style.left = `${targetLeft}px`;
      minBadge.style.top = `${targetTop}px`;
    }
  }

  function onMinBadgePointerUp(e) {
    if (!isDraggingMinBadge) return;
    isDraggingMinBadge = false;

    window.removeEventListener('pointermove', onMinBadgePointerMove);
    window.removeEventListener('pointerup', onMinBadgePointerUp);
    window.removeEventListener('pointercancel', onMinBadgePointerUp);

    minBadge.classList.remove('dragging');

    const duration = Date.now() - minBadgeStartTime;
    const dist = Math.hypot(e.clientX - minBadgeStartX, e.clientY - minBadgeStartY);

    // If it was a quick click without dragging -> Expand Toolbar!
    if (!minBadgeHasDragged && dist < 4 && duration < 280) {
      e.stopPropagation();
      wrapper.classList.remove('hidden');
      wrapper.style.display = '';
      minBadge.classList.remove('open');
      adaptToolbarToViewport();
      saveSessionState();
    }
  }

  const minCloseBtn = shadow.getElementById('df-min-close-btn');
  if (minCloseBtn) {
    minCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deactivateDrawFlow(true);
    });
  }

  // Spotlight Toolbar & Popout Event Listeners
  const spotToolbarBtn = shadow.getElementById('df-spotlight-btn');
  if (spotToolbarBtn) {
    spotToolbarBtn.addEventListener('click', (e) => {
      // If chevron was clicked, don't toggle spotlight - let chevron handle it
      if (e.target && e.target.closest && e.target.closest('.df-chevron-trigger')) return;
      const chevronEl = spotToolbarBtn.querySelector('.df-chevron-trigger');
      if (chevronEl) {
        const chevRect = chevronEl.getBoundingClientRect();
        if (chevRect.width > 0 && e.clientX >= chevRect.left) {
          e.stopPropagation();
          e.preventDefault();
          chevronEl.click();
          return;
        }
      }
      e.stopPropagation();
      toggleSpotlight();
    });
  }

  // Spotlight Chevron Trigger - opens/toggles the Studio Popout
  const spotlightChevronTrigger = shadow.getElementById('df-spotlight-chevron-trigger');
  if (spotlightChevronTrigger) {
    spotlightChevronTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const spotPop = shadow.getElementById('df-spotlight-popout');
      const spotWrap = shadow.getElementById('df-spotlight-picker-wrapper');
      const willOpen = !spotPop?.classList.contains('open');

      closeAllPopouts();

      spotPop?.classList.toggle('open', willOpen);
      spotWrap?.classList.toggle('open', willOpen);
      if (willOpen && typeof alignOpenPopouts === 'function') {
        alignOpenPopouts();
      }
    });
  }

  // Spotlight Popout - Mode Row
  const spotPopoutModeRow = shadow.getElementById('df-spotlight-mode-row');
  if (spotPopoutModeRow) {
    spotPopoutModeRow.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const mode = btn.getAttribute('data-mode');
        if (!state.spotlightActive) {
          state.spotlightMode = mode;
          setSpotlightActive(true);
        } else {
          setSpotlightMode(mode);
        }
      });
    });
  }

  // Spotlight Popout - Size Slider
  const spotSizeSlider = shadow.getElementById('df-spotlight-size-slider');
  if (spotSizeSlider) {
    spotSizeSlider.addEventListener('input', (e) => {
      e.stopPropagation();
      const val = parseInt(e.target.value);
      state.spotlightRadius = val;
      const sizeValEl = shadow.getElementById('df-spotlight-size-val');
      const headerValEl = shadow.getElementById('df-spotlight-header-val');
      if (sizeValEl) sizeValEl.textContent = `${val}px`;
      if (headerValEl) headerValEl.textContent = `${val}px`;
      if (!state.spotlightActive) setSpotlightActive(true);
      else updateSpotlightView();
    });
  }

  // Spotlight Popout - Dim Slider
  const spotDimSlider = shadow.getElementById('df-spotlight-dim-slider');
  if (spotDimSlider) {
    spotDimSlider.addEventListener('input', (e) => {
      e.stopPropagation();
      const val = parseInt(e.target.value);
      state.spotlightDim = val / 100;
      const dimValEl = shadow.getElementById('df-spotlight-dim-val');
      if (dimValEl) dimValEl.textContent = `${val}%`;
      if (!state.spotlightActive) setSpotlightActive(true);
      else updateSpotlightView();
    });
  }

  // Undo / Redo
  shadow.getElementById('df-undo-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    undo();
  });
  shadow.getElementById('df-redo-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    redo();
  });

  // Undo cap 100: sirf last 100 actions yaad rahenge, memory halki rahegi. Clear single-action: Trash ek hi undo banega.
  const DF_UNDO_CAP = 100;
  function dfTrimStack(arr) {
    try {
      if (arr && arr.length > DF_UNDO_CAP) arr.splice(0, arr.length - DF_UNDO_CAP);
    } catch (_) {}
  }
  function dfPushUndo(action) {
    try {
      Array.prototype.push.call(state.undoStack, action);
      dfTrimStack(state.undoStack);
    } catch (_) {}
  }
  function dfPushRedo(action) {
    try {
      Array.prototype.push.call(state.redoStack, action);
      dfTrimStack(state.redoStack);
    } catch (_) {}
  }

  function undo() {
    if (state.undoStack.length === 0) return;
    const action = state.undoStack.pop();
    if (action.type === 'clear-all' && action.items) {
      try {
        if (selectedShape) deselectShape();
        action.items.forEach((it) => {
          try { if (it && it.parent && it.element) it.parent.appendChild(it.element); } catch (_) {}
        });
      } catch (_) {}
      dfPushRedo(action);
    } else if (action.type === 'create') {
      if (selectedShape === action.element) deselectShape();
      action.element.remove();
      dfPushRedo(action);
    } else if (action.type === 'delete') {
      if (action.undo) {
        action.undo();
      } else {
        action.parent.appendChild(action.element);
        selectShape(action.element);
      }
      dfPushRedo(action);
    } else if (action.type === 'modify') {
      action.undo();
      dfPushRedo(action);
      if (selectedShape === action.element) updateSelectionBox();
    } else if (action.type === 'replace') {
      if (selectedShape === action.newElement) deselectShape();
      action.newElement.remove();
      action.parent.appendChild(action.oldElement);
      dfPushRedo(action);
    } else if (action.type === 'clear-stars' || action.type === 'cluster-delete') {
      action.undo();
      dfPushRedo(action);
    }
    showToast('Undo');
  }

  function redo() {
    if (state.redoStack.length === 0) return;
    const action = state.redoStack.pop();
    if (action.type === 'clear-all' && action.items) {
      try {
        if (selectedShape) deselectShape();
        action.items.forEach((it) => {
          try { if (it && it.element) it.element.remove(); } catch (_) {}
        });
      } catch (_) {}
      dfPushUndo(action);
    } else if (action.type === 'create') {
      action.parent.appendChild(action.element);
      dfPushUndo(action);
      selectShape(action.element);
    } else if (action.type === 'delete') {
      if (action.redo) {
        action.redo();
      } else {
        if (selectedShape === action.element) deselectShape();
        action.element.remove();
      }
      dfPushUndo(action);
    } else if (action.type === 'modify') {
      action.redo();
      dfPushUndo(action);
      if (selectedShape === action.element) updateSelectionBox();
    } else if (action.type === 'replace') {
      if (selectedShape === action.oldElement) deselectShape();
      action.oldElement.remove();
      action.parent.appendChild(action.newElement);
      dfPushUndo(action);
    } else if (action.type === 'clear-stars' || action.type === 'cluster-delete') {
      action.redo();
      dfPushUndo(action);
    }
    showToast('Redo');
  }

  // Clear All single-action (canvas + is page ka saved notes bhi delete taaki purana wapas na aaye) — 1 Undo me sab wapas
  shadow.getElementById('df-trash-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    // 画布模式下：只清空画布笔迹，不动普通页面的 SVG 笔迹和已保存内容
    if (sketchOpen) {
      if (clearSketchBoard()) showToast('画布已清空');
      return;
    }
    try { clearActiveVanishingCluster(); } catch (_) {}
    try { if (selectedShape) deselectShape(); } catch (_) {}
    const layers = document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg');
    const clearedItems = [];
    layers.forEach(layer => {
      const target = getDrawingTarget(layer);
      while (target.firstChild) {
        try { clearedItems.push({ element: target.firstChild, parent: target }); } catch (_) {}
        target.removeChild(target.firstChild);
      }
    });
    const clearedCount = clearedItems.length;
    if (clearedCount > 0) {
      try { state.redoStack = []; } catch (_) {}
      dfPushUndo({ type: 'clear-all', items: clearedItems });
    }
    try { if (typeof dfPersistDeleteSaved === 'function') dfPersistDeleteSaved(); } catch (_) {}
    const sketchCleared = clearSketchBoard();
    if (clearedCount > 0 || sketchCleared) showToast('All cleared');
  });

  // ═══════════════════════════════════════════════════════════════════════
  // LOCAL CUSTOMIZATION: SKETCH BOARD
  // A semi-transparent white sheet fixed over the viewport. While open it blocks
  // every click to the page, and the pen draws on its own canvas instead.
  // ═══════════════════════════════════════════════════════════════════════
  let sketchBoard = null;
  let sketchCanvas = null;
  let sketchCtx = null;
  let sketchOpen = false;
  let sketchStroke = null;
  let sketchHasInk = false;
  let sketchTransparency = 40; // percent: 0 = solid white, 95 = almost invisible
  let sketchOpacityInput = null;
  let sketchOpacityLabel = null;

  try {
    chrome.storage.local.get(['df_sketch_transparency'], (data) => {
      const v = Number(data && data.df_sketch_transparency);
      if (!isNaN(v) && v >= 0 && v <= 95) {
        sketchTransparency = v;
        applySketchOpacity();
      }
    });
  } catch (_) {}

  function applySketchOpacity() {
    if (sketchBoard) {
      const alpha = (100 - sketchTransparency) / 100;
      sketchBoard.style.setProperty('background', `rgba(208, 208, 208, ${alpha})`, 'important');
    }
    if (sketchOpacityInput) sketchOpacityInput.value = String(sketchTransparency);
    if (sketchOpacityLabel) sketchOpacityLabel.textContent = sketchTransparency + '%';
  }

  function buildSketchOpacityPanel() {
    const panel = document.createElement('div');
    panel.style.cssText = 'position: absolute !important; left: 50% !important; bottom: 18px !important; transform: translateX(-50%) !important; z-index: 1 !important; pointer-events: auto !important; cursor: default !important; margin: 0 !important; padding: 0 !important;';
    const ps = panel.attachShadow({ mode: 'open' });
    ps.innerHTML = `
      <style>
        .bar { display: flex; align-items: center; gap: 10px; padding: 7px 14px; border-radius: 999px;
          background: rgba(28, 28, 30, 0.82); color: #fff; font: 13px/1 system-ui, -apple-system, "Microsoft YaHei", sans-serif;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25); user-select: none; -webkit-user-select: none; cursor: default; }
        input { width: 160px; margin: 0; cursor: pointer; accent-color: #0a84ff; }
        .val { min-width: 34px; text-align: right; font-variant-numeric: tabular-nums; }
      </style>
      <div class="bar" title="画布透明度：越大越透明">
        <span>透明度</span>
        <input type="range" min="0" max="95" step="5">
        <span class="val"></span>
      </div>`;
    sketchOpacityInput = ps.querySelector('input');
    sketchOpacityLabel = ps.querySelector('.val');
    sketchOpacityInput.addEventListener('input', () => {
      sketchTransparency = Math.max(0, Math.min(95, Number(sketchOpacityInput.value) || 0));
      applySketchOpacity();
    });
    sketchOpacityInput.addEventListener('change', () => {
      try { chrome.storage.local.set({ df_sketch_transparency: sketchTransparency }); } catch (_) {}
    });
    // Keep panel interactions away from the sketch canvas and the page.
    ['pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu'].forEach((type) => {
      panel.addEventListener(type, (e) => e.stopPropagation());
    });
    return panel;
  }

  // Wheel over the board scrolls whatever page element lies underneath it.
  function sketchCanScroll(el, dx, dy) {
    const isRoot = el === document.scrollingElement || el === document.documentElement || el === document.body;
    let st;
    try { st = getComputedStyle(el); } catch (_) { return false; }
    const scrollableY = isRoot || /(auto|scroll|overlay)/.test(st.overflowY);
    const scrollableX = isRoot || /(auto|scroll|overlay)/.test(st.overflowX);
    if (dy && scrollableY && el.scrollHeight > el.clientHeight + 1) {
      if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
    }
    if (dx && scrollableX && el.scrollWidth > el.clientWidth + 1) {
      if (dx > 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : el.scrollLeft > 0) return true;
    }
    return false;
  }

  function findSketchScrollTarget(x, y, dx, dy) {
    let under = null;
    try {
      under = document.elementsFromPoint(x, y).find((el) =>
        el !== sketchBoard && !sketchBoard.contains(el) && el !== host && el !== document.documentElement && el !== document.body);
    } catch (_) {}
    let el = under;
    while (el) {
      if (el.nodeType === 1 && sketchCanScroll(el, dx, dy)) return el;
      if (el.parentElement) {
        el = el.parentElement;
      } else {
        const root = el.getRootNode && el.getRootNode();
        el = (root && root.host) ? root.host : null;
      }
    }
    return document.scrollingElement || document.documentElement;
  }

  function onSketchWheel(e) {
    if (e.ctrlKey) return; // let the browser zoom
    e.preventDefault();
    e.stopPropagation();
    const unit = e.deltaMode === 1 ? 16 : (e.deltaMode === 2 ? window.innerHeight * 0.9 : 1);
    let dx = e.deltaX * unit;
    let dy = e.deltaY * unit;
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    if (!dx && !dy) return;
    const target = findSketchScrollTarget(e.clientX, e.clientY, dx, dy);
    if (!target) return;
    if (target === document.scrollingElement || target === document.documentElement || target === document.body) {
      window.scrollBy(dx, dy);
    } else {
      target.scrollBy(dx, dy);
    }
  }

  function isSketchBoardEvent(e) {
    if (!sketchOpen || !sketchBoard) return false;
    const t = e && e.target;
    return !!(t && (t === sketchBoard || sketchBoard.contains(t)));
  }

  function resizeSketchCanvas() {
    if (!sketchCanvas || !sketchCtx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    sketchCanvas.style.width = w + 'px';
    sketchCanvas.style.height = h + 'px';
    if (sketchCanvas.width === pw && sketchCanvas.height === ph) {
      sketchCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return;
    }
    let snapshot = null;
    if (sketchHasInk && sketchCanvas.width > 1 && sketchCanvas.height > 1) {
      snapshot = document.createElement('canvas');
      snapshot.width = sketchCanvas.width;
      snapshot.height = sketchCanvas.height;
      snapshot.getContext('2d').drawImage(sketchCanvas, 0, 0);
    }
    sketchCanvas.width = pw;
    sketchCanvas.height = ph;
    sketchCtx.setTransform(1, 0, 0, 1, 0, 0);
    if (snapshot) sketchCtx.drawImage(snapshot, 0, 0);
    sketchCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function applySketchInk() {
    sketchCtx.strokeStyle = state.color || '#FF3B30';
    sketchCtx.fillStyle = state.color || '#FF3B30';
    sketchCtx.lineWidth = Math.max(1, Number(state.width) || 2);
    sketchCtx.lineCap = 'round';
    sketchCtx.lineJoin = 'round';
  }

  function sketchMid(a, b) {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  function onSketchDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try { sketchCanvas.setPointerCapture(e.pointerId); } catch (_) {}
    const p = { x: e.clientX, y: e.clientY };
    sketchStroke = { id: e.pointerId, pts: [p] };
    applySketchInk();
    sketchCtx.beginPath();
    sketchCtx.arc(p.x, p.y, sketchCtx.lineWidth / 2, 0, Math.PI * 2);
    sketchCtx.fill();
    sketchHasInk = true;
  }

  function onSketchMove(e) {
    if (!sketchStroke || e.pointerId !== sketchStroke.id) return;
    e.preventDefault();
    e.stopPropagation();
    const events = (typeof e.getCoalescedEvents === 'function') ? e.getCoalescedEvents() : [];
    const list = (events && events.length) ? events : [e];
    applySketchInk();
    for (const ev of list) {
      const pts = sketchStroke.pts;
      const p = { x: ev.clientX, y: ev.clientY };
      const last = pts[pts.length - 1];
      if (Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) continue;
      pts.push(p);
      const n = pts.length;
      sketchCtx.beginPath();
      if (n === 2) {
        const m = sketchMid(pts[0], pts[1]);
        sketchCtx.moveTo(pts[0].x, pts[0].y);
        sketchCtx.lineTo(m.x, m.y);
      } else {
        const m1 = sketchMid(pts[n - 3], pts[n - 2]);
        const m2 = sketchMid(pts[n - 2], pts[n - 1]);
        sketchCtx.moveTo(m1.x, m1.y);
        sketchCtx.quadraticCurveTo(pts[n - 2].x, pts[n - 2].y, m2.x, m2.y);
      }
      sketchCtx.stroke();
    }
  }

  function onSketchUp(e) {
    if (!sketchStroke || e.pointerId !== sketchStroke.id) return;
    e.preventDefault();
    e.stopPropagation();
    const pts = sketchStroke.pts;
    if (pts.length >= 2) {
      const n = pts.length;
      const m = sketchMid(pts[n - 2], pts[n - 1]);
      applySketchInk();
      sketchCtx.beginPath();
      sketchCtx.moveTo(m.x, m.y);
      sketchCtx.lineTo(pts[n - 1].x, pts[n - 1].y);
      sketchCtx.stroke();
    }
    sketchStroke = null;
    try { sketchCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
  }

  function ensureSketchBoard() {
    if (!sketchBoard) {
      sketchBoard = document.createElement('div');
      sketchBoard.id = 'df-sketch-board';
      sketchBoard.style.cssText = 'position: fixed !important; top: 0 !important; left: 0 !important; width: 100vw !important; height: 100vh !important; margin: 0 !important; padding: 0 !important; border: 0 !important; background: rgba(208, 208, 208, 0.6) !important; z-index: 2147483646 !important; pointer-events: auto !important; touch-action: none !important; overflow: hidden !important; cursor: var(--df-cur-pencil, crosshair) !important; display: none;';
      sketchCanvas = document.createElement('canvas');
      sketchCanvas.style.cssText = 'position: absolute !important; top: 0 !important; left: 0 !important; display: block !important; touch-action: none !important; pointer-events: auto !important; cursor: var(--df-cur-pencil, crosshair) !important;';
      sketchBoard.appendChild(sketchCanvas);
      sketchCtx = sketchCanvas.getContext('2d');
      sketchCanvas.addEventListener('pointerdown', onSketchDown);
      sketchCanvas.addEventListener('pointermove', onSketchMove);
      sketchCanvas.addEventListener('pointerup', onSketchUp);
      sketchCanvas.addEventListener('pointercancel', onSketchUp);
      sketchBoard.appendChild(buildSketchOpacityPanel());
      sketchBoard.addEventListener('wheel', onSketchWheel, { passive: false });
      applySketchOpacity();
      sketchBoard.addEventListener('contextmenu', (e) => e.preventDefault());
      window.addEventListener('resize', () => {
        if (sketchOpen) resizeSketchCanvas();
      }, { signal: instanceSignal });
    }
    // Keep the board right below the toolbar host so the toolbar stays clickable.
    const parent = host.parentNode || document.body || document.documentElement;
    if (sketchBoard.parentNode !== parent || sketchBoard.nextSibling !== host) {
      try {
        parent.insertBefore(sketchBoard, host.parentNode === parent ? host : null);
      } catch (_) {
        (document.body || document.documentElement).appendChild(sketchBoard);
      }
    }
  }

  function setSketchOpen(open) {
    if (open) {
      ensureSketchBoard();
      sketchBoard.style.display = 'block';
      resizeSketchCanvas();
      sketchOpen = true;
      try {
        if (state.tool !== 'pen' && state.tool !== 'vanishing') setTool('pen');
      } catch (_) {}
    } else {
      sketchOpen = false;
      sketchStroke = null;
      clearSketchBoard(); // 关闭画布时清空画布笔迹（不影响普通模式的 SVG 笔迹）
      if (sketchBoard) sketchBoard.style.display = 'none';
    }
    const btn = shadow.getElementById('df-board-btn');
    if (btn) btn.classList.toggle('df-board-on', sketchOpen);
  }

  function clearSketchBoard() {
    if (!sketchCanvas || !sketchCtx || !sketchHasInk) return false;
    sketchCtx.save();
    sketchCtx.setTransform(1, 0, 0, 1, 0, 0);
    sketchCtx.clearRect(0, 0, sketchCanvas.width, sketchCanvas.height);
    sketchCtx.restore();
    sketchHasInk = false;
    return true;
  }

  shadow.getElementById('df-board-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    setSketchOpen(!sketchOpen);
  });

  // Manual Save: Save button dabane par hi is page ke notes save honge (snapshot — khaali canvas save karne par purana snapshot bhi clear)
  shadow.getElementById('df-save-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    try {
      const items = (typeof dfPersistCollectItems === 'function') ? dfPersistCollectItems() : [];
      if (typeof dfPersistSaveNow === 'function') dfPersistSaveNow();
      showToast('Saved');
    } catch (_) {}
  });

  // ═══════════════════════════════════════════════════════════════════════
  // FULL SCREENSHOT CAPTURE ENGINE
  // • Captures full visible webpage DOM + all Drawly annotations composite
  // • Auto-hides toolbar during capture for a clean screenshot
  // • Instant Copy to Clipboard & High-Res PNG Download
  // • Apple macOS-style floating thumbnail preview & camera shutter flash
  // ═══════════════════════════════════════════════════════════════════════

  // Screenshot: 1-click capture (format preview card se PNG/JPG)
  const camMainBtn = shadow.getElementById('df-camera-btn');
  if (camMainBtn) {
    camMainBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      captureFullVisibleTab('both');
    });
  }

  // Shutter Flash Visual Feedback
  function triggerShutterFlash() {
    const flash = document.createElement('div');
    flash.className = 'df-shutter-flash';
    document.body.appendChild(flash);
    setTimeout(() => flash.remove(), 320);
  }

  // Capture Full Visible Tab with Webpage DOM & Annotations (timeout + finally restore — hang nahi hoga)
  async function captureFullVisibleTab(action = 'both') {
    const toolbarWrapper = shadow.getElementById('df-toolbar-wrapper');
    const existingPreview = shadow.getElementById('df-shot-preview-card');
    if (existingPreview) existingPreview.remove();

    // 1. Hide toolbar so it does not obstruct the captured image
    toolbarWrapper?.classList.add('df-capture-hide');
    if (transformOverlay) transformOverlay.style.visibility = 'hidden';

    const restoreToolbar = () => {
      try { toolbarWrapper?.classList.remove('df-capture-hide'); } catch (_) {}
      try { if (transformOverlay) transformOverlay.style.visibility = ''; } catch (_) {}
    };

    try {
      // 2. Brief delay to let DOM re-render without toolbar
      await new Promise(r => setTimeout(r, 65));

      // 3. Send capture message to background service worker — max 2.5s wait, uske baad fallback
      const response = await Promise.race([
        new Promise(resolve => {
          try {
            chrome.runtime.sendMessage({ type: 'CAPTURE_VISIBLE_TAB' }, resolve);
          } catch (e) {
            resolve({ success: false, error: (e && e.message) || 'Send failed' });
          }
        }),
        new Promise(resolve => setTimeout(() => resolve({ success: false, error: 'Capture timeout' }), 2500))
      ]);

      // 4. Camera shutter flash & restore toolbar immediately after capture (success ho ya fail)
      try { triggerShutterFlash(); } catch (_) {}
      restoreToolbar();

      if (!response || !response.success || !response.dataUrl) {
        throw new Error(response?.error || 'Failed to capture screen');
      }

      await handleScreenshotResult(response.dataUrl, action, 'Drawly_Screenshot');
    } catch (err) {
      console.warn('Full page capture fallback:', err);
      restoreToolbar();
      if (err && err.message === 'Capture timeout') showToast('Capture timeout — fallback...');
      else showToast('Capturing annotations fallback...');
      exportSvgAsPng(action);
    } finally {
      restoreToolbar();
    }
  }

  // Export Annotations Only as Transparent PNG (Fallback)
  function exportSvgAsPng(action = 'download') {
    try {
      const layers = document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg');
      let totalChildren = 0;
      layers.forEach(l => {
        const target = getDrawingTarget(l);
        totalChildren += target.children.length;
      });

      if (totalChildren === 0) {
        showToast('No drawings to export!');
        return;
      }

      const w = window.innerWidth;
      const h = window.innerHeight;
      const combinedSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      combinedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      combinedSvg.setAttribute('width', w);
      combinedSvg.setAttribute('height', h);
      combinedSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);

      layers.forEach(layer => {
        const target = getDrawingTarget(layer);
        const rect = layer.getBoundingClientRect();
        
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        if (layer.id === 'drawflow-svg-layer' && !checkIsNativePdf()) {
          g.setAttribute('transform', `translate(${-window.scrollX}, ${-window.scrollY})`);
        } else if (layer.id !== 'drawflow-svg-layer') {
          g.setAttribute('transform', `translate(${rect.left}, ${rect.top})`);
        }

        Array.from(target.children).forEach(child => {
          g.appendChild(child.cloneNode(true));
        });
        combinedSvg.appendChild(g);
      });

      const svgData = new XMLSerializer().serializeToString(combinedSvg);
      const img = new Image();
      const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);

      img.onload = () => {
        const expCanvas = document.createElement('canvas');
        expCanvas.width = w * (window.devicePixelRatio || 1);
        expCanvas.height = h * (window.devicePixelRatio || 1);
        const expCtx = expCanvas.getContext('2d');
        expCtx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
        expCtx.drawImage(img, 0, 0);

        URL.revokeObjectURL(url);
        const pngDataUrl = expCanvas.toDataURL('image/png');
        handleScreenshotResult(pngDataUrl, action, 'Drawly_Ink');
      };
      img.src = url;
    } catch (e) {
      showToast('Export error: ' + e.message);
    }
  }

  // PNG dataUrl ko JPEG me badlo (white background — JPEG me transparency nahi hoti). PNG chahiye to as-is.
  function dfConvertShotFormat(dataUrl, format) {
    return new Promise((resolve) => {
      try {
        if (!dataUrl || format !== 'jpeg') return resolve({ dataUrl, mime: 'image/png', ext: 'png' });
        const img = new Image();
        img.onload = () => {
          try {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth || img.width;
            c.height = img.naturalHeight || img.height;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0);
            resolve({ dataUrl: c.toDataURL('image/jpeg', 0.85), mime: 'image/jpeg', ext: 'jpg' });
          } catch (_) {
            resolve({ dataUrl, mime: 'image/png', ext: 'png' });
          }
        };
        img.onerror = () => resolve({ dataUrl, mime: 'image/png', ext: 'png' });
        img.src = dataUrl;
      } catch (_) {
        resolve({ dataUrl, mime: 'image/png', ext: 'png' });
      }
    });
  }

  // Handle Output: Copy to Clipboard, Download File & Floating Preview
  async function handleScreenshotResult(dataUrl, action = 'both', filenamePrefix = 'Drawly') {
    const fmt = (state.screenshotFormat === 'jpeg') ? 'jpeg' : 'png';
    const conv = await dfConvertShotFormat(dataUrl, fmt);
    const finalUrl = conv.dataUrl || dataUrl;
    const mime = conv.mime || 'image/png';
    const ext = conv.ext || 'png';
    let copied = false;
    let downloaded = false;

    // 1. Copy to Clipboard
    if (action === 'copy' || action === 'both') {
      try {
        const res = await fetch(finalUrl);
        const blob = await res.blob();
        await navigator.clipboard.write([
          new ClipboardItem({ [mime]: blob })
        ]);
        copied = true;
      } catch (copyErr) {
        console.warn('Clipboard write error:', copyErr);
      }
    }

    // 2. Download File
    if (action === 'download' || action === 'both') {
      const a = document.createElement('a');
      a.download = `${filenamePrefix}_${Date.now()}.${ext}`;
      a.href = finalUrl;
      a.click();
      downloaded = true;
    }

    // 3. User feedback toast
    if (copied && downloaded) {
      showToast('Screenshot saved & copied');
    } else if (copied) {
      showToast('Screenshot copied');
    } else if (downloaded) {
      showToast('Screenshot saved');
    }

    // 4. Show sleek macOS-style floating thumbnail preview
    showScreenshotPreviewCard(finalUrl, filenamePrefix, copied);
  }

  // Floating macOS-Style Preview Card (PNG best / JPG fast-share toggle)
  function showScreenshotPreviewCard(dataUrl, filenamePrefix, alreadyCopied) {
    const existing = shadow.getElementById('df-shot-preview-card');
    if (existing) existing.remove();

    const isJpeg = state.screenshotFormat === 'jpeg';
    const card = document.createElement('div');
    card.id = 'df-shot-preview-card';
    card.className = 'df-shot-preview-card';
    card.innerHTML = `
      <img src="${dataUrl}" class="df-shot-thumb" alt="Thumbnail">
      <div class="df-shot-info">
        <span class="df-shot-title">Screenshot Captured</span>
        <span class="df-shot-subtitle">${alreadyCopied ? 'Copied to clipboard' : 'Ready to share'}</span>
        <div class="df-shot-btn-group">
          <button class="df-shot-mini-btn" id="df-card-copy-btn">${ICONS.copy} <span>${alreadyCopied ? 'Copied' : 'Copy'}</span></button>
          <button class="df-shot-mini-btn" id="df-card-down-btn">${ICONS.download} <span>Save</span></button>
        </div>
        <div class="df-shot-btn-group">
          <button class="df-shot-mini-btn ${!isJpeg ? 'active' : ''}" id="df-card-png-btn"><span>PNG</span></button>
          <button class="df-shot-mini-btn ${isJpeg ? 'active' : ''}" id="df-card-jpg-btn"><span>JPG</span></button>
        </div>
      </div>
      <button class="df-shot-close-btn" id="df-card-close-btn" title="Dismiss">${ICONS.close}</button>
    `;

    shadow.appendChild(card);

    let dismissTimeout = setTimeout(() => {
      card.style.opacity = '0';
      card.style.transform = 'translateY(16px)';
      card.style.transition = 'all 0.25s ease';
      setTimeout(() => card.remove(), 250);
    }, 4500);

    card.querySelector('#df-card-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      clearTimeout(dismissTimeout);
      card.remove();
    });

    card.querySelector('#df-card-copy-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        const fmtNow = (state.screenshotFormat === 'jpeg') ? 'jpeg' : 'png';
        const convNow = await dfConvertShotFormat(dataUrl, fmtNow);
        const res = await fetch(convNow.dataUrl);
        const blob = await res.blob();
        await navigator.clipboard.write([
          new ClipboardItem({ [convNow.mime]: blob })
        ]);
        const btnSpan = card.querySelector('#df-card-copy-btn span');
        if (btnSpan) btnSpan.textContent = 'Copied';
        showToast('Copied');
      } catch (err) {
        showToast('Copy failed');
      }
    });

    card.querySelector('#df-card-down-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        const fmtNow = (state.screenshotFormat === 'jpeg') ? 'jpeg' : 'png';
        const convNow = await dfConvertShotFormat(dataUrl, fmtNow);
        const a = document.createElement('a');
        a.download = `${filenamePrefix}_${Date.now()}.${convNow.ext}`;
        a.href = convNow.dataUrl;
        a.click();
        showToast('Saved');
      } catch (_) {
        showToast('Save failed');
      }
    });

    const setShotFormat = async (fmt) => {
      try {
        state.screenshotFormat = fmt;
        const convNew = await dfConvertShotFormat(dataUrl, fmt);
        const thumb = card.querySelector('.df-shot-thumb');
        if (thumb) thumb.src = convNew.dataUrl;
        dataUrl = convNew.dataUrl;
        card.querySelector('#df-card-png-btn')?.classList.toggle('active', fmt !== 'jpeg');
        card.querySelector('#df-card-jpg-btn')?.classList.toggle('active', fmt === 'jpeg');
      } catch (_) {}
    };
    card.querySelector('#df-card-png-btn')?.addEventListener('click', (e) => { e.stopPropagation(); setShotFormat('png'); });
    card.querySelector('#df-card-jpg-btn')?.addEventListener('click', (e) => { e.stopPropagation(); setShotFormat('jpeg'); });
  }

  // --- KEYBOARD SHORTCUTS ---
  window.addEventListener('keydown', (e) => {
    if (!checkValidOrCleanup() || !state.active) return;
    const activeEl = shadow.activeElement || document.activeElement;
    const activeTag = activeEl && activeEl.tagName ? activeEl.tagName.toLowerCase() : '';
    if (activeTag === 'input' || activeTag === 'textarea' || activeEl?.isContentEditable) {
      return;
    }

    if (freeformPolyState && freeformPolyState.active) {
      if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        finishFreeformPolygon();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelFreeformPolygon();
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        if (freeformPolyState.points.length > 1) {
          freeformPolyState.points.pop();
          const lastMarker = freeformPolyState.vertexMarkers.pop();
          if (lastMarker && lastMarker.parentNode) lastMarker.parentNode.removeChild(lastMarker);
          const prev = freeformPolyState.points[freeformPolyState.points.length - 1];
          freeformPolyState.element.setAttribute('points', freeformPolyState.points.map(p => `${p.x},${p.y}`).join(' '));
          freeformPolyState.guideLine.setAttribute('x1', prev.x);
          freeformPolyState.guideLine.setAttribute('y1', prev.y);
          showOrUpdateFreeformDonePill();
          showToast(`Vertex removed (${freeformPolyState.points.length} points)`);
        } else {
          cancelFreeformPolygon();
        }
        return;
      }
    }

    if (selectedShape) {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelectedShape();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        deselectShape();
        return;
      }
      const isPoly = selectedShape.tagName.toLowerCase() === 'polygon' && selectedShape.getAttribute('data-shape') === 'polygon';
      if (isPoly && (e.key === 'ArrowUp' || e.key === '+' || e.key === '=')) {
        e.preventDefault();
        changeSelectedPolygonSides(+1);
        return;
      }
      if (isPoly && (e.key === 'ArrowDown' || e.key === '-' || e.key === '_')) {
        e.preventDefault();
        changeSelectedPolygonSides(-1);
        return;
      }
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }

    const key = e.key.toLowerCase();
    if (key === 'escape') {
      const closed = closeAllPopouts();
      if (closed) {
        e.preventDefault();
        return;
      }
      if (state.spotlightActive) {
        setSpotlightActive(false);
        return;
      }
      if (selectedShape) deselectShape();
    }
  }, { signal: instanceSignal });

  // Prevent browser context menu in Reaction / Star mode
  window.addEventListener('contextmenu', (e) => {
    if (!checkValidOrCleanup() || !state.active) return;
    // Right-click toggles the sketch board while the pen is active (or the board is open).
    const penActive = state.tool === 'pen' || state.tool === 'vanishing';
    if (penActive || sketchOpen) {
      const path = e.composedPath ? e.composedPath() : [];
      if (e.target === host || path.indexOf(host) !== -1) return;
      e.preventDefault();
      e.stopPropagation();
      setSketchOpen(!sketchOpen);
      return;
    }
    if (state.tool === 'star' || state.tool === 'stamp') {
      e.preventDefault();
      e.stopPropagation();
    }
  }, { capture: true, signal: instanceSignal });

  // --- DEEP ELEMENT & CONTAINER DETECTION ---
  // Penetrates through the SVG overlays to find the real page content beneath
  function isWebpageElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el === host || shadow.contains(el)) return false;
    if (el.id === 'drawflow-overlay-root' || el.id === 'drawflow-svg-layer' || el.id === 'df-laser-svg' || el.id === 'df-laser-canvas') return false;
    if (el.classList && el.classList.contains('drawflow-inner-svg')) return false;
    if (el === document.documentElement || el === document.body) return false;
    return true;
  }

  function getRealElementUnderPoint(clientX, clientY) {
    if (!document.elementsFromPoint) return null;
    const elements = document.elementsFromPoint(clientX, clientY);
    for (const el of elements) {
      if (!el) continue;
      if (el === host || shadow.contains(el)) continue;
      if (el.id === 'drawflow-overlay-root' || el.id === 'drawflow-svg-layer' || el.id === 'df-laser-svg' || el.id === 'df-laser-canvas') continue;
      if (el.classList && el.classList.contains('drawflow-inner-svg')) continue;
      if (el.tagName && el.tagName.toLowerCase() === 'svg' && el.classList && el.classList.contains('drawflow-inner-svg')) continue;
      if (el.closest && (el.closest('#drawflow-overlay-root') || el.closest('#drawflow-svg-layer') || el.closest('.drawflow-inner-svg'))) continue;
      if (el === document.documentElement || el === document.body) continue;
      return el;
    }
    return null;
  }

  function getAnchorElementForAnnotation(clientX, clientY, container, targetEl) {
    if (checkIsNativePdf()) return null;
    if (container && container !== document.body && container !== document.documentElement && container.isConnected) {
      return container;
    }
    return null;
  }

  // --- SMART STICKY / FIXED HEADER STACKING (NATIVE Z-INDEX, ZERO SVG CLIP-PATH) ---
  // Main SVG layer sits at z-index: 40 (above normal page content z-index: 0..20).
  // Any fixed/sticky top header bar (Wikipedia sticky header, Google Search bar, YouTube masthead, PW top bar)
  // is ensured to have z-index >= 45 so drawings on page content naturally slide UNDERNEATH the header when scrolling!
  function syncStickyTopHeadersZIndex(force = false) {
    if (checkIsNativePdf()) return;
    const now = performance.now();
    if (!force && (now - lastHeaderSyncTime < 450)) return;
    lastHeaderSyncTime = now;

    // Ensure no SVG layer ever has a clip-path (SVG clip-path uses fill-box in Chromium and clips strokes!)
    const mainLayer = document.getElementById('drawflow-svg-layer');
    if (mainLayer && mainLayer.style.clipPath) {
      mainLayer.style.clipPath = '';
    }

    // 1. Explicit top search headers, search bars, and mastheads (Google, YouTube, Amazon, Wikipedia, etc.)
    const explicitHeaders = document.querySelectorAll(
      '#searchform, form#tsf, form[role="search"], [role="search"], search, ytd-masthead, #masthead, header, nav.navbar, .RNNXgb, .A8SBwf, .minidiv'
    );
    for (const h of explicitHeaders) {
      if (!h || h.id === 'drawflow-overlay-root' || h.id === 'drawflow-svg-layer' || shadow.contains(h)) continue;
      const r = h.getBoundingClientRect();
      if (r.top >= -30 && r.top <= 80 && r.height >= 24 && r.height <= 320 && r.width >= 180) {
        const cs = window.getComputedStyle(h);
        if (cs.position === 'static') {
          h.style.position = 'relative';
        }
        const z = parseInt(cs.zIndex, 10);
        if (isNaN(z) || z < 45) {
          h.style.zIndex = '45';
        }
      }
    }

    if (!document.elementsFromPoint) return;
    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const minBarWidth = Math.min(260, Math.round(vw * 0.3));
    const sampleXs = [Math.round(vw * 0.2), Math.round(vw * 0.5), Math.round(vw * 0.8)];
    const sampleYs = [12, 36, 64, 110];
    const checked = new Set();

    for (const sy of sampleYs) {
      for (const sx of sampleXs) {
        const els = document.elementsFromPoint(sx, sy);
        for (const el of els) {
          if (!el || el === host || shadow.contains(el)) continue;
          if (el.id === 'drawflow-overlay-root' || el.id === 'drawflow-svg-layer' || el.id === 'df-laser-svg' || el.id === 'df-laser-canvas') continue;
          if (el === document.body || el === document.documentElement) continue;

          let node = el;
          let depth = 0;
          while (node && node !== document.body && node !== document.documentElement && depth < 6) {
            if (!checked.has(node)) {
              checked.add(node);
              const cs = window.getComputedStyle(node);
              if (cs.position === 'fixed' || cs.position === 'sticky' || node.tagName === 'HEADER' || node.id === 'searchform' || node.getAttribute('role') === 'search') {
                const r = node.getBoundingClientRect();
                if (r.top >= -30 && r.top <= 80 && r.height >= 24 && r.height <= 320 && r.width >= minBarWidth) {
                  if (cs.position === 'static') {
                    node.style.position = 'relative';
                  }
                  const z = parseInt(cs.zIndex, 10);
                  if (isNaN(z) || z < 45) {
                    node.style.zIndex = '45';
                  }
                }
              }
            }
            node = node.parentElement;
            depth++;
          }
        }
      }
    }
  }

  // --- SMART BOOK READER (ARCHIVE.ORG / BOOKREADER 2-PAGE FLIP & 1-PAGE SYNC) ---
  function getSpreadPagesForBase(basePage) {
    if (basePage <= 1) {
      return { leftPage: null, rightPage: 1 };
    }
    if (basePage % 2 === 0) {
      return { leftPage: basePage, rightPage: basePage + 1 };
    } else {
      return { leftPage: basePage - 1, rightPage: basePage };
    }
  }

  function extractPageNumberFromEl(el) {
    if (!el || el.nodeType !== 1) return null;
    const dp = el.getAttribute('data-page') || el.getAttribute('data-leaf') || el.getAttribute('data-page-number') || el.getAttribute('data-page-index');
    if (dp !== null && dp !== undefined && /^\d+$/.test(String(dp).trim())) {
      return parseInt(String(dp).trim(), 10);
    }
    if (el.id) {
      const idMatch = el.id.match(/(?:BRpage|BRleaf|page|leaf|p)[-_]?(\d+)/i);
      if (idMatch) return parseInt(idMatch[1], 10);
    }
    if (el.className && typeof el.className === 'string') {
      const clsMatch = el.className.match(/(?:BRpage|BRleaf|page|leaf|p)[-_]?(\d+)/i);
      if (clsMatch) return parseInt(clsMatch[1], 10);
    }
    const img = el.querySelector && el.querySelector('img.BRpageimage, img[class*="page"], img[src*="page"]');
    if (img && img.src) {
      const srcMatch = img.src.match(/(?:page|leaf)[-_]?(?:n)?(\d+)/i) || img.src.match(/file=.*?(\d+)\.(?:jp2|jpg|png)/i);
      if (srcMatch) return parseInt(srcMatch[1], 10);
    }
    return null;
  }

  function getBookReaderInfo() {
    const isArchive = location.hostname.includes('archive.org') && location.pathname.includes('/details/');
    const readerEl = document.getElementById('BookReader') || document.getElementById('BRcontainer') || document.querySelector('.BRcontainer, .BRviewport, [class*="bookreader"]');
    if (!isArchive && !readerEl) return null;

    let mode = '1up';
    if (location.pathname.includes('/mode/2up') || (readerEl && readerEl.classList && readerEl.classList.contains('twoPageSpread'))) {
      mode = '2up';
    } else if (location.pathname.includes('/mode/thumb')) {
      mode = 'thumb';
    } else if (location.pathname.includes('/mode/1up')) {
      mode = '1up';
    } else if (readerEl && readerEl.classList && (readerEl.classList.contains('twoPage') || readerEl.classList.contains('BRmode2'))) {
      mode = '2up';
    }

    let basePage = 1;
    const pageMatch = location.pathname.match(/\/page\/(?:n)?(\d+)/i);
    if (pageMatch) {
      basePage = parseInt(pageMatch[1], 10);
    }

    const spread = getSpreadPagesForBase(basePage);
    return {
      isBookReader: true,
      mode,
      basePage,
      leftPage: spread.leftPage,
      rightPage: spread.rightPage,
      readerEl: readerEl || document.body
    };
  }

  function detectBookPageAtPoint(clientX, clientY) {
    const info = getBookReaderInfo();
    if (!info) return null;

    // 1. Check DOM leaf element directly under pointer
    const realEl = getRealElementUnderPoint(clientX, clientY);
    if (realEl) {
      const leaf = realEl.closest('.BRpage, .BRleaf, [class*="BRleaf"], [class*="BRpage"], .BRpagecontainer, .page, .pdf-page');
      if (leaf) {
        const p = extractPageNumberFromEl(leaf);
        if (p !== null) {
          return { pageNum: String(p), leafEl: leaf };
        }
      }
    }

    // 2. In 2up mode, geometric fallback relative to reader bounds
    if (info.mode === '2up' && info.readerEl) {
      const r = info.readerEl.getBoundingClientRect();
      const centerX = r.left + r.width / 2;
      if (clientX < centerX) {
        if (info.leftPage !== null) return { pageNum: String(info.leftPage), isLeft: true };
      } else {
        if (info.rightPage !== null) return { pageNum: String(info.rightPage), isRight: true };
      }
    }

    // 3. Fallback to basePage
    if (info.basePage) {
      return { pageNum: String(info.basePage) };
    }

    return null;
  }

  function syncBookReaderPageVisibility() {
    const info = getBookReaderInfo();
    if (!info) return;

    const layers = getActiveSvgLayers();
    if (!layers || layers.length === 0) return;

    if (info.mode === '2up') {
      const visiblePages = new Set();
      if (info.leftPage !== null && info.leftPage !== undefined) visiblePages.add(String(info.leftPage));
      if (info.rightPage !== null && info.rightPage !== undefined) visiblePages.add(String(info.rightPage));

      try {
        const visibleLeaves = Array.from(document.querySelectorAll('.BRpage, .BRleaf, [class*="BRleaf"], [class*="BRpage"], .BRpagecontainer'))
          .filter(el => el.offsetParent !== null || (el.getClientRects && el.getClientRects().length > 0));
        visibleLeaves.forEach(leaf => {
          const p = extractPageNumberFromEl(leaf);
          if (p !== null) visiblePages.add(String(p));
        });
      } catch (_) {}

      layers.forEach(layer => {
        const target = (typeof getDrawingTarget === 'function') ? getDrawingTarget(layer) : layer;
        if (!target || !target.children) return;
        Array.from(target.children).forEach(el => {
          if (!el || el.nodeType !== 1) return;
          const pageAttr = el.getAttribute('data-df-page') || el._dfPageNum;
          if (pageAttr) {
            const isVis = visiblePages.has(String(pageAttr));
            if (isVis) {
              if (el.style && el.style.display === 'none') {
                el.style.display = '';
              }
            } else {
              if (el.style && el.style.display !== 'none') {
                el.style.display = 'none';
              }
            }
          }
        });
      });
    } else if (info.mode === '1up') {
      // In 1up mode, ensure all shapes are visible across continuous scroll
      layers.forEach(layer => {
        const target = (typeof getDrawingTarget === 'function') ? getDrawingTarget(layer) : layer;
        if (!target || !target.children) return;
        Array.from(target.children).forEach(el => {
          if (el && el.style && el.style.display === 'none') {
            el.style.display = '';
          }
        });
      });
    }
  }

  // Finds the persistent scrolling container for 100% attached GPU scrolling
  // Never attaches to transient virtualized inner page/canvas nodes (.page, .canvasWrapper)
  // or small article widgets/sidebars/tables (e.g. Wikipedia TOC, infoboxes, navbars)
  function findPageOrScrollContainer(clientX, clientY, targetEl) {
    if (checkIsNativePdf()) return null; // Native PDF plugin tab has no DOM containers

    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const vh = window.innerHeight || document.documentElement.clientHeight || 768;
    const minW = Math.min(300, vw * 0.35);
    const minH = Math.min(200, vh * 0.32);

    function isQualifyingScrollContainer(el) {
      if (!el || el === document.body || el === document.documentElement || !el.isConnected) return false;
      const tag = el.tagName ? el.tagName.toLowerCase() : '';
      if (SCROLL_CONTAINER_IGNORED_TAGS.has(tag)) return false;

      // 1. Skip transient virtualized page/item nodes so we don't attach to temporary page elements!
      const isTransientNode = el.matches && el.matches(
        '.page, .pdf-page, .canvasWrapper, .textLayer, .annotationLayer, ' +
        '.mw-body, .mw-body-content, #bodyContent, .vector-body, .mw-page-container, .mw-parser-output, ' +
        '.BRpage, .BRleaf, .BRpageimage, .BRpagecontainer, .BRcanvas, .BRthumb, .BRcontrols, .BRnav, ' +
        '[class*="BRpage"], [class*="BRleaf"], .kix-page, .kix-page-content-wrapper, ' +
        '.slick-slide, .virtual-page, .virtual-item'
      );
      if (isTransientNode) return false;

      // 2. Immediately qualify known document, PDF, and book reader viewports
      const isKnownReaderContainer = (
        el.id === 'viewerContainer' ||
        el.id === 'BookReader' ||
        el.id === 'BRcontainer' ||
        (el.id && el.id.toLowerCase().includes('bookreader')) ||
        (el.classList && (
          el.classList.contains('pdfViewer') ||
          el.classList.contains('BRcontainer') ||
          el.classList.contains('BRviewport') ||
          el.classList.contains('book-reader') ||
          el.classList.contains('reader-container') ||
          el.classList.contains('kix-appview-editor') ||
          el.classList.contains('notion-scroller')
        ))
      );
      if (isKnownReaderContainer) return true;

      // Fast numeric checks BEFORE any getComputedStyle or matches call!
      const sh = el.scrollHeight;
      const ch = el.clientHeight;
      if (sh <= ch + 8 || ch < minH || el.clientWidth < minW) return false;
      if (ch > vh + 32 && el.scrollTop <= 0) return false;

      if (el.scrollTop > 0) return true;

      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const oy = style.overflowY;
      return (oy === 'auto' || oy === 'scroll' || oy === 'overlay');
    }

    // 1. Fast path: climb directly from targetEl (0ms, avoids document.elementsFromPoint!)
    if (isWebpageElement(targetEl)) {
      let el = targetEl;
      while (el && el !== document.body && el !== document.documentElement) {
        if (isQualifyingScrollContainer(el)) {
          lastActiveScrollContainer = el;
          return el;
        }
        el = el.parentElement;
      }
    }

    // 2. Check cached active scroll container bounds
    if (lastActiveScrollContainer && isQualifyingScrollContainer(lastActiveScrollContainer)) {
      const r = lastActiveScrollContainer.getBoundingClientRect();
      if (clientX >= r.left - 24 && clientX <= r.right + 24 && clientY >= r.top - 24 && clientY <= r.bottom + 24) {
        return lastActiveScrollContainer;
      }
    }

    // 3. Fallback: elementsFromPoint at (clientX, clientY)
    const hitElements = document.elementsFromPoint ? document.elementsFromPoint(clientX, clientY) : [];
    const visited = new Set();

    for (const startEl of hitElements) {
      if (!isWebpageElement(startEl)) continue;
      if (startEl.closest && (startEl.closest('#drawflow-overlay-root') || startEl.closest('#drawflow-svg-layer') || startEl.closest('.drawflow-inner-svg'))) continue;

      let el = startEl;
      while (el && el !== document.body && el !== document.documentElement) {
        if (!visited.has(el)) {
          visited.add(el);
          if (isQualifyingScrollContainer(el)) {
            lastActiveScrollContainer = el;
            return el;
          }
        }
        el = el.parentElement;
      }
    }

    return null;
  }

  function cacheActiveStrokeMetrics(container) {
    if (checkIsNativePdf()) {
      activeStrokeMetrics = { container: null, offsetX: 0, offsetY: 0 };
      return;
    }
    if (container && container !== document.body && container !== document.documentElement && container.isConnected) {
      if (!container._dfPosChecked) {
        container._dfPosChecked = true;
        if (window.getComputedStyle(container).position === 'static') {
          container.style.setProperty('position', 'relative', 'important');
        }
      }
      const rect = container.getBoundingClientRect();
      activeStrokeMetrics = {
        container,
        offsetX: rect.left + (container.clientLeft || 0) - (container.scrollLeft || 0),
        offsetY: rect.top + (container.clientTop || 0) - (container.scrollTop || 0)
      };
      return;
    }
    const mainLayer = document.getElementById('drawflow-svg-layer');
    if (mainLayer && mainLayer.isConnected) {
      const lRect = mainLayer.getBoundingClientRect();
      if (lRect.width > 0 || lRect.height > 0) {
        activeStrokeMetrics = {
          container: null,
          offsetX: lRect.left,
          offsetY: lRect.top
        };
        return;
      }
    }
    const scrollX = window.scrollX || window.pageXOffset || document.documentElement.scrollLeft || (document.body ? document.body.scrollLeft : 0) || 0;
    const scrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || (document.body ? document.body.scrollTop : 0) || 0;
    activeStrokeMetrics = {
      container: null,
      offsetX: -scrollX,
      offsetY: -scrollY
    };
  }

  function getTargetCoords(e, container) {
    if (checkIsNativePdf()) {
      return {
        x: e.clientX,
        y: e.clientY
      };
    }
    if ((isDrawing || isSlashingStars) && activeStrokeMetrics && activeStrokeMetrics.container === (container || null)) {
      return {
        x: e.clientX - activeStrokeMetrics.offsetX,
        y: e.clientY - activeStrokeMetrics.offsetY
      };
    }
    if (container && container !== document.body && container !== document.documentElement && container.isConnected) {
      if (!container._dfPosChecked) {
        container._dfPosChecked = true;
        if (window.getComputedStyle(container).position === 'static') {
          container.style.setProperty('position', 'relative', 'important');
        }
      }
      const rect = container.getBoundingClientRect();
      return {
        x: e.clientX - rect.left - (container.clientLeft || 0) + (container.scrollLeft || 0),
        y: e.clientY - rect.top - (container.clientTop || 0) + (container.scrollTop || 0)
      };
    }
    const mainLayer = document.getElementById('drawflow-svg-layer');
    if (mainLayer && mainLayer.isConnected) {
      const lRect = mainLayer.getBoundingClientRect();
      if (lRect.width > 0 || lRect.height > 0) {
        return {
          x: e.clientX - lRect.left,
          y: e.clientY - lRect.top
        };
      }
    }
    const scrollX = window.scrollX || window.pageXOffset || document.documentElement.scrollLeft || (document.body ? document.body.scrollLeft : 0) || 0;
    const scrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || (document.body ? document.body.scrollTop : 0) || 0;
    return {
      x: (e.pageX !== undefined && !isNaN(e.pageX)) ? e.pageX : (e.clientX + scrollX),
      y: (e.pageY !== undefined && !isNaN(e.pageY)) ? e.pageY : (e.clientY + scrollY)
    };
  }

  // Quadratic Bezier Curve Generator for SVG Path (supports segmented paths with break: true)
  function buildSmoothD(points) {
    if (!points || points.length === 0) return '';
    const segments = [];
    let currentSeg = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!p) continue;
      if (p.break && currentSeg.length > 0) {
        segments.push(currentSeg);
        currentSeg = [];
      }
      currentSeg.push(p);
    }
    if (currentSeg.length > 0) {
      segments.push(currentSeg);
    }
    if (segments.length === 0) return '';

    let d = '';
    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      if (seg.length === 0) continue;
      if (seg.length === 1) {
        d += (d ? ' ' : '') + `M ${seg[0].x} ${seg[0].y} l 0.01 0.01`;
        continue;
      }
      d += (d ? ' ' : '') + `M ${seg[0].x} ${seg[0].y}`;
      for (let i = 1; i < seg.length - 1; i++) {
        const xc = (seg[i].x + seg[i + 1].x) / 2;
        const yc = (seg[i].y + seg[i + 1].y) / 2;
        d += ` Q ${seg[i].x} ${seg[i].y}, ${xc} ${yc}`;
      }
      d += ` L ${seg[seg.length - 1].x} ${seg[seg.length - 1].y}`;
    }
    return d;
  }


  // ADVANCED PRESENTATION SPOTLIGHT ENGINE
  // • Circle: Theatrical follow-spot with specular glass rim
  // • Ruler: Horizontal reading band highlighting text lines & code
  // • Frame: Rounded presentation capsule
  // ═══════════════════════════════════════════════════════════════════════

  function updateSpotlightView(x, y) {
    if (!state.spotlightActive) return;
    if (x !== undefined && !isNaN(x)) state.spotlightX = x;
    if (y !== undefined && !isNaN(y)) state.spotlightY = y;

    const frame = shadow.getElementById('df-spotlight-frame');
    if (!frame) return;

    frame.style.setProperty('--df-spot-dim', state.spotlightDim || 0.78);

    const curX = state.spotlightX;
    const curY = state.spotlightY;

    const mode = state.spotlightMode || 'circle';
    const r = state.spotlightRadius || 150;

    if (mode === 'circle') {
      frame.classList.remove('ruler-edge');
      frame.style.left = `${curX - r}px`;
      frame.style.top = `${curY - r}px`;
      frame.style.width = `${r * 2}px`;
      frame.style.height = `${r * 2}px`;
      frame.style.borderRadius = '50%';
    } else if (mode === 'ruler') {
      frame.classList.add('ruler-edge');
      const bandH = Math.max(38, Math.round(r * 0.6));
      frame.style.left = '0px';
      frame.style.top = `${curY - bandH / 2}px`;
      frame.style.width = '100vw';
      frame.style.height = `${bandH}px`;
      frame.style.borderRadius = '0px';
    } else if (mode === 'frame') {
      frame.classList.remove('ruler-edge');
      const w = Math.round(r * 2.2);
      const h = Math.round(r * 1.35);
      frame.style.left = `${curX - w / 2}px`;
      frame.style.top = `${curY - h / 2}px`;
      frame.style.width = `${w}px`;
      frame.style.height = `${h}px`;
      frame.style.borderRadius = '16px';
    }
  }

  function setSpotlightMode(mode) {
    state.spotlightMode = mode;

    // Sync popout mode row buttons
    const popoutModeRow = shadow.getElementById('df-spotlight-mode-row');
    if (popoutModeRow) {
      popoutModeRow.querySelectorAll('button').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-mode') === mode);
      });
    }

    if (mode === 'circle') {
      showToast('Stage Spotlight');
    } else if (mode === 'ruler') {
      showToast('Reading Ruler');
    } else if (mode === 'frame') {
      showToast('Focus Frame');
    }

    updateSpotlightView();
  }

  function setSpotlightActive(active) {
    state.spotlightActive = active;
    const frame = shadow.getElementById('df-spotlight-frame');
    const btn = shadow.getElementById('df-spotlight-btn');

    if (active) {
      frame?.classList.add('active');
      btn?.classList.add('active');
      setSpotlightMode(state.spotlightMode || 'circle');
      updateSpotlightView(lastClientX || window.innerWidth / 2, lastClientY || window.innerHeight / 2);
    } else {
      frame?.classList.remove('active', 'ruler-edge');
      btn?.classList.remove('active');
    }
  }

  function toggleSpotlight() {
    setSpotlightActive(!state.spotlightActive);
  }

  // --- BULLETPROOF SEARCH BAR & INPUT DETECTION ENGINE ---
  // Geometric cache of non-drawable rects (search bars, typing inputs, toolbar, Google header tabs)
  function getProtectedRects() {
    const rects = [];
    const isGoogle = !!(window.location && window.location.hostname && window.location.hostname.includes('google.'));

    // 1. Extension Toolbar & open popouts
    try {
      const tb = shadow.getElementById('df-toolbar-wrapper');
      if (tb && !tb.classList.contains('hidden')) {
        const r = tb.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          rects.push({ left: r.left - 6, right: r.right + 6, top: r.top - 6, bottom: r.bottom + 6 });
        }
      }
      const openPopouts = shadow.querySelectorAll('.df-popout.open, #df-highlighter-popout.open, #df-draw-popout.open, #df-shapes-popout.open, #df-stamp-popout.open, #df-spotlight-popout.open, #df-laser-popout.open');
      openPopouts.forEach(pop => {
        const r = pop.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          rects.push({ left: r.left - 6, right: r.right + 6, top: r.top - 6, bottom: r.bottom + 6 });
        }
      });
      const mb = shadow.getElementById('df-min-badge');
      if (mb && mb.classList.contains('open')) {
        const r = mb.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          rects.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
        }
      }
    } catch (_) {}

    // 2. Typing inputs, textareas, contenteditable, searchboxes, and search pills across ALL websites
    try {
      const inputs = document.querySelectorAll(
        'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="image"]), ' +
        'textarea, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], ' +
        '[role="textbox"], [role="searchbox"], [role="combobox"], select, ' +
        '.RNNXgb, .SDkEP, .A8SBwf, .gLFyf, .a4bIc, .dRYYxd, .minidiv, .iblpc, .BKRPfd, .XDyW0e, .Gdd5U, ' +
        'ytd-searchbox, #search-form, #search-input, .cdx-text-input, ' +
        'form[role="search"], [role="search"], search, [class*="searchbox" i], [class*="search-box" i], [class*="search-bar" i]'
      );
      for (let i = 0; i < inputs.length; i++) {
        const el = inputs[i];
        if (el.offsetParent === null && el.offsetWidth === 0 && el.offsetHeight === 0) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.height > 320 && (el.tagName === 'FORM' || el.hasAttribute('role') || el.tagName === 'SEARCH')) continue;
        rects.push({ left: r.left - 3, right: r.right + 3, top: r.top - 3, bottom: r.bottom + 3 });
      }
    } catch (_) {}

    // 3. Google Search specific header & navigation tabs protection
    if (isGoogle) {
      try {
        const gHeaderEls = document.querySelectorAll('#searchform, form#tsf, #hdr, .sfbg, .crJ18e, #hdtb, #hdtb-msb, .MUxGbd, [role="navigation"]');
        for (let i = 0; i < gHeaderEls.length; i++) {
          const el = gHeaderEls[i];
          if (el.offsetParent === null && el.offsetWidth === 0 && el.offsetHeight === 0) continue;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          if (r.height > 280) continue; // safety limit to avoid whole page
          rects.push({ left: r.left - 2, right: r.right + 2, top: r.top - 2, bottom: r.bottom + 2 });
        }
      } catch (_) {}
    }

    // 4. Autocomplete / Suggestions dropdowns
    try {
      const dropdowns = document.querySelectorAll(
        '.OBMEnb, .G43f7e, .sbct, .wM6W7d, [class*="autocomplete" i], [class*="suggestion" i], [role="listbox"], .ant-select-dropdown'
      );
      for (let i = 0; i < dropdowns.length; i++) {
        const el = dropdowns[i];
        if (el.offsetParent === null && el.offsetWidth === 0 && el.offsetHeight === 0) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        rects.push({ left: r.left - 2, right: r.right + 2, top: r.top - 2, bottom: r.bottom + 2 });
      }
    } catch (_) {}

    return rects;
  }

  function isPointInProtectedRects(clientX, clientY) {
    if (clientX === undefined || clientY === undefined) return false;
    const rects = activeProtectedRects || getProtectedRects();
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return true;
      }
    }
    return false;
  }

  // --- SMART NON-DRAWABLE UI ZONE DETECTION ---
  // Detects if a click/hover is on toolbars, headers, PDF navigation, buttons, controls, or margins
  function isNonDrawableZone(target, clientX, clientY, forStroke) {
    // forStroke=true (stroke ke beech): sirf bars/chrome rokega — links/buttons par stroke katna nahi chahiye.
    // forStroke=false (stroke start / hover): links par click/select pass ho isliye wahan start block rehta hai.
    if (isDraggingSlider) return true;

    // 1. Fast geometric bounds check for all protected inputs, search bars, headers, and toolbars!
    if (clientX !== undefined && clientY !== undefined && isPointInProtectedRects(clientX, clientY)) {
      return true;
    }

    // 2. Extension's own UI DOM check (fast O(1) check first)
    if (target) {
      if (target === host || host.contains(target) || shadow.contains(target)) return true;
      if (target.closest && target.closest('#drawflow-overlay-root, .df-text-input-box, #df-transform-overlay, .df-shot-preview-card')) return true;
    }

    // 3. Extension's own UI bounds check
    if (clientX !== undefined && clientY !== undefined) {
      const tb = shadow.getElementById('df-toolbar-wrapper');
      if (tb && !tb.classList.contains('hidden')) {
        const tbRect = tb.getBoundingClientRect();
        if (clientX >= tbRect.left - 6 && clientX <= tbRect.right + 6 &&
            clientY >= tbRect.top - 6 && clientY <= tbRect.bottom + 6) {
          return true;
        }
      }
      const openPopouts = shadow.querySelectorAll('.df-popout.open, #df-highlighter-popout.open, #df-draw-popout.open, #df-shapes-popout.open, #df-stamp-popout.open, #df-spotlight-popout.open, #df-laser-popout.open');
      for (const pop of openPopouts) {
        const pRect = pop.getBoundingClientRect();
        if (clientX >= pRect.left - 6 && clientX <= pRect.right + 6 &&
            clientY >= pRect.top - 6 && clientY <= pRect.bottom + 6) {
          return true;
        }
      }
      const mb = shadow.getElementById('df-min-badge');
      if (mb && mb.classList.contains('open')) {
        const mbRect = mb.getBoundingClientRect();
        if (clientX >= mbRect.left && clientX <= mbRect.right &&
            clientY >= mbRect.top && clientY <= mbRect.bottom) {
          return true;
        }
      }
      if (selectedShape && transformOverlay && transformOverlay.style.display !== 'none') {
        const actionBar = shadow.getElementById('df-action-bar');
        if (actionBar) {
          const actRect = actionBar.getBoundingClientRect();
          if (clientX >= actRect.left - 8 && clientX <= actRect.right + 8 &&
              clientY >= actRect.top - 8 && clientY <= actRect.bottom + 8) {
            return true;
          }
        }
      }
      if (freeformPolyState && freeformPolyState.donePillEl) {
        const pillRect = freeformPolyState.donePillEl.getBoundingClientRect();
        if (clientX >= pillRect.left - 6 && clientX <= pillRect.right + 6 &&
            clientY >= pillRect.top - 6 && clientY <= pillRect.bottom + 6) {
          return true;
        }
      }
    }

    // 4. Native PDF Viewer Detection (Edge / Chrome / Chromium local & web PDFs)
    if (checkIsNativePdf()) {
      // In Edge & Chrome native PDF viewers, the top bar contains native controls (zoom, page selector, save, print, etc.)
      if (clientY !== undefined && clientY < 56) {
        return true;
      }
      // Right edge native scrollbar zone
      if (clientX !== undefined && clientX > window.innerWidth - 18) {
        return true;
      }
      // All other areas of the PDF document are 100% DRAWABLE!
      return false;
    }

    // 5. Web PDF.js Viewer Top Toolbar Detection
    if (target && target.closest) {
      if (target.closest('viewer-toolbar, viewer-page-selector, #toolbarViewer, #toolbarContainer')) {
        return true;
      }
    } else if (clientY !== undefined && clientY < 56 && clientX !== undefined && document.elementsFromPoint) {
      const els = document.elementsFromPoint(clientX, clientY);
      const isPdfToolbar = els.some(el => el.matches && el.matches('viewer-toolbar, viewer-page-selector, #toolbarViewer, #toolbarContainer'));
      if (isPdfToolbar) return true;
    }

    // 6. Smart "Type & Select" Interactive Element Detection
    if (isWebpageElement(target) && isInteractiveTypeOrSelectElement(target)) {
      return true;
    }

    // 7. Deep stack check across all elements at (clientX, clientY)
    if (clientX !== undefined && clientY !== undefined && document.elementsFromPoint) {
      const elements = document.elementsFromPoint(clientX, clientY);
      for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        if (!el || el === host || shadow.contains(el)) continue;
        if (el.id === 'drawflow-overlay-root' || el.id === 'drawflow-svg-layer' || el.id === 'df-laser-svg' || el.id === 'df-laser-canvas') continue;
        if (el.classList && el.classList.contains('drawflow-inner-svg')) continue;
        if (el === document.documentElement || el === document.body) continue;
        if (isInteractiveTypeOrSelectElement(el)) {
          return true;
        }
      }
    }

    return false;
  }

  function isInteractiveTypeOrSelectElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el === host || shadow.contains(el)) return true;
    if (el.id === 'drawflow-overlay-root' || el.id === 'drawflow-svg-layer' || el.id === 'df-laser-svg' || el.id === 'df-laser-canvas') return false;
    if (el.classList && el.classList.contains('drawflow-inner-svg')) return false;
    if (el === document.documentElement || el === document.body) return false;

    // A. Direct or closest typing input, textarea, contenteditable, or textbox role
    if (el.closest) {
      const inputEl = el.closest(
        'input, textarea, select, option, optgroup, datalist, ' +
        '[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], ' +
        '[role="textbox"], [role="searchbox"], [role="spinbutton"], [role="combobox"], ' +
        '.monaco-editor, .CodeMirror, .cm-editor, .ace_editor, .ql-editor, .ProseMirror, [data-lexical-editor="true"]'
      );
      if (inputEl) {
        const tag = (inputEl.tagName || '').toLowerCase();
        if (tag === 'input') {
          const it = (inputEl.getAttribute('type') || 'text').toLowerCase();
          if (!NON_TYPING_INPUT_TYPES.has(it)) return true;
        } else {
          return true;
        }
      }
    }

    // B. Direct match for search bar components (pill wrappers, search icons, mic/lens buttons, inner inputs)
    // Matches without height restriction because these are strictly dedicated search components!
    if (el.closest) {
      const searchPill = el.closest(
        '.RNNXgb, .SDkEP, .A8SBwf, .gLFyf, .a4bIc, .dRYYxd, .minidiv, .iblpc, .BKRPfd, .XDyW0e, .Gdd5U, ' +
        'ytd-searchbox, #search-form, #search-input, ' +
        '.cdx-text-input, .MuiInputBase-root, .ant-input-affix-wrapper, .ant-input-wrapper, ' +
        '[class*="search-box" i], [class*="search-bar" i], [class*="search-input" i], [class*="search-container" i], ' +
        '[id*="search-box" i], [id*="search-bar" i], [id*="search-input" i]'
      );
      if (searchPill) {
        return true;
      }
    }

    // C. Search forms, search containers, and search headers (up to 320px tall)
    if (el.closest) {
      const isGoogle = !!(window.location && window.location.hostname && window.location.hostname.includes('google.'));
      const searchForm = el.closest(
        'form[role="search"], [role="search"], search, #searchform, form#tsf, [id*="searchform" i], [id*="search-form" i], [class*="searchform" i]' +
        (isGoogle ? ', #hdr, .sfbg, .crJ18e, #hdtb, #hdtb-msb, .MUxGbd, [role="navigation"]' : '')
      );
      if (searchForm) {
        const r = searchForm.getBoundingClientRect();
        if (r.height <= 320) {
          return true;
        }
      }
    }

    // D. Any container that directly houses an active typing input or textarea (clicking padding / icon inside input field)
    if (el.querySelector) {
      const childInput = el.querySelector('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="image"]), textarea, [contenteditable="true"], [role="textbox"], [role="searchbox"]');
      if (childInput) {
        const r = el.getBoundingClientRect();
        if (r.height <= 260) {
          return true;
        }
      }
    }

    // E. Autocomplete / Suggestions / Search History Dropdown List (Google, Bing, Amazon search suggestions)
    if (el.closest) {
      const dropdown = el.closest(
        '.OBMEnb, .G43f7e, .sbct, .wM6W7d, ' +
        '[class*="autocomplete" i], [class*="suggestion" i], [class*="dropdown-menu" i], ' +
        '.ant-select-dropdown, .react-select__menu, .MuiAutocomplete-popper, [role="listbox"]'
      );
      if (dropdown) return true;
    }

    // F. Dropdown and Combobox Controls
    if (el.closest) {
      const combobox = el.closest('[role="combobox"], [role="listbox"], select, option, optgroup, datalist, .ant-select, .react-select__control, .MuiSelect-select');
      if (combobox) {
        const r = combobox.getBoundingClientRect();
        if (r.height <= 260) {
          return true;
        }
      }
    }

    return false;
  }

  // Smart Auto-Detection for clickable UI controls, buttons, links, expandable chapters, accordions, and cards
  function isClickableControlNode(el) {
    if (!el || el.nodeType !== 1) return false;
    const initTag = el.tagName ? el.tagName.toLowerCase() : '';
    if (initTag === 'canvas') return false;

    // Fast bailout for PDF page text/canvas layers so drawing on PDF pages takes 0.001ms
    if (el.closest && el.closest('.textLayer, .canvasWrapper, .react-pdf__Page__textContent, .react-pdf__Page__canvas')) {
      return !!(el.closest('a[href], button, [role="button"]'));
    }

    // 1. Direct click on a compact webpage SVG icon (e.g. chapter expand chevron ⌄, close, menu, arrow icon)
    const svgOwner = (initTag === 'svg') ? el : (el.closest ? el.closest('svg') : null);
    if (svgOwner && svgOwner.id !== 'drawflow-svg-layer' && !(svgOwner.classList && svgOwner.classList.contains('drawflow-inner-svg'))) {
      const sr = svgOwner.getBoundingClientRect();
      if (sr.width >= 6 && sr.width <= 48 && sr.height >= 6 && sr.height <= 48) {
        return true;
      }
    }

    const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
    const maxRowW = Math.max(1250, vw * 0.96);
    let node = el;
    let depth = 0;

    while (node && node !== document.body && node !== document.documentElement && depth < 6) {
      if (node === lastActiveScrollContainer || node.id === 'viewerContainer') break;
      if (!node.matches) {
        node = node.parentElement;
        depth++;
        continue;
      }

      const tag = node.tagName ? node.tagName.toLowerCase() : '';
      if (tag === 'main' || tag === 'article' || tag === 'table' || tag === 'blockquote' || tag === 'canvas') {
        break;
      }
      if (node.classList && (node.classList.contains('pdfViewer') || node.classList.contains('react-pdf__Document') || node.classList.contains('react-pdf__Page'))) {
        break;
      }

      const cw = node.clientWidth || 0;
      const ch = node.clientHeight || 0;
      // Stop climbing if we reached a large full-page wrapper
      if (ch > 540 && cw > 480) {
        break;
      }

      // Only stop on a <p> if it's a large multi-line prose paragraph, NEVER on short <p> titles inside chapter cards!
      if (tag === 'p' && ch > 90 && (node.textContent || '').length > 220) {
        break;
      }

      const validRowDims = (cw >= 12 && cw <= maxRowW && ch >= 12 && ch <= 175);
      const validCardDims = (cw >= 40 && cw <= 480 && ch >= 40 && ch <= 540);

      // 2. Semantic interactive controls, links, buttons, inline cursor:pointer, and ARIA/data expandable triggers
      if ((node.style && node.style.cursor === 'pointer') || node.matches(
        'button, summary, a[href], select, option, optgroup, label[for], ' +
        'input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"], input[type="range"], input[type="color"], input[type="file"], ' +
        '[role="button"], [role="tab"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="switch"], [role="checkbox"], [role="radio"], [role="combobox"], [role="listbox"], [role="treeitem"], [role="link"], ' +
        '[aria-expanded], [aria-controls], [aria-haspopup], [data-state="open"], [data-state="closed"], [data-expanded], [data-accordion-item], [data-accordion-trigger], [data-radix-collection-item], [onclick], [tabindex="0"], ' +
        '.cdx-radio, .cdx-checkbox, .cdx-button, .cdx-toggle-button, .cdx-select, .mw-ui-button, .vector-pinnable-header-toggle-button, .vector-dropdown-checkbox, .MuiAccordionSummary-root, .ant-collapse-header, .cursor-pointer'
      )) {
        if (validRowDims || validCardDims || (cw === 0 && ch === 0)) {
          return true;
        }
      }

      if (tag === 'label' && validRowDims && node.querySelector('input[type="radio"], input[type="checkbox"], select')) {
        return true;
      }

      // 3. Class-based interactive / accordion / chapter header detection
      const clsStr = (typeof node.className === 'string') ? node.className : '';
      if (clsStr && (validRowDims || validCardDims) && /\b(cursor-pointer|accordion|collaps|expand|chapter|clickable|dropdown-toggle|card-header)\b/i.test(clsStr)) {
        return true;
      }

      // 4. Structural Expandable / Chapter / Accordion Row Detection (e.g. PW Books "CH-1 Some Basic Concepts Of Chemistry ... ⌄")
      if ((tag === 'div' || tag === 'li' || tag === 'section' || tag === 'header') &&
          ch >= 28 && ch <= 150 && cw >= 160 && cw <= maxRowW &&
          node.childElementCount >= 1 && node.childElementCount <= 12) {
        const svgs = node.querySelectorAll('svg');
        if (svgs.length > 0 && svgs.length <= 6) {
          const txtLen = (node.textContent || '').trim().length;
          if (txtLen > 0 && txtLen <= 300) {
            const r = node.getBoundingClientRect();
            for (let i = 0; i < svgs.length; i++) {
              const s = svgs[i];
              if (s.id === 'drawflow-svg-layer' || (s.classList && s.classList.contains('drawflow-inner-svg'))) continue;
              const sr = s.getBoundingClientRect();
              if (sr.width >= 8 && sr.width <= 42 && sr.height >= 8 && sr.height <= 42 && sr.left >= r.right - 110) {
                return true;
              }
            }
          }
        }
      }

      node = node.parentElement;
      depth++;
    }

    return false;
  }

  function isClickableControlElement(target, clientX, clientY) {
    if (isWebpageElement(target)) {
      return isClickableControlNode(target);
    }
    if (clientX !== undefined && clientY !== undefined) {
      const realEl = getRealElementUnderPoint(clientX, clientY);
      if (realEl && isClickableControlNode(realEl)) {
        return true;
      }
    }
    return false;
  }

  // Synchronize drawing layer interactivity & smart cursor feedback
  function updateLayerInteractivity(clientX, clientY, targetEl) {
    const docEl = document.documentElement;
    if (!state.active) {
      if (docEl.style.cursor) docEl.style.cursor = '';
      docEl.classList.remove(...TOOL_DOC_CLASSES);
      const layers = getActiveSvgLayers();
      layers.forEach(l => {
        l.classList.add('df-layer-passthrough');
        l.classList.remove('df-layer-active', 'df-cursor-eraser', 'df-cursor-highlighter', 'df-cursor-text', 'df-cursor-star', 'df-cursor-laser');
      });
      return;
    }

    if (state.tool === 'cursor') {
      const starUnderMouse = findStarUnderClientPoint(clientX, clientY, 40);
      const shapeUnderMouse = starUnderMouse ? null : findDrawnElementAtClientPoint(clientX, clientY);
      const nextCur = (shapeUnderMouse || starUnderMouse) ? 'pointer' : '';
      if (docEl.style.cursor !== nextCur) {
        docEl.style.cursor = nextCur;
      }
      const layers = getActiveSvgLayers();
      layers.forEach(l => {
        if (!l.classList.contains('df-layer-passthrough')) {
          l.classList.add('df-layer-passthrough');
          l.classList.remove('df-layer-active', 'df-cursor-eraser', 'df-cursor-highlighter', 'df-cursor-text', 'df-cursor-star', 'df-cursor-laser');
        }
      });
      docEl.classList.remove(...TOOL_DOC_CLASSES);
      return;
    }

    const isUI = isNonDrawableZone(targetEl || null, clientX, clientY);

    if (isUI) {
      // Over inputs / selects / extension toolbar -> native cursor
      docEl.classList.remove(...TOOL_DOC_CLASSES);
      if (checkIsNativePdf()) {
        const mainLayer = document.getElementById('drawflow-svg-layer');
        if (mainLayer) {
          mainLayer.classList.add('df-layer-passthrough');
          mainLayer.classList.remove('df-layer-active');
        }
      }
    } else {
      // Over drawable content -> smart drawing cursor (only mutate classList if changed!)
      let desiredClass = 'df-draw-active';
      if (state.tool === 'eraser') desiredClass = 'df-draw-eraser';
      else if (state.tool === 'text') desiredClass = 'df-draw-text';
      else if (state.tool === 'vanishing') desiredClass = 'df-draw-vanishing';
      else if (state.tool === 'highlighter') desiredClass = 'df-draw-highlighter';
      else if (state.tool === 'star' || state.tool === 'stamp') desiredClass = 'df-draw-star';
      else if (state.tool === 'laser') desiredClass = 'df-draw-laser';

      if (!docEl.classList.contains(desiredClass)) {
        docEl.classList.remove(...TOOL_DOC_CLASSES);
        docEl.classList.add(desiredClass);
      }

      // For true native PDF embed tabs in Edge/Chrome, activate layer to intercept clicks
      if (checkIsNativePdf()) {
        const mainLayer = document.getElementById('drawflow-svg-layer');
        if (mainLayer) {
          activateLayerWithCursor(mainLayer);
        }
      }
    }
  }

  let pointerDownClient = null;
  let maxDragDistance = 0;
  let hasDraggedStroke = false;
  let startedOnClickableControl = false;
  let didEraseOnCurrentStroke = false;
  let lastSuppressedClickTime = 0;
  let existingShapeUnderDown = null;
  let lastClickedStarContext = null;
  let penWasLifted = false;
  let activeProtectedRects = null;

  // --- STRICT ANTI-SELECTION & ANTI-DRAG EVENT GUARDS ---
  // Completely eliminates blue text selection highlights and element drag ghosts while allowing input selection
  window.addEventListener('selectstart', (e) => {
    if (!checkValidOrCleanup() || !state.active) return;
    if (state.tool !== 'cursor' && !e.shiftKey) {
      const el = e.target && e.target.nodeType === 1 ? e.target : e.target?.parentElement;
      if (el && (isNonDrawableZone(el, lastClientX, lastClientY) || el.closest?.('input, textarea, [contenteditable="true"], [contenteditable=""], [role="textbox"], [role="searchbox"], .df-text-input-box'))) {
        return;
      }
      e.preventDefault();
    }
  }, { capture: true, signal: instanceSignal });

  window.addEventListener('dragstart', (e) => {
    if (!checkValidOrCleanup() || !state.active) return;
    if (state.tool !== 'cursor') {
      e.preventDefault();
    }
  }, { capture: true, signal: instanceSignal });

  // Suppress synthetic click events ONLY right after a real drag-draw / erase / shape / sticker / text action,
  // allowing genuine single-clicks (< 6px drag) to toggle webpage options, buttons, radios, checkboxes, and links!
  window.addEventListener('click', (e) => {
    if (!checkValidOrCleanup() || !state.active) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (e.target === host || path.includes(host) || path.includes(shadow)) return;
    if (Date.now() - lastSuppressedClickTime < 400) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }, { capture: true, signal: instanceSignal });

  window.addEventListener('auxclick', (e) => {
    if (!checkValidOrCleanup() || !state.active) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (e.target === host || path.includes(host) || path.includes(shadow)) return;
    if (Date.now() - lastSuppressedClickTime < 400) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }, { capture: true, signal: instanceSignal });

  // --- UNIFIED POINTER CAPTURE: INSTANT DRAWING WITH NATIVE ZERO-LAG SCROLL ---
  window.addEventListener('pointerdown', onPointerDown, { capture: true, signal: instanceSignal });
  window.addEventListener('pointermove', onPointerMove, { capture: true, signal: instanceSignal });
  window.addEventListener('pointerup', onPointerUp, { capture: true, signal: instanceSignal });
  window.addEventListener('pointercancel', onPointerUp, { capture: true, signal: instanceSignal });

  // Native Wheel / Trackpad Scroll Passthrough
  // With layers passthrough by default, scrolling on PW App & web pages is 100% native, instant (0ms latency)
  window.addEventListener('wheel', (e) => {
    if (!checkValidOrCleanup() || !state.active) return;
    if (state.spotlightActive && (e.altKey || e.shiftKey)) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -1 : 1;
      state.spotlightRadius = Math.max(60, Math.min(360, (state.spotlightRadius || 150) + delta * 12));
      const slider = shadow.getElementById('df-spotlight-size-slider');
      const sizeValEl = shadow.getElementById('df-spotlight-size-val');
      const headerValEl = shadow.getElementById('df-spotlight-header-val');
      if (slider) slider.value = state.spotlightRadius;
      if (sizeValEl) sizeValEl.textContent = `${state.spotlightRadius}px`;
      if (headerValEl) headerValEl.textContent = `${state.spotlightRadius}px`;
      updateSpotlightView();
      return;
    }
    if (isDrawing) return; // Do not interrupt an active mouse draw stroke!

    if (checkIsNativePdf()) {
      const mainLayer = document.getElementById('drawflow-svg-layer');
      if (mainLayer) {
        mainLayer.classList.add('df-layer-passthrough');
        mainLayer.classList.remove('df-layer-active');
        clearTimeout(wheelScrollTimeout);
        wheelScrollTimeout = setTimeout(() => {
          if (state.tool !== 'cursor') activateLayerWithCursor(mainLayer);
        }, 80);
      }
    }
  }, { passive: false, capture: true, signal: instanceSignal });

  window.addEventListener('resize', () => {
    if (!checkValidOrCleanup()) return;
    ensureSavedLayersConnected();
    syncStickyTopHeadersZIndex(true);
    if (freeformPolyState && freeformPolyState.active && freeformPolyState.points && freeformPolyState.points.length >= 3) {
      showOrUpdateFreeformDonePill();
    }
  }, { signal: instanceSignal });

  function migrateStrandedMainLayerToScrollContainer(scrollEl) {
    if (!scrollEl || scrollEl === document.body || scrollEl === document.documentElement || !scrollEl.isConnected) return;
    const mainLayer = document.getElementById('drawflow-svg-layer');
    if (!mainLayer || !mainLayer.isConnected) return;
    const mainTarget = getDrawingTarget(mainLayer);
    if (!mainTarget || mainTarget.children.length === 0) return;

    const vh = window.innerHeight || document.documentElement.clientHeight || 768;
    if (window.scrollY > 4 || document.documentElement.scrollHeight > vh + 24) return;

    const innerLayer = getOrCreateSvgLayer(scrollEl);
    const innerTarget = getDrawingTarget(innerLayer);
    if (!innerTarget || innerTarget === mainTarget) return;

    const rect = scrollEl.getBoundingClientRect();
    const dx = -rect.left - (scrollEl.clientLeft || 0) + (scrollEl.scrollLeft || 0);
    const dy = -rect.top - (scrollEl.clientTop || 0) + (scrollEl.scrollTop || 0);

    const children = Array.from(mainTarget.children);
    children.forEach(el => {
      if (el._dfAnchorEl) {
        if (!el._dfAnchorEl.isConnected) {
          // Dead anchor wali drawing delete mat karo — yahi "save ke baad wapas aane par pehli chhod baki vanish" bug tha. Skip karke main layer me hi rakho.
          return;
        }
        if (el._dfAnchorEl !== scrollEl && !scrollEl.contains(el._dfAnchorEl)) {
          return;
        }
      }
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        const geom = getShapeGeometry(el);
        if (geom) {
          setShapeGeometry(el, moveShapeGeometry(geom, dx, dy));
        } else if (el.classList && el.classList.contains('df-star-trail-group')) {
          if (el._dfPoints) {
            el._dfPoints = el._dfPoints.map(p => ({ x: p.x + dx, y: p.y + dy }));
          }
          el.querySelectorAll('.df-star-marker').forEach(m => {
            const scx = parseFloat(m.getAttribute('data-star-cx'));
            const scy = parseFloat(m.getAttribute('data-star-cy'));
            if (!isNaN(scx) && !isNaN(scy)) {
              const ncx = scx + dx;
              const ncy = scy + dy;
              m.setAttribute('data-star-cx', ncx);
              m.setAttribute('data-star-cy', ncy);
              const prevT = m.getAttribute('transform') || '';
              const rotMatch = prevT.match(/rotate\([^)]+\)/);
              m.setAttribute('transform', `translate(${ncx}, ${ncy})${rotMatch ? ' ' + rotMatch[0] : ''}`);
            }
          });
        }
      }
      innerTarget.appendChild(el);
      state.undoStack.forEach(item => {
        if (item && item.element === el && item.parent === mainTarget) {
          item.parent = innerTarget;
        }
      });
    });
    if (currentSvgLayer === mainLayer) {
      currentContainer = scrollEl;
      currentSvgLayer = innerLayer;
    }
  }

  window.addEventListener('scroll', (e) => {
    if (!checkValidOrCleanup()) return;
    const t = e ? e.target : null;
    if (t && t.nodeType === 1 && t !== document.documentElement && t !== document.body && t !== host && !shadow.contains(t)) {
      if (t.clientWidth >= 240 && t.clientHeight >= 180) {
        lastActiveScrollContainer = t;
      }
    }
    if (scrollDimRaf) return;
    scrollDimRaf = requestAnimationFrame(() => {
      scrollDimRaf = null;
      ensureSavedLayersConnected();
      syncStickyTopHeadersZIndex(false);
      if (typeof ensureToolbarDockedAndVisible === 'function') {
        ensureToolbarDockedAndVisible();
      }
      if (typeof syncBookReaderPageVisibility === 'function') {
        syncBookReaderPageVisibility();
      }
      if (freeformPolyState && freeformPolyState.active && freeformPolyState.points && freeformPolyState.points.length >= 3) {
        showOrUpdateFreeformDonePill();
      }
    });
  }, { capture: true, passive: true, signal: instanceSignal });

  // Pre-initialize main SVG drawing layer so it is instantly ready before any clicks
  getOrCreateSvgLayer(null);

  function handleExistingReactionClick(starHit, clientX, clientY) {
    const now = Date.now();
    // Instant single-click delete (0ms latency!) + Double-click ripple cluster burst!
    const isDblClick = (now - lastStarClickTime < 480) &&
      lastClickedStarCoord &&
      Math.hypot(clientX - lastClickedStarCoord.x, clientY - lastClickedStarCoord.y) < 80;

    const hit = starHit || (isDblClick ? lastClickedStarContext : null);

    if (isDblClick && hit) {
      lastStarClickTime = 0;
      lastClickedStarCoord = null;
      const ctx = hit;
      lastClickedStarContext = null;
      burstStarCluster(ctx);
      return true;
    }

    if (starHit) {
      lastStarClickTime = now;
      lastClickedStarCoord = { x: clientX, y: clientY };
      lastClickedStarContext = starHit;
      removeStarWithSparkle(starHit);
      return true;
    }
    return false;
  }

  function isClickInsideSelectedShapeControls(e) {
    if (freeformPolyState && freeformPolyState.active) return false;
    if (!selectedShape || !transformOverlay || transformOverlay.style.display === 'none') {
      return false;
    }

    // 1. Direct Composed Path inspection (100% Shadow DOM safe, works for clicks, scrollbars, items)
    const path = (typeof e.composedPath === 'function') ? e.composedPath() : [];
    if (path.length > 0) {
      if (
        (transformOverlay && path.includes(transformOverlay)) ||
        (selectionBox && path.includes(selectionBox)) ||
        (actionFontPopover && path.includes(actionFontPopover)) ||
        (actionColorPopover && path.includes(actionColorPopover)) ||
        (actionFillPopover && path.includes(actionFillPopover))
      ) {
        return true;
      }
      for (const el of path) {
        if (el && el.classList) {
          if (
            el.classList.contains('df-font-item') ||
            el.classList.contains('df-font-item-name') ||
            el.classList.contains('df-font-item-desc') ||
            el.classList.contains('df-font-item-badge') ||
            el.classList.contains('df-action-font-popover') ||
            el.classList.contains('df-action-color-popover') ||
            el.classList.contains('df-action-color-circle') ||
            el.classList.contains('df-floating-action-bar') ||
            el.classList.contains('df-action-btn') ||
            el.classList.contains('df-selection-box') ||
            el.classList.contains('df-resize-handle') ||
            el.classList.contains('df-rotate-handle') ||
            el.classList.contains('df-rotate-knob') ||
            el.classList.contains('df-rotate-stem')
          ) {
            return true;
          }
        }
      }
    }

    const x = e.clientX;
    const y = e.clientY;

    // Check if clicked directly on the selected shape itself (or its path/stroke/text)
    const hitShape = findDrawnElementAtClientPoint(x, y);
    if (hitShape && hitShape === selectedShape) {
      return true;
    }

    if (selectionBox) {
      const selRect = selectionBox.getBoundingClientRect();
      if (x >= selRect.left - 10 && x <= selRect.right + 10 &&
          y >= selRect.top - 10 && y <= selRect.bottom + 10) {
        return true;
      }
    }

    const actionBar = shadow.getElementById('df-action-bar');
    if (actionBar) {
      const actRect = actionBar.getBoundingClientRect();
      if (x >= actRect.left - 10 && x <= actRect.right + 10 &&
          y >= actRect.top - 10 && y <= actRect.bottom + 10) {
        return true;
      }
    }

    if (actionFontPopover && actionFontPopover.style.display !== 'none') {
      const popRect = actionFontPopover.getBoundingClientRect();
      if (x >= popRect.left - 8 && x <= popRect.right + 8 &&
          y >= popRect.top - 8 && y <= popRect.bottom + 8) {
        return true;
      }
    }

    if (actionColorPopover && actionColorPopover.style.display !== 'none') {
      const popRect = actionColorPopover.getBoundingClientRect();
      if (x >= popRect.left - 8 && x <= popRect.right + 8 &&
          y >= popRect.top - 8 && y <= popRect.bottom + 8) {
        return true;
      }
    }

    if (actionFillPopover && actionFillPopover.style.display !== 'none') {
      const popRect = actionFillPopover.getBoundingClientRect();
      if (x >= popRect.left - 8 && x <= popRect.right + 8 &&
          y >= popRect.top - 8 && y <= popRect.bottom + 8) {
        return true;
      }
    }

    // Smart Quadratic Curve Dedicated Handles (Bend Handle + Endpoints P0 & P1)
    if (curveBendHandle && curveBendHandle.style.display !== 'none') {
      const bRect = curveBendHandle.getBoundingClientRect();
      if (x >= bRect.left - 14 && x <= bRect.right + 14 &&
          y >= bRect.top - 14 && y <= bRect.bottom + 14) {
        return true;
      }
    }

    if (curveP0Handle && curveP0Handle.style.display !== 'none') {
      const p0Rect = curveP0Handle.getBoundingClientRect();
      if (x >= p0Rect.left - 12 && x <= p0Rect.right + 12 &&
          y >= p0Rect.top - 12 && y <= p0Rect.bottom + 12) {
        return true;
      }
    }

    if (curveP1Handle && curveP1Handle.style.display !== 'none') {
      const p1Rect = curveP1Handle.getBoundingClientRect();
      if (x >= p1Rect.left - 12 && x <= p1Rect.right + 12 &&
          y >= p1Rect.top - 12 && y <= p1Rect.bottom + 12) {
        return true;
      }
    }

    if (isMovingPolyVertex) return true;
    if (polyVerticesLayer && polyVerticesLayer.style.display !== 'none') {
      const vHandles = polyVerticesLayer.querySelectorAll('.df-poly-vertex-handle');
      for (const vh of vHandles) {
        const vr = vh.getBoundingClientRect();
        if (x >= vr.left - 8 && x <= vr.right + 8 && y >= vr.top - 8 && y <= vr.bottom + 8) {
          return true;
        }
      }
    }

    const geom = getShapeGeometry(selectedShape);
    if (geom && geom.type === 'curve') {
      const midClient = localToClientCoords({ x: (geom.x0 + geom.x1) / 2, y: (geom.y0 + geom.y1) / 2 }, selectedShape);
      const ctrlClient = localToClientCoords({ x: geom.cx, y: geom.cy }, selectedShape);
      const dGuide = distToSegment(x, y, midClient.clientX, midClient.clientY, ctrlClient.clientX, ctrlClient.clientY);
      if (dGuide <= 18) {
        return true;
      }
    }

    return false;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // FREEFORM POINT-TO-POINT POLYGON ENGINE (CUSTOM MULTI-VERTEX SHAPE)
  // • Click point anywhere to add vertices
  // • Real-time rubberband guide line follows cursor
  // • Snaps to start point with glowing green indicator when closing
  // • Double-click or Enter finishes & closes shape
  // • Backspace/Delete removes last vertex; Escape cancels
  // ═══════════════════════════════════════════════════════════════════════
  // (State initialized at top of module)

  function isPointInFixedOrStickyBar(target, clientX, clientY) {
    let el = target;
    let depth = 0;
    while (el && el !== document.body && el !== document.documentElement && depth < 12) {
      if (el.nodeType === 1) {
        const tag = (el.tagName || '').toLowerCase();
        if (tag === 'header' || tag === 'nav' || el.getAttribute('role') === 'banner' || el.getAttribute('role') === 'navigation') {
          try {
            const pos = window.getComputedStyle(el).position;
            if (pos === 'fixed' || pos === 'sticky') return true;
          } catch (_) {}
        }
        try {
          const pos = window.getComputedStyle(el).position;
          if (pos === 'fixed' || pos === 'sticky') {
            const r = el.getBoundingClientRect();
            if ((r.top <= 14 && r.height <= 260) || (r.bottom >= window.innerHeight - 14 && r.height <= 140)) {
              return true;
            }
          }
        } catch (_) {}
      }
      el = el.parentElement;
      depth++;
    }
    return false;
  }

  function isPolygonRestrictedPoint(e, target, clientX, clientY, container) {
    if (clientX === undefined || clientY === undefined) return true;

    // Viewport bounds check
    if (clientX < 0 || clientX > window.innerWidth || clientY < 0 || clientY > window.innerHeight) {
      return true;
    }

    // Extension UI elements (host, shadow root, toolbar, done pill, transform overlay, screenshot card)
    if (target) {
      if (target === host || host.contains(target) || shadow.contains(target)) return true;
      if (target.closest && target.closest('#drawflow-overlay-root, .df-text-input-box, #df-transform-overlay, .df-shot-preview-card, #df-poly-done-pill')) return true;
    }
    const path = (e && typeof e.composedPath === 'function') ? e.composedPath() : [];
    if (path.includes(host) || path.includes(shadow)) return true;

    // Non-drawable UI zones & protected input rects (Google search bar, inputs, textareas, etc.)
    if (isNonDrawableZone(target, clientX, clientY)) return true;
    if (isPointInProtectedRects(clientX, clientY)) return true;

    // Fixed or sticky headers, navbars, floating toolbars on webpages
    if (isPointInFixedOrStickyBar(target, clientX, clientY)) return true;

    // Buttons, interactive inputs, navigation links, and tabs
    if (target && target.closest) {
      const btnOrNav = target.closest('button, [role="button"], [role="tab"], [role="menuitem"], nav a, header a, .nav-link, .menu-item');
      if (btnOrNav) return true;
    }

    // Container boundary check (if polygon is anchored to a specific scrollable or bounded container)
    if (container && container !== document.body && container !== document.documentElement && container.isConnected) {
      try {
        const cRect = container.getBoundingClientRect();
        if (clientX < cRect.left - 20 || clientX > cRect.right + 20 ||
            clientY < cRect.top - 20 || clientY > cRect.bottom + 20) {
          return true;
        }
      } catch (_) {}
    }

    return false;
  }

  function cleanupFreeformPolyHelpers() {
    if (freeformPolyState.guideLine && freeformPolyState.guideLine.parentNode) {
      freeformPolyState.guideLine.parentNode.removeChild(freeformPolyState.guideLine);
    }
    if (freeformPolyState.startMarker && freeformPolyState.startMarker.parentNode) {
      freeformPolyState.startMarker.parentNode.removeChild(freeformPolyState.startMarker);
    }
    if (freeformPolyState.vertexMarkers) {
      freeformPolyState.vertexMarkers.forEach(m => {
        if (m && m.parentNode) m.parentNode.removeChild(m);
      });
    }
    if (freeformPolyState.donePillEl && freeformPolyState.donePillEl.parentNode) {
      freeformPolyState.donePillEl.parentNode.removeChild(freeformPolyState.donePillEl);
      freeformPolyState.donePillEl = null;
    }
  }

  function resetFreeformPolyState() {
    freeformPolyState = {
      active: false,
      points: [],
      element: null,
      guideLine: null,
      startMarker: null,
      vertexMarkers: [],
      container: null,
      layer: null,
      target: null,
      donePillEl: null
    };
    isDrawing = false;
  }

  function positionFreeformShapeActions(pill) {
    if (!pill || !freeformPolyState.active || !freeformPolyState.points || freeformPolyState.points.length < 3) return;
    const startPt = freeformPolyState.points[0];
    const clientPos = localToClientCoords(startPt, freeformPolyState.container || freeformPolyState.element);

    const pillWidth = 52;
    const pillHeight = 26;
    let posX = clientPos.clientX - (pillWidth / 2);
    let posY = clientPos.clientY - 30;

    if (posX + pillWidth > window.innerWidth - 8) {
      posX = window.innerWidth - pillWidth - 8;
    }
    if (posX < 8) {
      posX = 8;
    }
    if (posY < 52) {
      posY = clientPos.clientY + 18;
    }
    if (posY + pillHeight > window.innerHeight - 8) {
      posY = window.innerHeight - pillHeight - 8;
    }

    pill.style.left = `${posX}px`;
    pill.style.top = `${posY}px`;
  }

  function showOrUpdateFreeformDonePill() {
    if (!freeformPolyState.active || !freeformPolyState.points || freeformPolyState.points.length < 3) {
      if (freeformPolyState.donePillEl && freeformPolyState.donePillEl.parentNode) {
        freeformPolyState.donePillEl.parentNode.removeChild(freeformPolyState.donePillEl);
        freeformPolyState.donePillEl = null;
      }
      if (freeformPolyState.startMarker) {
        const ring = freeformPolyState.startMarker.querySelector('.df-start-ring');
        if (ring) {
          ring.setAttribute('stroke', state.color);
          ring.setAttribute('fill', 'rgba(255, 255, 255, 0.2)');
        }
      }
      return;
    }

    if (freeformPolyState.startMarker) {
      const ring = freeformPolyState.startMarker.querySelector('.df-start-ring');
      if (ring) {
        ring.setAttribute('stroke', '#34C759');
        ring.setAttribute('fill', 'rgba(52, 199, 89, 0.25)');
      }
    }

    if (!freeformPolyState.donePillEl || !freeformPolyState.donePillEl.isConnected) {
      const pill = document.createElement('div');
      pill.className = 'df-poly-done-pill';
      pill.id = 'df-poly-done-pill';
      pill.innerHTML = `
        <button class="df-poly-round-btn df-poly-btn-confirm" id="df-poly-confirm-btn" title="Complete shape (Enter, Space, or Click)">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        </button>
        <button class="df-poly-round-btn df-poly-btn-cancel" id="df-poly-cancel-btn" title="Cancel shape (Esc)">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      `;

      pill.querySelector('#df-poly-confirm-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        finishFreeformPolygon();
      });

      pill.querySelector('#df-poly-cancel-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        cancelFreeformPolygon();
      });

      shadow.appendChild(pill);
      freeformPolyState.donePillEl = pill;
    }

    positionFreeformShapeActions(freeformPolyState.donePillEl);
  }

  function finishFreeformPolygon() {
    if (!freeformPolyState.active || !freeformPolyState.element) return;
    const pts = freeformPolyState.points;
    const el = freeformPolyState.element;
    const target = freeformPolyState.target;

    cleanupFreeformPolyHelpers();

    if (!pts || pts.length < 3) {
      if (el && el.parentNode) el.parentNode.removeChild(el);
      resetFreeformPolyState();
      return;
    }

    const pointsStr = pts.map(p => `${p.x},${p.y}`).join(' ');
    el.setAttribute('points', pointsStr);

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    pts.forEach(p => {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    });
    const w = Math.max(10, maxX - minX);
    const h = Math.max(10, maxY - minY);
    el.setAttribute('data-geom-x', minX);
    el.setAttribute('data-geom-y', minY);
    el.setAttribute('data-geom-w', w);
    el.setAttribute('data-geom-h', h);
    el.setAttribute('data-points-json', JSON.stringify(pts));
    el.setAttribute('data-sides', pts.length);

    try {
      const pageInfo = pts.length > 0 ? detectBookPageAtPoint(pts[0].x, pts[0].y) : null;
      if (pageInfo && pageInfo.pageNum) {
        el.setAttribute('data-df-page', pageInfo.pageNum);
        el._dfPageNum = pageInfo.pageNum;
      }
    } catch (_) {}

    if (target) {
      dfPushUndo({ type: 'create', element: el, parent: target });
      state.redoStack = [];
    }

    resetFreeformPolyState();
    showToast(`Polygon Created (${pts.length} Vertices)`);
  }

  function cancelFreeformPolygon() {
    if (!freeformPolyState.active) return;
    if (freeformPolyState.element && freeformPolyState.element.parentNode) {
      freeformPolyState.element.parentNode.removeChild(freeformPolyState.element);
    }
    cleanupFreeformPolyHelpers();
    resetFreeformPolyState();
    showToast('Polygon Cancelled');
  }

  function onPointerDown(e) {
    if (!checkValidOrCleanup() || !state.active || isDraggingSlider) return;
    if (isSketchBoardEvent(e)) {
      try { closeAllPopouts(); } catch (_) {}
      return; // Sketch board handles its own drawing
    }
    clearTimeout(wheelScrollTimeout);
    maxDragDistance = 0;
    hasDraggedStroke = false;
    didEraseOnCurrentStroke = false;
    startedOnClickableControl = false;

    // Check if clicked inside extension toolbar
    const tb = shadow.getElementById('df-toolbar-wrapper');
    const isToolbarClick = tb && !tb.classList.contains('hidden') && (() => {
      const r = tb.getBoundingClientRect();
      return e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6;
    })();

    // Unified Popout Outside-Click & Dismissal Check
    const openPopCfg = (typeof getOpenPopoutConfig === 'function') ? getOpenPopoutConfig() : null;
    if (openPopCfg) {
      const openPop = shadow.getElementById(openPopCfg.popId);
      const openWrap = openPopCfg.wrapId ? shadow.getElementById(openPopCfg.wrapId) : null;
      const openTrigger = openPopCfg.triggerId ? shadow.getElementById(openPopCfg.triggerId) : null;
      const openBtn = openPopCfg.btnId ? shadow.getElementById(openPopCfg.btnId) : null;

      const path = (typeof e.composedPath === 'function') ? e.composedPath() : [];
      const isInsideOpenPop = (openPop && (openPop.contains(e.target) || path.includes(openPop))) ||
                              (openWrap && (openWrap.contains(e.target) || path.includes(openWrap)));

      // 1. If clicked inside the currently open popout or its controls -> allow interaction!
      if (isInsideOpenPop) {
        return;
      }

      // 2. If clicked on this popout's own chevron toggle trigger or button -> let its click handler toggle it off!
      const isCurrentPopoutTrigger = (openTrigger && (openTrigger.contains(e.target) || path.includes(openTrigger))) ||
                                     (openBtn && (openBtn.contains(e.target) || path.includes(openBtn)));
      if (isCurrentPopoutTrigger) {
        return;
      }

      // 3. User clicked outside the open popout:
      // Close all open popouts cleanly!
      closeAllPopouts();

      // If clicked inside the toolbar on another tool button, let that button activate
      if (isToolbarClick || path.includes(host) || path.includes(shadow)) {
        return;
      }

      // If clicked outside on the webpage/canvas:
      // Smoothly dismiss the box WITHOUT dropping stickers, drawing marks, or triggering web links!
      lastSuppressedClickTime = Date.now();
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    // 0. IF A TEXT EDITOR CARD IS CURRENTLY OPEN:
    const openTextEditor = shadow.querySelector('.df-text-editor-card');
    if (openTextEditor) {
      const path = e.composedPath ? e.composedPath() : [];
      if (openTextEditor.contains(e.target) || path.includes(openTextEditor)) {
        return; // Allow normal interaction inside the text editor card
      }
      if (typeof openTextEditor._dfCommit === 'function') {
        openTextEditor._dfCommit(true);
      }
      if (isToolbarClick || (e.target && (host.contains(e.target) || shadow.contains(e.target)))) {
        return;
      }
      lastSuppressedClickTime = Date.now();
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    // 1. IF A SHAPE IS CURRENTLY SELECTED:
    if (selectedShape) {
      // If clicked inside the shape handles, drag area, action bar or color popovers -> allow interaction!
      if (isClickInsideSelectedShapeControls(e)) {
        return;
      }

      // If clicked directly on the currently selected shape -> keep selected and allow moving!
      const otherShape = findDrawnElementAtClientPoint(e.clientX, e.clientY);
      if (otherShape && otherShape === selectedShape) {
        const isAnyPopoverOpen = (actionFontPopover && actionFontPopover.style.display !== 'none') ||
                                 (actionColorPopover && actionColorPopover.style.display !== 'none') ||
                                 (actionFillPopover && actionFillPopover.style.display !== 'none');
        if (isAnyPopoverOpen) {
          closeAllPopovers();
        }
        return;
      }

      // If clicked directly on another drawn shape on the page -> switch selection to it!
      if (otherShape && otherShape !== selectedShape) {
        selectShape(otherShape);
        lastSuppressedClickTime = Date.now();
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // If a popover (font, color, or fill) is currently open:
      // Clicking outside should ONLY close the popover and KEEP the shape selected!
      const isAnyPopoverOpen = (actionFontPopover && actionFontPopover.style.display !== 'none') ||
                               (actionColorPopover && actionColorPopover.style.display !== 'none') ||
                               (actionFillPopover && actionFillPopover.style.display !== 'none') ||
                               (selectionBox && selectionBox.classList.contains('popover-open'));
      if (isAnyPopoverOpen) {
        closeAllPopovers();
        lastSuppressedClickTime = Date.now();
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // User clicked outside at ANY random point (slide, video, header, text, background, anywhere!) -> INSTANT DESELECT / DONE!
      deselectShape();

      // If user clicked the extension toolbar, allow toolbar click to proceed
      if (isToolbarClick || (e.target && (host.contains(e.target) || shadow.contains(e.target)))) {
        return;
      }

      // Otherwise consume the deselect click so no accidental drawing mark or button trigger happens!
      lastSuppressedClickTime = Date.now();
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    // 1.5 Check if clicked inside the freeform polygon completion pill
    const polyDonePill = shadow.getElementById('df-poly-done-pill');
    if (polyDonePill) {
      const path = (typeof e.composedPath === 'function') ? e.composedPath() : [];
      if (polyDonePill.contains(e.target) || path.includes(polyDonePill)) {
        return;
      }
    }

    // 2. Check if clicked on UI zone, toolbar, input, or select dropdown
    if (isNonDrawableZone(e.target, e.clientX, e.clientY)) {
      if (freeformPolyState && freeformPolyState.active) {
        if (freeformPolyState.element) {
          freeformPolyState.element.setAttribute('points', freeformPolyState.points.map(p => `${p.x},${p.y}`).join(' '));
        }
        if (freeformPolyState.guideLine) {
          freeformPolyState.guideLine.setAttribute('opacity', '0');
        }
      }
      return; // DO NOT DRAW! Let normal typing / select / click interaction happen!
    }

    pointerDownClient = { x: e.clientX, y: e.clientY };
    startedOnClickableControl = !checkIsNativePdf() && isClickableControlElement(e.target, e.clientX, e.clientY);

    // 2.5 Priority Reaction / Sticker Hit Test (Single Click Pop & Double Click Domino Cluster Burst)
    // Runs BEFORE shape selection so clicking or double-clicking near a sticker always cleanly removes stickers!
    const isRecentStarClick = (Date.now() - lastStarClickTime < 480) && lastClickedStarCoord &&
      Math.hypot(e.clientX - lastClickedStarCoord.x, e.clientY - lastClickedStarCoord.y) < 80;
    const starHitNear = findStarUnderClientPoint(e.clientX, e.clientY, 48);

    if ((starHitNear || isRecentStarClick) && state.tool !== 'pen' && state.tool !== 'highlighter' && state.tool !== 'vanishing') {
      if (handleExistingReactionClick(starHitNear, e.clientX, e.clientY)) {
        isDrawing = false;
        lastSuppressedClickTime = Date.now();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }

    existingShapeUnderDown = findDrawnElementAtClientPoint(e.clientX, e.clientY);

    // 3. Direct Selection Guard for shapes:
    // If user clicked directly on an existing shape (and is NOT actively plotting vertices or using eraser or stamping stickers):
    // Select that shape immediately so user can edit it!
    if (existingShapeUnderDown && !freeformPolyState.active && state.tool !== 'eraser' && state.tool !== 'star' && state.tool !== 'stamp') {
      selectShape(existingShapeUnderDown);
      if (state.tool !== 'cursor') {
        setTool('cursor');
      }
      lastSuppressedClickTime = Date.now();
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    if (state.tool === 'cursor') {
      return;
    }

    // 4. Reaction & Star Gestures (Magic Slash, Domino Cluster Burst, Instant Single Pop)
    if (state.tool === 'star' || state.tool === 'stamp') {
      const isSlashTrigger = (e.button === 2) || e.altKey || (e.shiftKey && !e.ctrlKey && !e.metaKey);
      if (isSlashTrigger) {
        isSlashingStars = true;
        slashedStarsThisDrag = [];
        currentContainer = findPageOrScrollContainer(e.clientX, e.clientY, e.target);
        currentSvgLayer = getOrCreateSvgLayer(currentContainer);
        cacheActiveStrokeMetrics(currentContainer);
        activateLayerWithCursor(currentSvgLayer);
        const coords = getTargetCoords(e, currentContainer);
        slashPoints = [coords];

        // Create glowing stardust slash blade path
        const drawTarget = getDrawingTarget(currentSvgLayer);
        slashPathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        slashPathEl.setAttribute('class', 'df-stardust-slash-path');
        slashPathEl.setAttribute('d', buildSmoothD(slashPoints));
        drawTarget.appendChild(slashPathEl);

        // Check if there is an existing reaction right where slash started
        const startHit = findStarUnderClientPoint(e.clientX, e.clientY);
        if (startHit) {
          slashedStarsThisDrag.push(startHit);
          burstSingleStarWithParticles(startHit);
        }

        isDrawing = false;
        lastSuppressedClickTime = Date.now();
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Check if clicking directly on an existing reaction (Instant 1-click single delete OR Double-click Domino Cluster Burst)
      const starHit = findStarUnderClientPoint(e.clientX, e.clientY, 48);
      if (handleExistingReactionClick(starHit, e.clientX, e.clientY)) {
        isDrawing = false;
        lastSuppressedClickTime = Date.now();
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // If user clicked a clickable/expandable webpage element (chapter row, accordion, option, button, link) while in Sticker tool, open/click it instead of stamping over it!
      if (startedOnClickableControl) {
        return;
      }
    }

    // 5. Only draw on primary left click
    if (e.button !== 0) return;

    // Find the actual slide, page, or scrolling container under the cursor
    currentContainer = findPageOrScrollContainer(e.clientX, e.clientY, e.target);
    currentSvgLayer = getOrCreateSvgLayer(currentContainer);
    cacheActiveStrokeMetrics(currentContainer);

    const coords = getTargetCoords(e, currentContainer);

    // Text Tool
    if (state.tool === 'text') {
      const existing = findTextUnderClientPoint(e.clientX, e.clientY);
      if (existing) {
        lastSuppressedClickTime = Date.now();
        e.preventDefault();
        e.stopPropagation();
        selectShape(existing.element);
        isDrawing = false;
        return;
      }
      // If user clicked an interactive/expandable control (e.g. chapter row, button, accordion, link), let the click open it instead of spawning a text input!
      if (startedOnClickableControl) {
        isDrawing = false;
        return;
      }
      lastSuppressedClickTime = Date.now();
      e.preventDefault();
      e.stopPropagation();
      spawnTextInput(e.clientX, e.clientY, coords, currentContainer, null, e.target);
      isDrawing = false;
      return;
    }

    // Pointer Trail (Laser)
    if (state.tool === 'laser') {
      isDrawing = true;
      laserHoverPos = { x: e.clientX, y: e.clientY };
      const rawSt = state.laserStyle || 'stream';
      const isStardust = (rawSt === 'stardust' || rawSt === 'comet' || rawSt === 'sparkle');
      const isPlasma = (rawSt === 'plasma' || rawSt === 'electric' || rawSt === 'glow');

      if (state.laserSparksEnabled) {
        if (isPlasma) {
          createLaserShockwave(e.clientX, e.clientY);
          createLaserPlasmaEmission(e.clientX, e.clientY, null);
        } else if (isStardust) {
          createLaserStardustBurst(e.clientX, e.clientY, 12);
        } else {
          createLaserShockwave(e.clientX, e.clientY);
          createLaserSparks(e.clientX, e.clientY, 8);
        }
      }
      laserRibbonPoints.push({
        x: e.clientX,
        y: e.clientY,
        time: Date.now(),
        width: (state.laserBeamWidth || 14) * 1.3
      });
      ensureLaserCanvas();
      startLaserLoop();
      return;
    }

    // Stroke Eraser
    if (state.tool === 'eraser') {
      isDrawing = true;
      didEraseOnCurrentStroke = eraseAtPoint(e);
      if (didEraseOnCurrentStroke) {
        lastSuppressedClickTime = Date.now();
        activateLayerWithCursor(currentSvgLayer);
        e.preventDefault();
      }
      return;
    }

    // Freeform Point-to-Point Polygon Tool
    if (state.tool === 'polygon') {
      const isRestricted = isPolygonRestrictedPoint(e, e.target, e.clientX, e.clientY, freeformPolyState.active ? freeformPolyState.container : null);
      if (isRestricted) {
        if (freeformPolyState.active) {
          if (freeformPolyState.element) {
            freeformPolyState.element.setAttribute('points', freeformPolyState.points.map(p => `${p.x},${p.y}`).join(' '));
          }
          if (freeformPolyState.guideLine) {
            freeformPolyState.guideLine.setAttribute('opacity', '0');
          }
        }
        return;
      }

      currentContainer = (freeformPolyState.active && freeformPolyState.container) ? freeformPolyState.container : findPageOrScrollContainer(e.clientX, e.clientY, e.target);
      currentSvgLayer = (freeformPolyState.active && freeformPolyState.layer) ? freeformPolyState.layer : getOrCreateSvgLayer(currentContainer);
      activateLayerWithCursor(currentSvgLayer);
      const coords = getTargetCoords(e, currentContainer);

      if (!coords || !isFinite(coords.x) || !isFinite(coords.y) || isNaN(coords.x) || isNaN(coords.y)) {
        return;
      }

      const drawTarget = getDrawingTarget(currentSvgLayer);

      if (!freeformPolyState.active) {
        // Point 1: Origin
        freeformPolyState.active = true;
        freeformPolyState.points = [coords];
        freeformPolyState.container = currentContainer;
        freeformPolyState.layer = currentSvgLayer;
        freeformPolyState.target = drawTarget;
        freeformPolyState.vertexMarkers = [];

        const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        poly.setAttribute('stroke', state.color);
        poly.setAttribute('stroke-width', state.width);
        poly.setAttribute('stroke-linejoin', 'round');
        poly.setAttribute('stroke-linecap', 'round');
        poly.setAttribute('data-shape', 'polygon');
        poly.setAttribute('fill', state.fillShape ? state.color : 'none');
        if (state.fillShape) poly.setAttribute('fill-opacity', '0.24');
        poly.setAttribute('points', `${coords.x},${coords.y}`);
        drawTarget.appendChild(poly);
        freeformPolyState.element = poly;

        const startMarker = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        startMarker.setAttribute('class', 'df-freeform-start-marker');
        startMarker.style.pointerEvents = 'none';
        startMarker.innerHTML = `
          <circle class="df-start-ring" cx="${coords.x}" cy="${coords.y}" r="8" fill="rgba(255,255,255,0.2)" stroke="${state.color}" stroke-width="2.2"/>
          <circle cx="${coords.x}" cy="${coords.y}" r="3.5" fill="#ffffff"/>
        `;
        drawTarget.appendChild(startMarker);
        freeformPolyState.startMarker = startMarker;

        const guide = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        guide.setAttribute('class', 'df-freeform-guide-line');
        guide.setAttribute('x1', coords.x);
        guide.setAttribute('y1', coords.y);
        guide.setAttribute('x2', coords.x);
        guide.setAttribute('y2', coords.y);
        guide.setAttribute('stroke', state.color);
        guide.setAttribute('stroke-width', state.width);
        guide.setAttribute('stroke-dasharray', '5,4');
        guide.setAttribute('opacity', '0.85');
        guide.style.pointerEvents = 'none';
        drawTarget.appendChild(guide);
        freeformPolyState.guideLine = guide;

        showToast('Click to add points • Click ✓ Tick button or press Enter to finish');
        lastSuppressedClickTime = Date.now();
        e.preventDefault();
        e.stopPropagation();
        return;
      } else {
        // If user clicks on or close to the starting point (Point 1), finish and close the polygon!
        if (freeformPolyState.points.length >= 3) {
          const startPt = freeformPolyState.points[0];
          const distToStart = Math.hypot(coords.x - startPt.x, coords.y - startPt.y);
          if (distToStart <= 18) {
            finishFreeformPolygon();
            lastSuppressedClickTime = Date.now();
            e.preventDefault();
            e.stopPropagation();
            return;
          }
        }

        const lastPt = freeformPolyState.points[freeformPolyState.points.length - 1];
        const distToLast = Math.hypot(coords.x - lastPt.x, coords.y - lastPt.y);

        if (distToLast < 4) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        // Wild jump safety guard: if distance is impossibly huge due to container mismatch, ignore
        if (distToLast > 3500) {
          return;
        }

        freeformPolyState.points.push(coords);
        const currentPointsStr = freeformPolyState.points.map(p => `${p.x},${p.y}`).join(' ');
        freeformPolyState.element.setAttribute('points', currentPointsStr);

        freeformPolyState.guideLine.setAttribute('x1', coords.x);
        freeformPolyState.guideLine.setAttribute('y1', coords.y);
        freeformPolyState.guideLine.setAttribute('opacity', '0.85');

        const vDot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        vDot.setAttribute('cx', coords.x);
        vDot.setAttribute('cy', coords.y);
        vDot.setAttribute('r', '3.5');
        vDot.setAttribute('fill', state.color);
        vDot.style.pointerEvents = 'none';
        freeformPolyState.target.appendChild(vDot);
        freeformPolyState.vertexMarkers.push(vDot);

        showOrUpdateFreeformDonePill();

        lastSuppressedClickTime = Date.now();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }

    // Start New Drawing Stroke / Shape / Stamp
    // NOTE: For Pen, Highlighter, Vanishing Ink, and Shapes on web pages, we keep the SVG layer in passthrough
    // on pointerdown and only activate it once the pointer drags >= threshold in onPointerMove.
    // This guarantees that a simple single-click lands mousedown & mouseup on the underlying webpage
    // chapter/accordion/option/button/radio/checkbox/link and triggers its native click event seamlessly!
    isDrawing = true;
    penWasLifted = false;
    activeProtectedRects = getProtectedRects();
    if (checkIsNativePdf() || state.tool === 'stamp' || state.tool === 'star' || !startedOnClickableControl) {
      if (checkIsNativePdf() || state.tool === 'stamp' || state.tool === 'star') {
        activateLayerWithCursor(currentSvgLayer);
      }
      e.preventDefault();
    }

    currentPoints = [coords];
    currentStart = coords;
    const drawTarget = getDrawingTarget(currentSvgLayer);

    if (state.tool === 'pen' || state.tool === 'highlighter' || state.tool === 'vanishing') {
      currentElement = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      currentElement.setAttribute('fill', 'none');

      if (state.tool === 'highlighter') {
        const hlCol = state.color || '#FFE600';
        const hlWidth = Math.max(14, Math.min(60, state.highlighterWidth || 28));
        currentElement.setAttribute('stroke-linecap', 'round');
        currentElement.setAttribute('stroke-linejoin', 'round');
        currentElement.classList.add('df-hl-freehand', 'df-highlighter-stroke');
        currentElement.setAttribute('stroke', hlCol);
        currentElement.setAttribute('stroke-width', hlWidth);
        currentElement.setAttribute('stroke-opacity', '0.38');
      } else if (state.tool === 'vanishing') {
        currentElement.setAttribute('stroke-linecap', 'round');
        currentElement.setAttribute('stroke-linejoin', 'round');
        const vWidth = Math.max(2, Math.min(32, state.width || 4));
        const col = state.color || '#FFE600';
        const glowProf = getVanishingGlowProfile(col);
        currentElement.classList.remove('df-highlighter-stroke', 'df-hl-freehand');
        currentElement.setAttribute('stroke', col);
        currentElement.setAttribute('stroke-width', vWidth);
        currentElement.setAttribute('stroke-opacity', '1');
        currentElement.style.setProperty('--df-neon-color', glowProf.color);
        currentElement.style.setProperty('--df-neon-glow-outer', glowProf.outer);
        currentElement.style.setProperty('--df-neon-glow-ambient', glowProf.ambient);
        currentElement._glowFilter = glowProf.filter;
        currentElement.style.filter = `drop-shadow(0 0 2px #ffffff) drop-shadow(0 0 6px ${glowProf.color}) drop-shadow(0 0 12px ${glowProf.outer})`;
        currentElement.style.opacity = '1';
        currentElement.classList.add('df-vanishing-stroke', 'df-vanishing-drawing');
      } else {
        const penWidth = Math.max(1, Math.min(32, state.width || 4));
        currentElement.classList.remove('df-highlighter-stroke', 'df-hl-freehand', 'df-vanishing-stroke');
        currentElement.setAttribute('stroke', state.color || '#FFE600');
        currentElement.setAttribute('stroke-width', penWidth);
        currentElement.setAttribute('stroke-opacity', '1');
        currentElement.setAttribute('stroke-linecap', 'round');
        currentElement.setAttribute('stroke-linejoin', 'round');
        currentElement.style.mixBlendMode = 'normal';
        currentElement.style.opacity = '1';
      }

      currentElement.setAttribute('d', buildSmoothD(currentPoints));
      drawTarget.appendChild(currentElement);
    } else if (state.tool === 'rect') {
      currentElement = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      currentElement.setAttribute('stroke', state.color);
      currentElement.setAttribute('stroke-width', state.width);
      currentElement.setAttribute('rx', '3');
      currentElement.setAttribute('fill', state.fillShape ? state.color : 'none');
      if (state.fillShape) currentElement.setAttribute('fill-opacity', '0.24');
      drawTarget.appendChild(currentElement);
    } else if (state.tool === 'rounded-rect') {
      currentElement = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      currentElement.setAttribute('stroke', state.color);
      currentElement.setAttribute('stroke-width', state.width);
      currentElement.setAttribute('rx', '14');
      currentElement.setAttribute('ry', '14');
      currentElement.setAttribute('fill', state.fillShape ? state.color : 'none');
      if (state.fillShape) currentElement.setAttribute('fill-opacity', '0.24');
      drawTarget.appendChild(currentElement);
    } else if (state.tool === 'circle') {
      currentElement = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      currentElement.setAttribute('stroke', state.color);
      currentElement.setAttribute('stroke-width', state.width);
      currentElement.setAttribute('fill', state.fillShape ? state.color : 'none');
      if (state.fillShape) currentElement.setAttribute('fill-opacity', '0.24');
      drawTarget.appendChild(currentElement);
    } else if (state.tool === 'line') {
      currentElement = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      currentElement.setAttribute('stroke', state.color);
      currentElement.setAttribute('stroke-width', state.width);
      currentElement.setAttribute('stroke-linecap', 'round');
      currentElement.setAttribute('x1', coords.x);
      currentElement.setAttribute('y1', coords.y);
      currentElement.setAttribute('x2', coords.x);
      currentElement.setAttribute('y2', coords.y);
      drawTarget.appendChild(currentElement);
    } else if (state.tool === 'curve') {
      currentElement = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      currentElement.setAttribute('stroke', state.color);
      currentElement.setAttribute('stroke-width', state.width);
      currentElement.setAttribute('stroke-linecap', 'round');
      currentElement.setAttribute('stroke-linejoin', 'round');
      currentElement.setAttribute('fill', 'none');
      currentElement.setAttribute('data-shape', 'curve');
      currentElement.setAttribute('data-x0', coords.x);
      currentElement.setAttribute('data-y0', coords.y);
      currentElement.setAttribute('data-cx', coords.x);
      currentElement.setAttribute('data-cy', coords.y);
      currentElement.setAttribute('data-x1', coords.x);
      currentElement.setAttribute('data-y1', coords.y);
      currentElement.setAttribute('d', `M ${coords.x} ${coords.y} Q ${coords.x} ${coords.y} ${coords.x} ${coords.y}`);
      drawTarget.appendChild(currentElement);
    } else if (state.tool === 'arrow') {
      currentElement = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      currentElement.setAttribute('stroke', state.color);
      currentElement.setAttribute('fill', state.color);
      currentElement.innerHTML = `
        <line x1="${coords.x}" y1="${coords.y}" x2="${coords.x}" y2="${coords.y}" stroke-width="${state.width}" stroke-linecap="round"/>
        <polygon points="${coords.x},${coords.y} ${coords.x},${coords.y} ${coords.x},${coords.y}"/>
      `;
      drawTarget.appendChild(currentElement);
    } else if (state.tool === 'double-arrow') {
      currentElement = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      currentElement.setAttribute('stroke', state.color);
      currentElement.setAttribute('fill', state.color);
      currentElement.setAttribute('data-shape', 'double-arrow');
      currentElement.innerHTML = `
        <line x1="${coords.x}" y1="${coords.y}" x2="${coords.x}" y2="${coords.y}" stroke-width="${state.width}" stroke-linecap="round"/>
        <polygon points="${coords.x},${coords.y} ${coords.x},${coords.y} ${coords.x},${coords.y}"/>
        <polygon points="${coords.x},${coords.y} ${coords.x},${coords.y} ${coords.x},${coords.y}"/>
      `;
      drawTarget.appendChild(currentElement);
    } else if (state.tool === 'triangle' || state.tool === 'diamond') {
      currentElement = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      currentElement.setAttribute('stroke', state.color);
      currentElement.setAttribute('stroke-width', state.width);
      currentElement.setAttribute('stroke-linejoin', 'round');
      currentElement.setAttribute('stroke-linecap', 'round');
      currentElement.setAttribute('data-shape', state.tool);
      currentElement.setAttribute('fill', state.fillShape ? state.color : 'none');
      if (state.fillShape) currentElement.setAttribute('fill-opacity', '0.24');
      currentElement.setAttribute('points', `${coords.x},${coords.y} ${coords.x},${coords.y} ${coords.x},${coords.y}`);
      drawTarget.appendChild(currentElement);
    } else if (state.tool === 'stamp' || state.tool === 'star') {
      hasDraggedStroke = true;
      lastSuppressedClickTime = Date.now();
      currentElement = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      currentElement.classList.add('df-star-trail-group', 'df-stamp-trail-group');
      currentElement._dfPoints = [];
      lastStarCoord = { x: coords.x, y: coords.y };
      starCountInTrail = 0;
      const stampType = (state.tool === 'star') ? 'star' : (state.stampType || 'heart');
      const stampSize = state.stampSizePx || 34;
      stampItemInsideGroup(currentElement, coords.x, coords.y, stampType, stampSize, state.color, starCountInTrail);
      starCountInTrail++;
      drawTarget.appendChild(currentElement);
    }
    if (currentElement) {
      currentElement._dfAnchorEl = getAnchorElementForAnnotation(e.clientX, e.clientY, currentContainer, e.target);
      const pageInfo = detectBookPageAtPoint(e.clientX, e.clientY);
      if (pageInfo && pageInfo.pageNum) {
        currentElement.setAttribute('data-df-page', pageInfo.pageNum);
        currentElement._dfPageNum = pageInfo.pageNum;
      }
    }
  }

  function onPointerMove(e) {
    if (!checkValidOrCleanup() || !state.active || isDraggingSlider) return;
    if (!isDrawing && isSketchBoardEvent(e)) return;

    // Fast 0ms path: When mouse is over the toolbar/extension UI, skip heavy SVG loops & prevent cursor conflicts
    if (!isDrawing && !isSlashingStars && !freeformPolyState.active && isNonDrawableZone(e.target, e.clientX, e.clientY)) {
      if (document.documentElement.style.cursor) {
        document.documentElement.style.cursor = '';
      }
      return;
    }
    if (state.spotlightActive) {
      updateSpotlightView(e.clientX, e.clientY);
    }
    if (isSlashingStars) {
      if (slashPathEl && currentContainer) {
        const coords = getTargetCoords(e, currentContainer);
        slashPoints.push(coords);
        slashPathEl.setAttribute('d', buildSmoothD(slashPoints));

        // Slice through any star crossed by this stroke segment
        const segmentHits = findStarsAlongSegment(lastClientX, lastClientY, e.clientX, e.clientY);
        segmentHits.forEach(hit => {
          if (hit.star && !slashedStarsThisDrag.some(item => item.star === hit.star)) {
            slashedStarsThisDrag.push(hit);
            burstSingleStarWithParticles(hit);
          }
        });
      }
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      e.preventDefault();
      return;
    }

    lastClientX = e.clientX;
    lastClientY = e.clientY;

    if (!isDrawing && !freeformPolyState.active && !isSlashingStars && !isMovingShape && !isResizingShape && !isMovingPolyVertex && !isBendingCurve) {
      const hoveredShape = findDrawnElementAtClientPoint(e.clientX, e.clientY);
      if (hoveredShape) {
        document.documentElement.style.cursor = 'pointer';
      } else if (document.documentElement.style.cursor === 'pointer' && state.tool !== 'cursor') {
        document.documentElement.style.cursor = '';
      }
    }

    if (isDrawing && pointerDownClient) {
      const moveDist = Math.hypot(e.clientX - pointerDownClient.x, e.clientY - pointerDownClient.y);
      if (moveDist > maxDragDistance) {
        maxDragDistance = moveDist;
      }
      const dragThreshold = startedOnClickableControl ? 12 : 5;
      if (maxDragDistance >= dragThreshold && !hasDraggedStroke) {
        hasDraggedStroke = true;
        if (document.documentElement.classList.contains('df-over-clickable')) {
          document.documentElement.classList.remove('df-over-clickable');
        }
        try { window.getSelection()?.removeAllRanges(); } catch (_) {}
        if (currentSvgLayer && state.tool !== 'laser') {
          activateLayerWithCursor(currentSvgLayer);
        }
      }
    }

    // Laser pointer tracks continuous cursor movement with smooth flowing ray!
    if (state.tool === 'laser') {
      laserHoverPos = { x: e.clientX, y: e.clientY };
      const now = Date.now();
      const lastPt = laserRibbonPoints[laserRibbonPoints.length - 1];
      const dist = lastPt ? Math.hypot(e.clientX - lastPt.x, e.clientY - lastPt.y) : 999;
      if (dist > 3) {
        if (dist > 28 && lastPt) {
          // Mid-point interpolation for ultra-smooth high-speed cursor swings
          laserRibbonPoints.push({
            x: (lastPt.x + e.clientX) / 2,
            y: (lastPt.y + e.clientY) / 2,
            time: now - 8,
            width: state.laserBeamWidth || 14
          });
        }
        laserRibbonPoints.push({
          x: e.clientX,
          y: e.clientY,
          time: now,
          width: state.laserBeamWidth || 14
        });
        if (state.laserSparksEnabled) {
          const rawStyle = state.laserStyle || 'stream';
          const isStardust = (rawStyle === 'stardust' || rawStyle === 'comet' || rawStyle === 'sparkle');
          const isPlasma = (rawStyle === 'plasma' || rawStyle === 'electric' || rawStyle === 'glow');

          if (isStardust && dist > 4) {
            createLaserStardustEmission(e.clientX, e.clientY, lastPt, dist);
          } else if (isPlasma && dist > 14 && Math.random() < 0.45) {
            createLaserPlasmaEmission(e.clientX, e.clientY, lastPt);
          } else if (dist > 35 && Math.random() < 0.28) {
            createLaserSparks(e.clientX, e.clientY, 1);
          }
        }
        if (laserRibbonPoints.length > 150) {
          laserRibbonPoints.shift();
        }
      }
      ensureLaserCanvas();
      if (!laserAnimId) startLaserLoop();
      updateLayerInteractivity(e.clientX, e.clientY, e.target);
      return;
    }

    // Freeform Polygon live cursor tracking & guide line update (tracks seamlessly while plotting points)
    if (freeformPolyState.active && freeformPolyState.guideLine && freeformPolyState.container) {
      const isRestricted = isPolygonRestrictedPoint(e, e.target, e.clientX, e.clientY, freeformPolyState.container);
      if (isRestricted) {
        // Cursor is over restricted area (search bar, toolbar, header, etc.) -> hide guideline & keep preview clean!
        freeformPolyState.guideLine.setAttribute('opacity', '0');
        if (freeformPolyState.element) {
          freeformPolyState.element.setAttribute('points', freeformPolyState.points.map(p => `${p.x},${p.y}`).join(' '));
        }
      } else {
        const polyCoords = getTargetCoords(e, freeformPolyState.container);
        if (isFinite(polyCoords.x) && isFinite(polyCoords.y)) {
          freeformPolyState.guideLine.setAttribute('opacity', '0.85');
          freeformPolyState.guideLine.setAttribute('x2', polyCoords.x);
          freeformPolyState.guideLine.setAttribute('y2', polyCoords.y);
          freeformPolyState.guideLine.setAttribute('stroke', state.color);
          freeformPolyState.guideLine.setAttribute('stroke-dasharray', '5,4');

          if (state.fillShape && freeformPolyState.element) {
            const previewPts = [...freeformPolyState.points, polyCoords].map(p => `${p.x},${p.y}`).join(' ');
            freeformPolyState.element.setAttribute('points', previewPts);
          } else if (freeformPolyState.element) {
            freeformPolyState.element.setAttribute('points', freeformPolyState.points.map(p => `${p.x},${p.y}`).join(' '));
          }
        }
      }
      e.preventDefault();
      return;
    }

    if (!isDrawing) {
      if (e.target !== lastInteractTarget || Math.hypot(e.clientX - lastInteractX, e.clientY - lastInteractY) >= 8) {
        lastInteractTarget = e.target;
        lastInteractX = e.clientX;
        lastInteractY = e.clientY;
        updateLayerInteractivity(e.clientX, e.clientY, e.target);
      }
      return;
    }

    const coords = getTargetCoords(e, currentContainer);

    if (state.tool === 'eraser') {
      if (eraseAtPoint(e)) {
        didEraseOnCurrentStroke = true;
        lastSuppressedClickTime = Date.now();
      }
      return;
    }

    if (!currentElement) return;

    if (state.tool === 'pen' || state.tool === 'highlighter' || state.tool === 'vanishing') {
      let pt = coords;
      if (state.tool === 'highlighter' && state.highlighterMode === 'line' && currentStart) {
        if (isPointInProtectedRects(e.clientX, e.clientY)) {
          return;
        }
        const dx = coords.x - currentStart.x;
        const dy = coords.y - currentStart.y;
        const angle = Math.atan2(dy, dx) * 180 / Math.PI;
        if (e.shiftKey || Math.abs(angle) < 10 || Math.abs(angle) > 170) {
          pt = (Math.abs(dx) >= Math.abs(dy))
            ? { x: coords.x, y: currentStart.y }
            : { x: currentStart.x, y: coords.y };
        }
        currentPoints = [currentStart, pt];
      } else if (e.shiftKey && currentStart) {
        if (isPointInProtectedRects(e.clientX, e.clientY)) {
          return;
        }
        // Teacher straight-line assist: lock to horizontal or vertical axis
        const dx = Math.abs(coords.x - currentStart.x);
        const dy = Math.abs(coords.y - currentStart.y);
        pt = (dx >= dy)
          ? { x: coords.x, y: currentStart.y }
          : { x: currentStart.x, y: coords.y };
        if (state.tool === 'highlighter') {
          currentPoints = [currentStart, pt];
        } else {
          currentPoints.push(pt);
        }
      } else {
        // High-frequency 120Hz-240Hz coalesced pointer sampling with zero layout reads
        const coalesced = (typeof e.getCoalescedEvents === 'function') ? e.getCoalescedEvents() : null;
        if (coalesced && coalesced.length > 1) {
          for (let i = 0; i < coalesced.length; i++) {
            const ce = coalesced[i];
            if (isPointInProtectedRects(ce.clientX, ce.clientY)) {
              penWasLifted = true;
              continue;
            }
            const cp = getTargetCoords(ce, currentContainer);
            if (penWasLifted) {
              cp.break = true;
              penWasLifted = false;
              currentPoints.push(cp);
            } else {
              const last = currentPoints[currentPoints.length - 1];
              if (!last || Math.hypot(cp.x - last.x, cp.y - last.y) >= 1.5) {
                currentPoints.push(cp);
              }
            }
          }
        } else {
          if (isPointInProtectedRects(e.clientX, e.clientY)) {
            penWasLifted = true;
            return;
          }
          if (penWasLifted) {
            pt.break = true;
            penWasLifted = false;
            currentPoints.push(pt);
          } else {
            const last = currentPoints[currentPoints.length - 1];
            if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 1.5) {
              currentPoints.push(pt);
            }
          }
        }
      }
      currentElement.setAttribute('d', buildSmoothD(currentPoints));
    } else if (state.tool === 'rect' || state.tool === 'rounded-rect') {
      const minX = Math.min(currentStart.x, coords.x);
      const minY = Math.min(currentStart.y, coords.y);
      const w = Math.abs(coords.x - currentStart.x);
      const h = Math.abs(coords.y - currentStart.y);
      currentElement.setAttribute('x', minX);
      currentElement.setAttribute('y', minY);
      currentElement.setAttribute('width', w);
      currentElement.setAttribute('height', h);
    } else if (state.tool === 'circle') {
      const rx = Math.abs(coords.x - currentStart.x) / 2;
      const ry = Math.abs(coords.y - currentStart.y) / 2;
      const cx = Math.min(currentStart.x, coords.x) + rx;
      const cy = Math.min(currentStart.y, coords.y) + ry;
      currentElement.setAttribute('cx', cx);
      currentElement.setAttribute('cy', cy);
      currentElement.setAttribute('rx', rx);
      currentElement.setAttribute('ry', ry);
    } else if (state.tool === 'line') {
      currentElement.setAttribute('x2', coords.x);
      currentElement.setAttribute('y2', coords.y);
    } else if (state.tool === 'curve') {
      const fromX = currentStart.x;
      const fromY = currentStart.y;
      const toX = coords.x;
      const toY = coords.y;
      const dist = Math.hypot(toX - fromX, toY - fromY);
      const mx = (fromX + toX) / 2;
      const my = (fromY + toY) / 2;
      const nx = dist > 0 ? -(toY - fromY) / dist : 0;
      const ny = dist > 0 ? (toX - fromX) / dist : 0;
      const bend = Math.min(120, Math.max(12, dist * 0.26));
      const cx = mx + nx * bend;
      const cy = my + ny * bend;
      currentElement.setAttribute('data-x0', fromX);
      currentElement.setAttribute('data-y0', fromY);
      currentElement.setAttribute('data-cx', cx);
      currentElement.setAttribute('data-cy', cy);
      currentElement.setAttribute('data-x1', toX);
      currentElement.setAttribute('data-y1', toY);
      currentElement.setAttribute('d', `M ${fromX} ${fromY} Q ${cx} ${cy} ${toX} ${toY}`);
    } else if (state.tool === 'arrow') {
      const fromX = currentStart.x;
      const fromY = currentStart.y;
      const toX = coords.x;
      const toY = coords.y;
      const headLength = Math.max(14, state.width * 3.5);
      const angle = Math.atan2(toY - fromY, toX - fromX);

      const p1 = `${toX},${toY}`;
      const p2 = `${toX - headLength * Math.cos(angle - Math.PI / 6)},${toY - headLength * Math.sin(angle - Math.PI / 6)}`;
      const p3 = `${toX - headLength * Math.cos(angle + Math.PI / 6)},${toY - headLength * Math.sin(angle + Math.PI / 6)}`;

      const line = currentElement.querySelector('line');
      const poly = currentElement.querySelector('polygon');
      if (line) {
        line.setAttribute('x2', toX);
        line.setAttribute('y2', toY);
      }
      if (poly) {
        poly.setAttribute('points', `${p1} ${p2} ${p3}`);
      }
    } else if (state.tool === 'double-arrow') {
      const fromX = currentStart.x;
      const fromY = currentStart.y;
      const toX = coords.x;
      const toY = coords.y;
      const headLength = Math.max(14, state.width * 3.5);
      const angle = Math.atan2(toY - fromY, toX - fromX);

      const p1 = `${toX},${toY}`;
      const p2 = `${toX - headLength * Math.cos(angle - Math.PI / 6)},${toY - headLength * Math.sin(angle - Math.PI / 6)}`;
      const p3 = `${toX - headLength * Math.cos(angle + Math.PI / 6)},${toY - headLength * Math.sin(angle + Math.PI / 6)}`;

      const revAngle = angle + Math.PI;
      const q1 = `${fromX},${fromY}`;
      const q2 = `${fromX - headLength * Math.cos(revAngle - Math.PI / 6)},${fromY - headLength * Math.sin(revAngle - Math.PI / 6)}`;
      const q3 = `${fromX - headLength * Math.cos(revAngle + Math.PI / 6)},${fromY - headLength * Math.sin(revAngle + Math.PI / 6)}`;

      const line = currentElement.querySelector('line');
      const polys = currentElement.querySelectorAll('polygon');
      if (line) {
        line.setAttribute('x2', toX);
        line.setAttribute('y2', toY);
      }
      if (polys[0]) polys[0].setAttribute('points', `${p1} ${p2} ${p3}`);
      if (polys[1]) polys[1].setAttribute('points', `${q1} ${q2} ${q3}`);
    } else if (state.tool === 'triangle' || state.tool === 'diamond') {
      let minX = Math.min(currentStart.x, coords.x);
      let minY = Math.min(currentStart.y, coords.y);
      let w = Math.abs(coords.x - currentStart.x);
      let h = Math.abs(coords.y - currentStart.y);
      if (e.shiftKey) {
        const s = Math.max(w, h);
        w = s;
        h = s;
        if (coords.x < currentStart.x) minX = currentStart.x - s;
        if (coords.y < currentStart.y) minY = currentStart.y - s;
      }
      currentElement.setAttribute('data-geom-x', minX);
      currentElement.setAttribute('data-geom-y', minY);
      currentElement.setAttribute('data-geom-w', w);
      currentElement.setAttribute('data-geom-h', h);

      if (state.tool === 'triangle') {
        currentElement.setAttribute('points', computeTrianglePoints(minX, minY, w, h));
      } else if (state.tool === 'diamond') {
        currentElement.setAttribute('points', computeDiamondPoints(minX, minY, w, h));
      }
    } else if (state.tool === 'stamp' || state.tool === 'star') {
      if (lastStarCoord) {
        const stampSize = (state.tool === 'star') ? Math.max(20, Math.min(38, 14 + state.width * 1.5)) : (state.stampSizePx || 34);
        const spacing = Math.max(26, stampSize * 1.15);
        const dist = Math.hypot(coords.x - lastStarCoord.x, coords.y - lastStarCoord.y);
        if (dist >= spacing) {
          const stampType = (state.tool === 'star') ? 'star' : (state.stampType || 'heart');
          stampItemInsideGroup(currentElement, coords.x, coords.y, stampType, stampSize, state.color, starCountInTrail);
          lastStarCoord = { x: coords.x, y: coords.y };
          starCountInTrail++;
        }
      }
    }
  }

  let activeVanishingCluster = [];
  let vanishingClusterTimer = null;

  function clearActiveVanishingCluster() {
    if (vanishingClusterTimer) {
      clearTimeout(vanishingClusterTimer);
      vanishingClusterTimer = null;
    }
    activeVanishingCluster = [];
  }

  // Smooth Glowing Vanishing Ink Engine:
  // 1. Continuous radiant neon glow active from draw to dissolution
  // 2. Holds comfortably (~2.8s) and extends timer if user continues writing
  // 3. Zero abrupt exit animation (no shake, no popping embers, no thinning)
  // 4. Ultra-smooth organic half-cosine opacity fade-out to transparent
  function registerVanishingStroke(element, holdMs = 2800, fadeDurationMs = 1400) {
    if (!element) return;
    activeVanishingCluster.push(element);

    if (vanishingClusterTimer) {
      clearTimeout(vanishingClusterTimer);
      vanishingClusterTimer = null;
    }

    // Reset fading state if user draws another stroke in the same cluster
    activeVanishingCluster.forEach(el => {
      if (el && el.isConnected) {
        el.classList.remove('df-fading-out');
        el.style.opacity = '1';
      }
    });

    vanishingClusterTimer = setTimeout(() => {
      const clusterToDissolve = [...activeVanishingCluster];
      activeVanishingCluster = [];
      vanishingClusterTimer = null;

      clusterToDissolve.forEach(el => {
        if (el && el.isConnected) {
          dissolveVanishingStroke(el, fadeDurationMs);
        }
      });
    }, holdMs);
  }

  function dissolveVanishingStroke(element, fadeDurationMs = 1400) {
    if (!element || !element.isConnected) return;
    element.style.pointerEvents = 'none';
    element.classList.add('df-fading-out');

    const strokeCol = element.getAttribute('stroke') || (state && state.color) || '#FFE600';

    // Keep radiant neon optical bloom glow active throughout entire fade-out:
    // Never replace with blur or distort stroke shape
    if (element._glowFilter) {
      element.style.filter = element._glowFilter;
    } else if (typeof getVanishingGlowProfile === 'function') {
      const prof = getVanishingGlowProfile(strokeCol);
      if (prof && prof.filter) {
        element.style.filter = prof.filter;
      }
    }

    const startTime = performance.now();

    function step(now) {
      if (!element || !element.isConnected) return;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / fadeDurationMs);

      // Organic half-cosine fade: starts smoothly at 1.0, gently descends, and tapers softly into 0.0 with zero abrupt pop
      const opacity = 0.5 * (1 + Math.cos(Math.PI * progress));
      element.style.opacity = opacity.toFixed(3);

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        try {
          if (element.parentNode) {
            element.parentNode.removeChild(element);
          } else {
            element.remove();
          }
        } catch (_) {}
      }
    }
    requestAnimationFrame(step);
  }

  // Alias for backward compatibility
  function smoothFadeOutAndRemove(element, holdMs = 2800, fadeDurationMs = 1400) {
    registerVanishingStroke(element, holdMs, fadeDurationMs);
  }

  function onPointerUp(e) {
    if (!checkValidOrCleanup() || !state.active) return;
    if (!isDrawing && isSketchBoardEvent(e)) return;
    activeStrokeMetrics = null;
    if (isSlashingStars) {
      isSlashingStars = false;
      lastSuppressedClickTime = Date.now();
      const dyingSlashPath = slashPathEl;
      slashPathEl = null;
      slashPoints = [];

      if (dyingSlashPath) {
        dyingSlashPath.style.opacity = '0';
        setTimeout(() => {
          try { dyingSlashPath.remove(); } catch (_) {}
        }, 200);
      }

      if (slashedStarsThisDrag.length > 0) {
        const slashedItems = [...slashedStarsThisDrag];
        slashedStarsThisDrag = [];

        // Clean up empty parent groups
        const touchedGroups = new Set();
        slashedItems.forEach(item => {
          if (item.group) touchedGroups.add(item.group);
        });
        setTimeout(() => {
          touchedGroups.forEach(grp => {
            if (grp.querySelectorAll('.df-star-marker').length === 0 && grp.parentNode) {
              grp.remove();
            }
          });
        }, 180);

        dfPushUndo({
          type: 'cluster-delete',
          items: slashedItems,
          undo: () => {
            slashedItems.forEach(item => {
              if (item.group && !item.group.isConnected && item.target) {
                item.target.appendChild(item.group);
              }
              if (item.group) {
                item.group.appendChild(item.star);
                item.star.style.transform = '';
                item.star.style.opacity = '';
                item.star.style.transition = '';
                if (!item.group._dfPoints) item.group._dfPoints = [];
                const cx = parseFloat(item.star.getAttribute('data-star-cx'));
                const cy = parseFloat(item.star.getAttribute('data-star-cy'));
                item.group._dfPoints.push({ x: cx, y: cy });
              } else if (item.target) {
                item.target.appendChild(item.star);
                item.star.style.transform = '';
                item.star.style.opacity = '';
                item.star.style.transition = '';
              }
            });
          },
          redo: () => {
            const touched = new Set();
            slashedItems.forEach(item => {
              if (item.star && item.star.isConnected) item.star.remove();
              if (item.group) touched.add(item.group);
            });
            touched.forEach(grp => {
              if (grp.querySelectorAll('.df-star-marker').length === 0 && grp.parentNode) {
                grp.remove();
              }
            });
          }
        });
        state.redoStack = [];
        showToast(slashedItems.length > 1 ? `${slashedItems.length} stickers removed` : 'Sticker removed');
      } else {
        slashedStarsThisDrag = [];
      }

      if (!checkIsNativePdf()) {
        const layers = getActiveSvgLayers();
        layers.forEach(l => {
          l.classList.add('df-layer-passthrough');
          l.classList.remove('df-layer-active');
        });
      }
      updateLayerInteractivity(lastClientX, lastClientY, e.target);
      return;
    }

    if (state.tool === 'laser') {
      if (isDrawing && hasDraggedStroke) {
        lastSuppressedClickTime = Date.now();
      }
      isDrawing = false;
      hasDraggedStroke = false;
      maxDragDistance = 0;
      return;
    }

    if (!isDrawing) return;
    isDrawing = false;

    const endMoveDist = pointerDownClient ? Math.hypot(e.clientX - pointerDownClient.x, e.clientY - pointerDownClient.y) : 0;
    const totalMoveDist = Math.max(maxDragDistance, endMoveDist);
    const clickThreshold = startedOnClickableControl ? 12 : 6;
    const isClickOnly = !hasDraggedStroke && totalMoveDist < clickThreshold;

    // If this was a simple single-click with Pen, Highlighter, Vanishing Ink, Eraser, or Shapes:
    // Discard the tiny dot and let the native click pass through to the webpage chapter, accordion, option, button, radio, checkbox, or link!
    if (isClickOnly && state.tool !== 'star' && state.tool !== 'stamp') {
      activeProtectedRects = null;
      penWasLifted = false;
      if (currentElement) {
        currentElement.remove();
        currentElement = null;
      }
      if (existingShapeUnderDown && !startedOnClickableControl) {
        selectShape(existingShapeUnderDown);
        lastSuppressedClickTime = Date.now();
        existingShapeUnderDown = null;
      } else if (didEraseOnCurrentStroke) {
        lastSuppressedClickTime = Date.now();
      }
      existingShapeUnderDown = null;
      startedOnClickableControl = false;
      didEraseOnCurrentStroke = false;
      maxDragDistance = 0;
      if (!checkIsNativePdf()) {
        const layers = getActiveSvgLayers();
        layers.forEach(l => {
          l.classList.add('df-layer-passthrough');
          l.classList.remove('df-layer-active');
        });
      }
      updateLayerInteractivity(lastClientX, lastClientY, e.target);
      return;
    }

    // A genuine drag stroke or stamp occurred -> suppress any trailing synthetic click on the underlying page element!
    lastSuppressedClickTime = Date.now();
    existingShapeUnderDown = null;
    startedOnClickableControl = false;
    didEraseOnCurrentStroke = false;
    hasDraggedStroke = false;
    maxDragDistance = 0;

    if (currentElement) {
      // If path has no valid visual output (e.g. all points were inside protected zones), remove it cleanly!
      if (state.tool === 'pen' || state.tool === 'highlighter' || state.tool === 'vanishing') {
        const dAttr = currentElement.getAttribute('d');
        if (!dAttr || dAttr.trim() === '' || !currentPoints || currentPoints.length === 0) {
          currentElement.remove();
          currentElement = null;
          activeProtectedRects = null;
          penWasLifted = false;
          return;
        }
        currentElement._dfPoints = [...currentPoints];
      }
      currentElement._dfStart = currentStart;

      const justDrawn = currentElement;
      const justDrawnTool = state.tool;

      if (currentElement) {
        const pageInfo = detectBookPageAtPoint(lastClientX, lastClientY);
        if (pageInfo && pageInfo.pageNum) {
          currentElement.setAttribute('data-df-page', pageInfo.pageNum);
          currentElement._dfPageNum = pageInfo.pageNum;
        }
      }

      if (state.tool === 'vanishing') {
        const vanishingEl = currentElement;
        vanishingEl.classList.remove('df-vanishing-drawing');
        if (vanishingEl._glowFilter) {
          vanishingEl.style.filter = vanishingEl._glowFilter;
        }
        registerVanishingStroke(vanishingEl, 2800, 1400);
      } else {
        dfPushUndo({
          type: 'create',
          element: currentElement,
          parent: getDrawingTarget(currentSvgLayer)
        });
        state.redoStack = [];
      }
      currentElement = null;
      activeProtectedRects = null;
      penWasLifted = false;
      lastStarCoord = null;
      starCountInTrail = 0;

      // Auto-select newly created geometric shapes immediately on draw so resize handles appear right away!
      if (isShapeTool(justDrawnTool) && justDrawn && justDrawn.isConnected) {
        let bbox = { width: 20, height: 20 };
        try {
          if (typeof justDrawn.getBBox === 'function') {
            bbox = justDrawn.getBBox();
          }
        } catch (_) {}
        // Filter out accidental micro-clicks (< 14px): genuine shapes are at least 14px
        if (bbox.width >= 14 || bbox.height >= 14) {
          selectShape(justDrawn);
          requestAnimationFrame(() => {
            if (selectedShape === justDrawn) {
              updateSelectionBox();
            }
          });
          setTimeout(() => {
            if (selectedShape === justDrawn) {
              updateSelectionBox();
            }
          }, 45);
        } else {
          justDrawn.remove();
        }
      }
    }

    // Immediately restore drawing layers to passthrough (pointer-events: none)
    // so scrolling is 100% instant (0ms latency, zero delay)!
    if (!checkIsNativePdf()) {
      const layers = getActiveSvgLayers();
      layers.forEach(l => {
        l.classList.add('df-layer-passthrough');
        l.classList.remove('df-layer-active');
      });
    }

    updateLayerInteractivity(lastClientX, lastClientY, e.target);
  }

  // --- SMART TOUCH-TO-DELETE ERASER ---
  // Calculates coordinates for each layer independently to support multi-slide & container layouts
  function eraseAtPoint(e) {
    const layers = getActiveSvgLayers();
    const radius = state.eraserRadius;
    let didEraseAny = false;

    layers.forEach(layer => {
      const target = getDrawingTarget(layer);
      if (!target.firstChild) return;
      const container = (layer.id === 'drawflow-svg-layer') ? null : layer.parentElement;
      const localCoords = getTargetCoords(e, container);

      const children = Array.from(target.children);
      for (let i = children.length - 1; i >= 0; i--) {
        const el = children[i];
        let hit = false;

        // Smart Reaction Eraser: pop individual reactions on touch/sweep (or Shift+Erase to burst cluster)
        if (el.classList && el.classList.contains('df-star-trail-group')) {
          const markers = el.querySelectorAll('.df-star-marker');
          let erasedReaction = false;
          markers.forEach(marker => {
            if (marker.dataset.dfRemoving === '1') return;
            const scx = parseFloat(marker.getAttribute('data-star-cx'));
            const scy = parseFloat(marker.getAttribute('data-star-cy'));
            const sr = parseFloat(marker.getAttribute('data-star-r')) || 14;
            if (Math.hypot(scx - localCoords.x, scy - localCoords.y) <= radius + sr * 0.65) {
              if (e.shiftKey) {
                burstStarCluster({ star: marker, group: el, target, layer, cx: scx, cy: scy });
              } else {
                removeStarWithSparkle({ star: marker, group: el, target, layer, cx: scx, cy: scy });
              }
              erasedReaction = true;
              didEraseAny = true;
            }
          });
          if (erasedReaction) break;
          continue;
        }

        if (el.getAttribute && el.getAttribute('data-shape') === 'curve') {
          const x0 = parseFloat(el.getAttribute('data-x0')) || 0;
          const y0 = parseFloat(el.getAttribute('data-y0')) || 0;
          const cx = parseFloat(el.getAttribute('data-cx')) || 0;
          const cy = parseFloat(el.getAttribute('data-cy')) || 0;
          const x1 = parseFloat(el.getAttribute('data-x1')) || 0;
          const y1 = parseFloat(el.getAttribute('data-y1')) || 0;
          const strokeW = parseFloat(el.getAttribute('stroke-width')) || 4;
          if (distToQuadBezier(localCoords.x, localCoords.y, x0, y0, cx, cy, x1, y1) <= radius + strokeW / 2) {
            hit = true;
          }
        } else if (el._dfPoints && el._dfPoints.length > 0) {
          const strokeW = parseFloat(el.getAttribute('stroke-width')) || 8;
          const hitRadius = radius + strokeW / 2;
          if (el._dfPoints.length === 1) {
            const p0 = el._dfPoints[0];
            if (Math.hypot(p0.x - localCoords.x, p0.y - localCoords.y) <= hitRadius) {
              hit = true;
            }
          } else {
            for (let j = 0; j < el._dfPoints.length - 1; j++) {
              const p1 = el._dfPoints[j];
              const p2 = el._dfPoints[j + 1];
              if (!p1 || !p2 || p2.break) continue;
              if (distToSegment(localCoords.x, localCoords.y, p1.x, p1.y, p2.x, p2.y) <= hitRadius) {
                hit = true;
                break;
              }
            }
          }
        } else {
          // Bounding box check for shapes / lines / text
          try {
            const bbox = el.getBBox();
            if (localCoords.x >= bbox.x - radius && localCoords.x <= bbox.x + bbox.width + radius &&
                localCoords.y >= bbox.y - radius && localCoords.y <= bbox.y + bbox.height + radius) {
              hit = true;
            }
          } catch (_) {}
        }

        if (hit) {
          if (selectedShape === el) {
            deselectShape();
          }
          if (!el.classList || !el.classList.contains('df-vanishing-stroke')) {
            dfPushUndo({ type: 'delete', element: el, parent: target });
          }
          el.remove();
          didEraseAny = true;
          break;
        }
      }
    });

    return didEraseAny;
  }

  // --- ADVANCED TYPOGRAPHY & NOTE ENGINE ---
  function escapeXml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function findTextUnderClientPoint(clientX, clientY) {
    const layers = getActiveSvgLayers();
    for (let l = layers.length - 1; l >= 0; l--) {
      const layer = layers[l];
      const target = getDrawingTarget(layer);
      if (!target.firstChild) continue;
      const textGroups = target.querySelectorAll('.df-annotation-text');
      if (textGroups.length === 0) continue;
      const container = (layer.id === 'drawflow-svg-layer') ? null : layer.parentElement;
      const localCoords = getTargetCoords({ clientX, clientY }, container);

      // Check all text elements in this layer
      for (let i = textGroups.length - 1; i >= 0; i--) {
        const g = textGroups[i];
        let hit = false;
        const bx = parseFloat(g.getAttribute('data-box-x'));
        const by = parseFloat(g.getAttribute('data-box-y'));
        const bw = parseFloat(g.getAttribute('data-box-w'));
        const bh = parseFloat(g.getAttribute('data-box-h'));

        if (!isNaN(bx) && !isNaN(by) && !isNaN(bw) && !isNaN(bh)) {
          let px = localCoords.x;
          let py = localCoords.y;
          const rot = parseFloat(g.getAttribute('data-rotation')) || 0;
          if (rot) {
            const cx = bx + bw / 2;
            const cy = by + bh / 2;
            const rad = -rot * Math.PI / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            const dx = px - cx;
            const dy = py - cy;
            px = cx + dx * cos - dy * sin;
            py = cy + dx * sin + dy * cos;
          }
          if (px >= bx - 10 && px <= bx + bw + 10 &&
              py >= by - 10 && py <= by + bh + 10) {
            hit = true;
          }
        } else {
          try {
            const bbox = g.getBBox();
            if (localCoords.x >= bbox.x - 10 && localCoords.x <= bbox.x + bbox.width + 10 &&
                localCoords.y >= bbox.y - 10 && localCoords.y <= bbox.y + bbox.height + 10) {
              hit = true;
            }
          } catch (_) {}
        }

        if (!hit) {
          const rect = g.getBoundingClientRect();
          const pad = 12;
          if (rect && rect.width > 0 &&
              clientX >= rect.left - pad && clientX <= rect.right + pad &&
              clientY >= rect.top - pad && clientY <= rect.bottom + pad) {
            hit = true;
          }
        }

        if (hit) {
          const rawText = g.getAttribute('data-raw-text') || g.textContent || '';
          const fontSize = parseInt(g.getAttribute('data-font-size'), 10) || state.textFontSize || 18;
          const bgMode = g.getAttribute('data-bg-mode') || state.textBgMode || 'glass';
          const weight = g.getAttribute('data-weight') || state.textWeight || '600';
          const color = g.getAttribute('data-color') || state.color;
          const rotation = parseFloat(g.getAttribute('data-rotation')) || 0;
          const fontKey = g.getAttribute('data-font-key') || state.textFontKey || 'sans';
          const fontFamily = g.getAttribute('data-font-family') || getFontFamilyByKey(fontKey);
          const origX = parseFloat(g.getAttribute('data-orig-x')) || (bx + 12) || localCoords.x;
          const origY = parseFloat(g.getAttribute('data-orig-y')) || (by + 8) || localCoords.y;
          return {
            element: g,
            target,
            layer,
            container,
            rawText,
            fontSize,
            bgMode,
            weight,
            color,
            rotation,
            fontKey,
            fontFamily,
            coords: { x: origX, y: origY }
          };
        }
      }
    }
    return null;
  }

  function spawnTextInput(clientX, clientY, coords, container, existingNote = null, targetEl = null) {
    // If another note editor is already open in shadow, commit it first
    const prevEditor = shadow.querySelector('.df-text-editor-card');
    if (prevEditor && typeof prevEditor._dfCommit === 'function') {
      prevEditor._dfCommit(true);
    }

    const initialRouteKey = (typeof getPageRouteKey === 'function') ? getPageRouteKey() : location.href;
    const initialAnchorEl = (existingNote && existingNote.element && existingNote.element._dfAnchorEl)
      ? existingNote.element._dfAnchorEl
      : getAnchorElementForAnnotation(clientX, clientY, container, targetEl);

    const card = document.createElement('div');
    card.className = 'df-text-editor-card';
    card._dfAnchorEl = initialAnchorEl;

    // Clamp coordinates within viewport so it never spills offscreen
    const estW = 280;
    const estH = 80;
    const posX = Math.max(16, Math.min(clientX, window.innerWidth - estW - 20));
    const posY = Math.max(16, Math.min(clientY, window.innerHeight - estH - 20));
    card.style.left = `${posX}px`;
    card.style.top = `${posY}px`;

    const initialText = existingNote ? existingNote.rawText : '';
    const initialFontSize = existingNote ? existingNote.fontSize : (state.textFontSize || 18);
    const initialBgMode = existingNote ? existingNote.bgMode : (state.textBgMode || 'glass');
    const initialWeight = existingNote ? existingNote.weight : (state.textWeight || '600');
    const initialColor = existingNote ? existingNote.color : state.color;
    const initialFontKey = existingNote ? (existingNote.fontKey || 'sans') : (state.textFontKey || 'sans');
    let selectedFontKey = initialFontKey;
    let selectedFontFamily = existingNote ? (existingNote.fontFamily || getFontFamilyByKey(initialFontKey)) : (state.textFontFamily || getFontFamilyByKey(initialFontKey));
    const initialRotation = (existingNote && typeof existingNote.rotation !== 'undefined')
      ? existingNote.rotation
      : (existingNote && existingNote.element ? (parseFloat(existingNote.element.getAttribute('data-rotation')) || 0) : 0);

    // If existing note, dim it while editing
    if (existingNote && existingNote.element) {
      existingNote.element.style.opacity = '0.25';
    }

    card.innerHTML = `
      <textarea class="df-text-textarea" placeholder="Type note here..."></textarea>
      <div class="df-text-card-footer">
        <button class="df-text-font-pill-btn" id="df-text-font-pill-btn" type="button" title="Choose Font Style">
          <span class="df-text-font-pill-icon">Aa</span>
          <span class="df-text-font-pill-name" id="df-text-font-pill-name">${escapeXml(getFontObjByKey(selectedFontKey).name)}</span>
          <svg class="df-text-font-pill-chevron" width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </button>
        <div class="df-text-card-actions">
          <button class="df-text-action-btn" id="df-text-cancel-btn" title="Cancel (Esc)">${ICONS.close}</button>
          <button class="df-text-action-btn df-save-btn" id="df-text-save-btn" title="Save Note (Enter)">${ICONS.check || ICONS.camera}</button>
        </div>
      </div>
      <div class="df-text-card-font-popover" id="df-text-card-font-popover" style="display: none;"></div>
    `;

    const textarea = card.querySelector('.df-text-textarea');
    textarea.value = initialText;
    textarea.style.color = initialColor;
    textarea.style.fontFamily = selectedFontFamily;
    const isLightTheme = state.theme === 'light';
    const textLum = getHexLuminance(initialColor);
    if (!isLightTheme && textLum < 0.20) {
      textarea.style.textShadow = '0 0 2px rgba(255, 255, 255, 0.78)';
    } else if (isLightTheme && textLum > 0.84) {
      textarea.style.textShadow = '0 0 2px rgba(15, 23, 42, 0.68)';
    }
    textarea.style.fontSize = '14px';
    textarea.style.fontWeight = '500';

    const pillBtn = card.querySelector('#df-text-font-pill-btn');
    const pillName = card.querySelector('#df-text-font-pill-name');
    const cardFontPopover = card.querySelector('#df-text-card-font-popover');

    const renderCardFontList = () => {
      if (!cardFontPopover) return;
      cardFontPopover.innerHTML = '';
      FONT_FAMILIES.forEach(f => {
        const item = document.createElement('div');
        const isActive = f.key === selectedFontKey;
        item.className = `df-font-item${isActive ? ' active' : ''}`;
        item.setAttribute('data-font-key', f.key);
        item.title = `${f.name} (${f.desc})`;

        item.innerHTML = `
          <div class="df-font-item-left">
            <span class="df-font-item-name" style="font-family: ${escapeXml(f.family)};">${escapeXml(f.name)}</span>
            <span class="df-font-item-desc">${escapeXml(f.desc)}</span>
          </div>
          <span class="df-font-item-badge">${escapeXml(f.badge || f.category)}</span>
          <span class="df-font-item-check" style="${isActive ? '' : 'visibility: hidden;'}">
            ${ICONS.check || '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'}
          </span>
        `;

        item.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedFontKey = f.key;
          selectedFontFamily = f.family;
          if (pillName) {
            pillName.textContent = f.name;
            pillName.style.fontFamily = f.family;
          }
          textarea.style.fontFamily = f.family;
          state.textFontKey = f.key;
          state.textFontFamily = f.family;
          cardFontPopover.style.display = 'none';
          pillBtn?.classList.remove('active');
          adjustHeight();
        });

        cardFontPopover.appendChild(item);
      });
    };

    if (pillBtn && cardFontPopover) {
      pillBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isShowing = cardFontPopover.style.display !== 'none';
        if (isShowing) {
          cardFontPopover.style.display = 'none';
          pillBtn.classList.remove('active');
        } else {
          const cardRect = card.getBoundingClientRect();
          const spaceBelow = window.innerHeight - cardRect.bottom;
          if (spaceBelow < 250 && cardRect.top > 250) {
            cardFontPopover.classList.add('flipped-top');
          } else {
            cardFontPopover.classList.remove('flipped-top');
          }
          renderCardFontList();
          cardFontPopover.style.display = 'flex';
          pillBtn.classList.add('active');
          requestAnimationFrame(() => {
            const activeItem = cardFontPopover.querySelector('.df-font-item.active');
            if (activeItem) {
              activeItem.scrollIntoView({ block: 'nearest', behavior: 'instant' });
            }
          });
        }
      });

      cardFontPopover.addEventListener('wheel', (e) => {
        e.stopPropagation();
        cardFontPopover.scrollTop += e.deltaY;
        e.preventDefault();
      }, { passive: false });
    }

    card.addEventListener('pointerdown', (e) => {
      if (cardFontPopover && cardFontPopover.style.display !== 'none') {
        const path = (typeof e.composedPath === 'function') ? e.composedPath() : [];
        if (!cardFontPopover.contains(e.target) && !path.includes(cardFontPopover) &&
            !pillBtn.contains(e.target) && !path.includes(pillBtn)) {
          cardFontPopover.style.display = 'none';
          pillBtn?.classList.remove('active');
        }
      }
    });

    // Auto grow textarea as user types, with a compact ceiling
    const adjustHeight = () => {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.min(160, Math.max(34, textarea.scrollHeight))}px`;
    };

    textarea.addEventListener('input', adjustHeight);

    shadow.appendChild(card);
    adjustHeight();

    setTimeout(() => {
      textarea.focus();
      if (initialText) {
        textarea.setSelectionRange(initialText.length, initialText.length);
      }
    }, 40);

    let committed = false;

    const commit = (shouldSave = true) => {
      if (committed) return;
      committed = true;

      try {
        document.removeEventListener('pointerdown', handleOutsideClick, true);
        window.removeEventListener('scroll', handleEditorPageScroll, true);
      } catch (_) {}

      const newText = textarea.value.trim();
      const routeChanged = (typeof getPageRouteKey === 'function') && (getPageRouteKey() !== initialRouteKey);
      const anchorDisconnected = (initialAnchorEl && !initialAnchorEl.isConnected) || (container && !container.isConnected);

      if (shouldSave && newText && !routeChanged && !anchorDisconnected) {
        const activeContainer = (container && container.isConnected)
          ? container
          : findPageOrScrollContainer(clientX, clientY);
        const activeCoords = (!existingNote && activeContainer && activeContainer !== container)
          ? getTargetCoords({ clientX, clientY }, activeContainer)
          : coords;

        const layer = getOrCreateSvgLayer(activeContainer);
        const target = getDrawingTarget(layer);

        // Remove old note element if updating
        if (existingNote && existingNote.element) {
          existingNote.element.remove();
        }

        const geom = calculateTextAnnotationGeometry({
          rawText: newText,
          fontSize: initialFontSize,
          bgMode: initialBgMode,
          weight: initialWeight,
          color: initialColor,
          fontKey: selectedFontKey,
          fontFamily: selectedFontFamily,
          rotation: initialRotation,
          origX: activeCoords.x,
          origY: activeCoords.y
        });

        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', 'df-annotation-text');
        const pageInfo = detectBookPageAtPoint(clientX, clientY);
        if (pageInfo && pageInfo.pageNum) {
          g.setAttribute('data-df-page', pageInfo.pageNum);
          g._dfPageNum = pageInfo.pageNum;
        }
        g._dfAnchorEl = (initialAnchorEl && initialAnchorEl.isConnected)
          ? initialAnchorEl
          : getAnchorElementForAnnotation(clientX, clientY, activeContainer);
        setShapeGeometry(g, geom);
        target.appendChild(g);

        if (existingNote && existingNote.element) {
          dfPushUndo({ type: 'replace', oldElement: existingNote.element, newElement: g, parent: target });
        } else {
          dfPushUndo({ type: 'create', element: g, parent: target });
        }
        state.redoStack = [];

        // Automatic smart tool switch: revert to cursor mode so clicking doesn't spawn more text
        if (state.tool === 'text') {
          setTool('cursor');
        }

        // Auto-select the newly committed text annotation with full transform & action bar!
        try {
          selectShape(g);
        } catch (_) {}
      } else if (existingNote && existingNote.element) {
        if (!shouldSave) {
          // Cancelled: restore original note opacity
          existingNote.element.style.opacity = '1';
        } else {
          // Saved as empty: delete the note
          existingNote.element.remove();
          dfPushUndo({ type: 'delete', element: existingNote.element, parent: existingNote.target });
          state.redoStack = [];
          deselectShape();
        }
      }

      // Revert to cursor tool even if note was empty or cancelled
      if (state.tool === 'text') {
        setTool('cursor');
      }

      card.remove();
    };

    card._dfCommit = (shouldSave = true) => commit(shouldSave);

    card.querySelector('#df-text-save-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      commit(true);
    });

    card.querySelector('#df-text-cancel-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      commit(false);
    });

    textarea.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        commit(false);
      } else if (e.key === 'Enter') {
        if (!e.shiftKey) {
          // Plain Enter saves immediately!
          e.preventDefault();
          commit(true);
        } else {
          // Shift + Enter creates a newline in textarea
          setTimeout(adjustHeight, 0);
        }
      }
    });
    textarea.addEventListener('keyup', (e) => e.stopPropagation());
    textarea.addEventListener('keypress', (e) => e.stopPropagation());

    // Guard clicks inside card from bubbling to drawing layer
    ['pointerdown', 'mousedown', 'mouseup', 'click', 'dblclick'].forEach(evtName => {
      card.addEventListener(evtName, (e) => e.stopPropagation());
    });

    // Commit when clicking outside (Shadow DOM safe via composedPath)
    function handleOutsideClick(e) {
      const path = e.composedPath ? e.composedPath() : [];
      if (card.contains(e.target) || path.includes(card)) {
        return;
      }
      const isToolbarClick = (e.target && (shadow.querySelector('.df-toolbar-container')?.contains(e.target) || e.target.closest?.('#drawflow-host')));
      commit(true);
      if (isToolbarClick || (e.target && (host.contains(e.target) || shadow.contains(e.target)))) {
        return;
      }
      const clickedShape = findDrawnElementAtClientPoint(e.clientX, e.clientY);
      if (clickedShape) {
        selectShape(clickedShape);
      }
      lastSuppressedClickTime = Date.now();
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    // Auto-commit onto the page if user scrolls the page while editor is open so text never stays static
    function handleEditorPageScroll(e) {
      const path = e && e.composedPath ? e.composedPath() : [];
      if (e && (e.target === textarea || card.contains(e.target) || path.includes(card))) return;
      if (textarea.value.trim().length > 0) {
        commit(true);
      }
    }

    setTimeout(() => {
      if (!committed && card.isConnected) {
        document.addEventListener('pointerdown', handleOutsideClick, true);
        window.addEventListener('scroll', handleEditorPageScroll, true);
      }
    }, 80);
  }

  // --- ADVANCED PRESENTER LASER STUDIO CANVAS ENGINE ---
  function ensureLaserCanvas() {
    if (!laserCanvas || !laserCanvas.isConnected) {
      let existing = document.getElementById('df-laser-canvas');
      if (existing) {
        laserCanvas = existing;
      } else {
        laserCanvas = document.createElement('canvas');
        laserCanvas.id = 'df-laser-canvas';
        laserCanvas.style.cssText = 'position:fixed !important;top:0 !important;left:0 !important;width:100vw !important;height:100vh !important;pointer-events:none !important;z-index:2147483646;';
        document.body.appendChild(laserCanvas);
      }
      laserCtx = laserCanvas.getContext('2d');
      resizeLaserCanvas();
    }
  }

  function resizeLaserCanvas() {
    if (!laserCanvas) return;
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (laserCanvas.width !== w * dpr || laserCanvas.height !== h * dpr) {
      laserCanvas.width = w * dpr;
      laserCanvas.height = h * dpr;
      laserCanvas.style.width = w + 'px';
      laserCanvas.style.height = h + 'px';
      if (laserCtx) {
        laserCtx.scale(dpr, dpr);
      }
    }
  }
  window.addEventListener('resize', resizeLaserCanvas, { signal: instanceSignal });
  window.addEventListener('pointerleave', () => {
    laserHoverPos = null;
  }, { signal: instanceSignal });

  function createLaserShockwave(x, y) {
    const th = getActiveLaserTheme();
    laserShockwaves.push({
      x,
      y,
      startTime: Date.now(),
      duration: 520,
      maxRadius: Math.max(46, (state.laserDotSize || 14) * 3.5),
      color: th.color,
      glow: th.glow
    });
  }

  function drawCanvasSparkle(ctx, cx, cy, size, angle, alpha, glowCol) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha * 0.95})`;
    ctx.shadowColor = glowCol;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    const inner = size * 0.22;
    for (let i = 0; i < 4; i++) {
      const a1 = (i * Math.PI / 2);
      const a2 = a1 + Math.PI / 4;
      if (i === 0) ctx.moveTo(Math.cos(a1) * size, Math.sin(a1) * size);
      else ctx.lineTo(Math.cos(a1) * size, Math.sin(a1) * size);
      ctx.lineTo(Math.cos(a2) * inner, Math.sin(a2) * inner);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function createLaserStardustBurst(x, y, count = 12) {
    const th = getActiveLaserTheme();
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.8 + Math.random() * 3.2;
      laserSparks.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.6 + Math.random() * 3.4,
        isStar: Math.random() < 0.65,
        angle: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.12,
        life: 1.0,
        decay: 0.02 + Math.random() * 0.02,
        phase: Math.random() * 10,
        color: th.glow
      });
    }
  }

  function createLaserStardustEmission(x, y, lastPt, dist) {
    const th = getActiveLaserTheme();
    const vx = lastPt ? x - lastPt.x : 0;
    const vy = lastPt ? y - lastPt.y : 0;
    const count = Math.min(5, Math.max(1, Math.floor(dist / 5)));
    for (let i = 0; i < count; i++) {
      const spreadAngle = Math.atan2(vy, vx) + Math.PI + (Math.random() - 0.5) * 1.5;
      const spd = 0.4 + Math.random() * 2.2;
      laserSparks.push({
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 6,
        vx: Math.cos(spreadAngle) * spd,
        vy: Math.sin(spreadAngle) * spd,
        size: 1.4 + Math.random() * 3.0,
        isStar: Math.random() < 0.45,
        angle: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.1,
        life: 1.0,
        decay: 0.02 + Math.random() * 0.025,
        phase: Math.random() * 10,
        color: th.glow
      });
    }
  }

  function createLaserPlasmaEmission(x, y, lastPt) {
    const th = getActiveLaserTheme();
    const vx = lastPt ? x - lastPt.x : (Math.random() - 0.5);
    const vy = lastPt ? y - lastPt.y : (Math.random() - 0.5);
    const norm = Math.atan2(vy, vx) + (Math.PI / 2) * (Math.random() < 0.5 ? 1 : -1);
    const len = 7 + Math.random() * 16;
    laserSparks.push({
      x,
      y,
      vx: Math.cos(norm) * (len / 4),
      vy: Math.sin(norm) * (len / 4),
      size: 1.2,
      isElectric: true,
      life: 1.0,
      decay: 0.12 + Math.random() * 0.08,
      color: th.glow
    });
  }

  function createLaserSparks(x, y, count = 5) {
    const th = getActiveLaserTheme();
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.0 + Math.random() * 2.8;
      laserSparks.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.4 + Math.random() * 1.8,
        life: 1.0,
        decay: 0.03 + Math.random() * 0.03,
        color: th.glow
      });
    }
  }

  function startLaserLoop() {
    if (laserAnimId) return;

    ensureLaserCanvas();

    function renderLaserFrame() {
      if (!laserCtx || !laserCanvas) {
        laserAnimId = null;
        return;
      }

      const now = Date.now();
      const rawStyle = state.laserStyle || 'stream';
      const isStardust = (rawStyle === 'stardust' || rawStyle === 'comet' || rawStyle === 'sparkle');
      const isPlasma = (rawStyle === 'plasma' || rawStyle === 'electric' || rawStyle === 'glow');
      const style = isStardust ? 'stardust' : (isPlasma ? 'plasma' : 'stream');
      const trailDur = isStardust ? 1000 : (isPlasma ? 500 : 800);

      // Filter expired points & particles
      laserRibbonPoints = laserRibbonPoints.filter(p => now - p.time < trailDur);
      laserShockwaves = laserShockwaves.filter(sw => now - sw.startTime < sw.duration);
      laserSparks = laserSparks.filter(sp => sp.life > 0.02);

      // Idle sleeping: zero CPU usage when nothing is happening and pointer is offscreen or inactive
      if (state.tool !== 'laser' && laserRibbonPoints.length === 0 && laserShockwaves.length === 0 && laserSparks.length === 0) {
        laserCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        laserAnimId = null;
        return;
      }

      // Clear viewport
      laserCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      const th = getActiveLaserTheme();
      const beamW = state.laserDotSize || 4;

      // 1. DRAW EXPANDING FOCUS SHOCKWAVES
      laserShockwaves.forEach(sw => {
        const elapsed = now - sw.startTime;
        const progress = Math.min(1, elapsed / sw.duration);
        const ease = 1 - Math.pow(1 - progress, 3);
        const curRadius = sw.maxRadius * (0.15 + 0.85 * ease);
        const alpha = Math.max(0, 1 - ease);

        laserCtx.save();
        laserCtx.shadowBlur = 14;
        laserCtx.shadowColor = sw.glow;

        // Primary expanding acoustic wavefront
        laserCtx.strokeStyle = hexToRgba(sw.color, alpha * 0.9);
        laserCtx.lineWidth = Math.max(1, 2.8 * (1 - ease));
        laserCtx.beginPath();
        laserCtx.arc(sw.x, sw.y, curRadius, 0, Math.PI * 2);
        laserCtx.stroke();

        // Secondary harmonic inner ripple
        if (progress > 0.2) {
          const innerProg = (progress - 0.2) / 0.8;
          const innerEase = 1 - Math.pow(1 - innerProg, 3);
          const innerRadius = (sw.maxRadius * 0.55) * innerEase;
          laserCtx.strokeStyle = hexToRgba(sw.glow, (1 - innerEase) * 0.6);
          laserCtx.lineWidth = 1.4;
          laserCtx.beginPath();
          laserCtx.arc(sw.x, sw.y, innerRadius, 0, Math.PI * 2);
          laserCtx.stroke();
        }
        laserCtx.restore();
      });

      // 2. DRAW PARTICLES (Stardust stars, Electric plasma arcs, or Optical sparks)
      laserSparks.forEach(sp => {
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vx *= 0.93;
        sp.vy *= 0.93;
        sp.life -= sp.decay;
        sp.angle = (sp.angle || 0) + (sp.rotSpeed || 0);

        const twinkle = (sp.phase !== undefined) ? (0.7 + 0.3 * Math.sin(now * 0.01 + sp.phase)) : 1.0;
        const alpha = Math.max(0, sp.life) * twinkle;

        if (sp.isStar) {
          drawCanvasSparkle(laserCtx, sp.x, sp.y, sp.size * 2.2, sp.angle, alpha, sp.color);
        } else if (sp.isElectric) {
          laserCtx.save();
          laserCtx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
          laserCtx.shadowColor = sp.color;
          laserCtx.shadowBlur = 6;
          laserCtx.lineWidth = 1.2;
          laserCtx.beginPath();
          laserCtx.moveTo(sp.x, sp.y);
          const jx = sp.x + (Math.random() - 0.5) * 8;
          const jy = sp.y + (Math.random() - 0.5) * 8;
          laserCtx.lineTo(jx, jy);
          laserCtx.stroke();
          laserCtx.restore();
        } else {
          laserCtx.save();
          laserCtx.shadowBlur = 8;
          laserCtx.shadowColor = sp.color;
          laserCtx.fillStyle = hexToRgba(sp.color, alpha * 0.85);
          laserCtx.beginPath();
          laserCtx.arc(sp.x, sp.y, Math.max(0.5, sp.size * sp.life), 0, Math.PI * 2);
          laserCtx.fill();
          // Bright center
          laserCtx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
          laserCtx.beginPath();
          laserCtx.arc(sp.x, sp.y, Math.max(0.3, sp.size * 0.38 * sp.life), 0, Math.PI * 2);
          laserCtx.fill();
          laserCtx.restore();
        }
      });

      // 3. DRAW TRAIL PATH ACCORDING TO SELECTED STYLE (STREAM, STARDUST, PLASMA)
      const pts = [...laserRibbonPoints];
      if (laserHoverPos && state.tool === 'laser') {
        const lastPt = pts[pts.length - 1];
        if (!lastPt || Math.hypot(laserHoverPos.x - lastPt.x, laserHoverPos.y - lastPt.y) > 2) {
          pts.push({
            x: laserHoverPos.x,
            y: laserHoverPos.y,
            time: now,
            width: beamW
          });
        }
      }

      if (pts.length >= 2) {
        if (style === 'stream') {
          // Stream: Silky smooth 3-pass continuous photon ribbon
          for (let i = 0; i < pts.length - 1; i++) {
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const t = (i + 1) / pts.length;
            const age = now - p1.time;
            const alpha = Math.max(0, 1 - age / trailDur) * (0.18 + 0.82 * Math.pow(t, 1.2));
            if (alpha <= 0.02) continue;
            const baseW = (p2.width || beamW);
            const w = Math.max(1.4, baseW * (0.18 + 0.82 * Math.pow(t, 1.25)));

            // Pass 1: Outer Diffuse Luminous Glow
            laserCtx.save();
            laserCtx.lineCap = 'round';
            laserCtx.lineJoin = 'round';
            laserCtx.shadowBlur = 14;
            laserCtx.shadowColor = th.glow;
            laserCtx.strokeStyle = hexToRgba(th.glow, alpha * 0.38);
            laserCtx.lineWidth = w * 1.85;
            laserCtx.beginPath();
            laserCtx.moveTo(p1.x, p1.y);
            laserCtx.lineTo(p2.x, p2.y);
            laserCtx.stroke();
            laserCtx.restore();

            // Pass 2: Saturated Photon Core Beam
            laserCtx.save();
            laserCtx.lineCap = 'round';
            laserCtx.lineJoin = 'round';
            laserCtx.shadowBlur = 6;
            laserCtx.shadowColor = th.color;
            laserCtx.strokeStyle = hexToRgba(th.color, alpha * 0.95);
            laserCtx.lineWidth = w * 0.85;
            laserCtx.beginPath();
            laserCtx.moveTo(p1.x, p1.y);
            laserCtx.lineTo(p2.x, p2.y);
            laserCtx.stroke();
            laserCtx.restore();

            // Pass 3: Ultra-Bright White Center Filament
            laserCtx.save();
            laserCtx.lineCap = 'round';
            laserCtx.lineJoin = 'round';
            laserCtx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.95})`;
            laserCtx.lineWidth = Math.max(0.7, w * 0.25);
            laserCtx.beginPath();
            laserCtx.moveTo(p1.x, p1.y);
            laserCtx.lineTo(p2.x, p2.y);
            laserCtx.stroke();
            laserCtx.restore();
          }
        } else if (style === 'stardust') {
          // Stardust: Delicate luminous trajectory connecting the constellation of stars
          for (let i = 0; i < pts.length - 1; i++) {
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const t = (i + 1) / pts.length;
            const age = now - p1.time;
            const alpha = Math.max(0, 1 - age / trailDur) * (0.05 + 0.55 * Math.pow(t, 1.5));
            if (alpha <= 0.02) continue;

            laserCtx.save();
            laserCtx.lineCap = 'round';
            laserCtx.lineJoin = 'round';
            laserCtx.shadowBlur = 8;
            laserCtx.shadowColor = th.glow;
            laserCtx.strokeStyle = hexToRgba(th.glow, alpha * 0.55);
            laserCtx.lineWidth = Math.max(1.2, (beamW * 0.35) * Math.pow(t, 1.2));
            laserCtx.beginPath();
            laserCtx.moveTo(p1.x, p1.y);
            laserCtx.lineTo(p2.x, p2.y);
            laserCtx.stroke();
            laserCtx.restore();
          }
        } else if (style === 'plasma') {
          // Plasma: Crackling fractal electric lightning current with dynamic jitter
          for (let i = 0; i < pts.length - 1; i++) {
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const t = (i + 1) / pts.length;
            const age = now - p1.time;
            const alpha = Math.max(0, 1 - age / trailDur) * (0.2 + 0.8 * Math.pow(t, 1.1));
            if (alpha <= 0.04) continue;

            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy);

            // Perpendicular unit vector
            const px = -dy / (dist || 1);
            const py = dx / (dist || 1);

            // Subdivide segment with perpendicular high-frequency jitter
            const jitterScale = Math.min(10, Math.max(3.5, dist * 0.35));
            const midX = (p1.x + p2.x) / 2 + px * ((Math.random() - 0.5) * jitterScale);
            const midY = (p1.y + p2.y) / 2 + py * ((Math.random() - 0.5) * jitterScale);

            // Layer 1: High-Voltage Luminous Arc Glow
            laserCtx.save();
            laserCtx.lineCap = 'round';
            laserCtx.lineJoin = 'round';
            laserCtx.shadowBlur = 18;
            laserCtx.shadowColor = th.glow;
            laserCtx.strokeStyle = hexToRgba(th.glow, alpha * 0.6);
            laserCtx.lineWidth = Math.max(2.5, beamW * 0.85);
            laserCtx.beginPath();
            laserCtx.moveTo(p1.x, p1.y);
            laserCtx.lineTo(midX, midY);
            laserCtx.lineTo(p2.x, p2.y);
            laserCtx.stroke();
            laserCtx.restore();

            // Layer 2: Pure White Electric Core Bolt
            laserCtx.save();
            laserCtx.lineCap = 'round';
            laserCtx.lineJoin = 'round';
            laserCtx.shadowBlur = 8;
            laserCtx.shadowColor = th.color;
            laserCtx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.95})`;
            laserCtx.lineWidth = Math.max(1.1, beamW * 0.28);
            laserCtx.beginPath();
            laserCtx.moveTo(p1.x, p1.y);
            laserCtx.lineTo(midX, midY);
            laserCtx.lineTo(p2.x, p2.y);
            laserCtx.stroke();
            laserCtx.restore();

            // Layer 3: High-Voltage Electrical Arc Nodes
            if (i % 3 === 0 && Math.random() < 0.6) {
              laserCtx.save();
              laserCtx.shadowBlur = 10;
              laserCtx.shadowColor = th.glow;
              laserCtx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
              laserCtx.beginPath();
              laserCtx.arc(p2.x, p2.y, Math.max(1.2, beamW * 0.22), 0, Math.PI * 2);
              laserCtx.fill();
              laserCtx.restore();
            }
          }
        }
      }

      // 4. DRAW TIP / HEAD AT CURSOR POSITION (SMARTLY DAMPED OPTICAL FOCAL POINT)
      if (laserHoverPos && state.tool === 'laser') {
        const baseR = state.laserDotSize || 4;
        if (style === 'stardust') {
          // Celestial shimmering 4-point star at tip - elegantly proportioned to never bloat or cover rocket cursor
          const starSize = Math.min(6.5, 3.4 + Math.sqrt(baseR) * 0.55);
          drawCanvasSparkle(laserCtx, laserHoverPos.x, laserHoverPos.y, starSize, now * 0.005, 1.0, th.glow);
        } else if (style === 'plasma') {
          // Electric node with high-voltage core - smart compact node with subtle micro-crackles
          const nodeR = Math.min(3.4, 1.6 + Math.sqrt(baseR) * 0.35);
          laserCtx.save();
          laserCtx.shadowBlur = Math.min(10, 4 + Math.sqrt(baseR) * 1.2);
          laserCtx.shadowColor = th.glow;
          laserCtx.fillStyle = th.color;
          laserCtx.beginPath();
          laserCtx.arc(laserHoverPos.x, laserHoverPos.y, nodeR, 0, Math.PI * 2);
          laserCtx.fill();
          laserCtx.fillStyle = '#ffffff';
          laserCtx.beginPath();
          laserCtx.arc(laserHoverPos.x, laserHoverPos.y, Math.max(0.8, nodeR * 0.42), 0, Math.PI * 2);
          laserCtx.fill();

          // Micro electric crackle spark at tip
          if (Math.random() < 0.35) {
            const jAngle = Math.random() * Math.PI * 2;
            const jDist = nodeR * (1.2 + Math.random() * 1.4);
            laserCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
            laserCtx.lineWidth = 1.0;
            laserCtx.beginPath();
            laserCtx.moveTo(laserHoverPos.x, laserHoverPos.y);
            laserCtx.lineTo(laserHoverPos.x + Math.cos(jAngle) * jDist, laserHoverPos.y + Math.sin(jAngle) * jDist);
            laserCtx.stroke();
          }
          laserCtx.restore();
        } else {
          // Stream: Optical photon core - smart damped aura that accents cursor tip without giant bloom
          const coreR = Math.min(3.4, 1.6 + Math.sqrt(baseR) * 0.35);
          const pulse = 1 + 0.06 * Math.sin(now / 180);
          const rad = coreR * pulse;

          // Layer 1: Ambient Gaussian Diffuse Aura
          const diffuseGrad = laserCtx.createRadialGradient(
            laserHoverPos.x, laserHoverPos.y, 0,
            laserHoverPos.x, laserHoverPos.y, rad * 2.2
          );
          diffuseGrad.addColorStop(0, hexToRgba(th.glow, 0.65));
          diffuseGrad.addColorStop(0.45, hexToRgba(th.color, 0.32));
          diffuseGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

          laserCtx.save();
          laserCtx.fillStyle = diffuseGrad;
          laserCtx.beginPath();
          laserCtx.arc(laserHoverPos.x, laserHoverPos.y, rad * 2.2, 0, Math.PI * 2);
          laserCtx.fill();
          laserCtx.restore();

          // Layer 2: Saturated Photon Halo
          laserCtx.save();
          laserCtx.shadowBlur = Math.min(8, 4 + rad * 1.2);
          laserCtx.shadowColor = th.glow;
          laserCtx.fillStyle = th.color;
          laserCtx.beginPath();
          laserCtx.arc(laserHoverPos.x, laserHoverPos.y, rad, 0, Math.PI * 2);
          laserCtx.fill();
          laserCtx.restore();

          // Layer 3: Pure White Optical Nucleus
          laserCtx.save();
          laserCtx.fillStyle = '#ffffff';
          laserCtx.beginPath();
          laserCtx.arc(laserHoverPos.x, laserHoverPos.y, Math.max(0.8, rad * 0.45), 0, Math.PI * 2);
          laserCtx.fill();
          laserCtx.restore();
        }
      }

      laserAnimId = requestAnimationFrame(renderLaserFrame);
    }

    laserAnimId = requestAnimationFrame(renderLaserFrame);
  }

  // --- DYNAMIC PAGE & BROWSER THEME AUTO-DETECTION ---
  function getSystemTheme() {
    try {
      return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
    } catch (_) {
      return 'dark';
    }
  }

  function detectPageOrSystemTheme() {
    try {
      // 1. Explicit HTML / Body theme data attributes or classes
      const rootEl = document.documentElement;
      const bodyEl = document.body;
      for (const el of [rootEl, bodyEl]) {
        if (!el) continue;
        const themeAttr = (el.getAttribute('data-theme') || el.getAttribute('data-mode') || el.getAttribute('data-color-mode') || el.getAttribute('theme') || '').toLowerCase();
        if (themeAttr === 'dark' || themeAttr.includes('dark')) return 'dark';
        if (themeAttr === 'light' || themeAttr.includes('light')) return 'light';

        const cls = el.className || '';
        if (typeof cls === 'string') {
          if (/\b(dark|theme-dark|dark-theme|dark-mode)\b/i.test(cls)) return 'dark';
          if (/\b(light|theme-light|light-theme|light-mode)\b/i.test(cls)) return 'light';
        }
      }

      // 2. Meta color-scheme tag
      const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
      if (colorSchemeMeta) {
        const content = (colorSchemeMeta.getAttribute('content') || '').toLowerCase();
        if (content.includes('dark') && !content.includes('light')) return 'dark';
        if (content.includes('light') && !content.includes('dark')) return 'light';
      }

      // 3. Inspect computed background colors in DOM
      function parseRgbColor(str) {
        if (!str || str === 'transparent' || str === 'inherit') return null;
        const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
        if (!m) return null;
        const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
        if (a < 0.15) return null; // Ignore mostly transparent overlays
        return { r: parseInt(m[1], 10), g: parseInt(m[2], 10), b: parseInt(m[3], 10), a };
      }

      function calcLuminance(rgb) {
        return 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
      }

      const elementsToCheck = [
        rootEl,
        bodyEl,
        document.querySelector('#root, #__next, #app, main, .main, [role="main"], #content, .content, .container, article')
      ];

      try {
        const ptEl = document.elementFromPoint(Math.min(window.innerWidth / 2, 200), Math.min(window.innerHeight / 2, 150));
        if (ptEl && !elementsToCheck.includes(ptEl)) elementsToCheck.push(ptEl);
      } catch (_) {}

      for (const el of elementsToCheck) {
        let cur = el;
        let depth = 0;
        while (cur && cur !== document && depth < 6) {
          try {
            const style = window.getComputedStyle(cur);
            const bg = parseRgbColor(style.backgroundColor);
            if (bg && bg.a >= 0.5) {
              const lum = calcLuminance(bg);
              return lum >= 135 ? 'light' : 'dark';
            }
          } catch (_) {}
          cur = cur.parentElement;
          depth++;
        }
      }

      // 4. Text color inversion heuristic
      for (const el of [bodyEl, rootEl]) {
        if (!el) continue;
        try {
          const textCol = parseRgbColor(window.getComputedStyle(el).color);
          if (textCol && textCol.a >= 0.5) {
            const textLum = calcLuminance(textCol);
            if (textLum > 170) return 'dark';  // Bright text = dark page
            if (textLum < 85) return 'light';  // Dark text = light page
          }
        } catch (_) {}
      }

      // 5. System/Browser preference fallback
      return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
    } catch (_) {
      return (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
    }
  }

  function setDrawFlowTheme(themeName, showToastMsg = false) {
    const isLight = (themeName === 'light');
    state.theme = isLight ? 'light' : 'dark';
    host.classList.toggle('df-theme-light', isLight);
    if (typeof updateColorSwatch === 'function') updateColorSwatch();
    if (typeof updateDrawPreview === 'function') updateDrawPreview();
    if (typeof updateHighlighterPreview === 'function') updateHighlighterPreview();
    if (typeof updateLaserPreview === 'function') updateLaserPreview();
    document.querySelectorAll('.df-annotation-text').forEach(el => {
      const geom = getShapeGeometry(el);
      if (geom) setShapeGeometry(el, geom);
    });
    if (showToastMsg && state.active) {
      showToast(isLight ? 'Light Mode' : 'Dark Mode');
    }
    if (chrome?.runtime?.id) {
      try {
        chrome.runtime.sendMessage({
          type: 'DRAWLY_TAB_THEME_UPDATE',
          theme: state.theme
        }).catch(() => {});
      } catch (_) {}
    }
  }

  try {
    // Default theme is white / light ('df-theme-light')
    setDrawFlowTheme('light', false);
  } catch (_) {}

  // --- LIGHT PERSISTENCE PER URL (Session-safe notes: refresh par wapas) ---
  // UX-safe rules: async + debounced (drawing kabhi block nahi), cap 200/page,
  // size cap ~400KB/page, max 20 pages LRU, empty hone par key delete,
  // native PDF par skip (viewport-locked coords), restore sirf toolbar ON par ek baar.

  function getPageRouteKey() {
    try {
      const u = new URL(location.href);
      let p = u.pathname;
      // 1. Archive.org book & document reader canonicalization:
      // Any /details/{item}/..., /stream/{item}/..., /embed/{item}/... maps to origin + /details/{item}
      if (u.hostname.includes('archive.org')) {
        const archiveMatch = p.match(/^\/(?:details|stream|embed)\/([^/?#]+)/i);
        if (archiveMatch && archiveMatch[1]) {
          return u.origin + `/details/${archiveMatch[1]}`;
        }
      }
      // 2. Strip reader sub-paths (/page/..., /mode/..., /chapter/..., /p/...) so in-book scrolling stays on same route
      p = p.replace(/\/(?:page|p)\/[^/]+/gi, '')
           .replace(/\/mode\/[^/]+/gi, '')
           .replace(/\/chapter\/[^/]+/gi, '')
           .replace(/\/(?:page|p)\/\d+/gi, '');
      // 3. Strip reader hash parameters like #page=1, #p=1, #p1
      let hash = '';
      if (u.hash && !/#(?:page|p)=?\d+/i.test(u.hash)) {
        if (u.hash.startsWith('#/') || u.hash.startsWith('#!')) {
          hash = u.hash;
        }
      }
      return u.origin + p + hash;
    } catch (_) {
      return String(location.href || '').split('#')[0];
    }
  }

  function dfPersistNormalizeUrl() {
    return getPageRouteKey();
  }
  function dfPersistHash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    }
    return (h >>> 0).toString(36);
  }
  function dfPersistKey() {
    return 'df_notes_' + dfPersistHash(dfPersistNormalizeUrl());
  }
  function dfPersistCollectItems() {
    const items = [];
    try {
      const layers = document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg');
      layers.forEach((layer) => {
        const isMain = layer.id === 'drawflow-svg-layer';
        const containerSel = (!isMain && layer._dfContainerSelector) ? layer._dfContainerSelector : null;
        Array.from(layer.childNodes).forEach((node) => {
          if (!node || node.nodeType !== 1) return;
          try {
            if (node.classList && node.classList.contains('df-vanishing-stroke')) return;
            const html = node.outerHTML;
            if (!html || html.length < 10) return;
            const pageAttr = node.getAttribute('data-df-page') || node._dfPageNum || null;
            items.push({ html, container: containerSel, page: pageAttr });
          } catch (_) {}
        });
      });
    } catch (_) {}
    // Cap: newest 200 rakho (purane drop)
    if (items.length > DF_PERSIST_MAX_ITEMS) {
      return items.slice(items.length - DF_PERSIST_MAX_ITEMS);
    }
    return items;
  }
  function dfPersistScheduleSave() {
    if (!DF_PERSIST_ENABLED || !DF_PERSIST_AUTO_SAVE) return;
    if (dfPersistIsRestoring) return;
    try {
      if (typeof checkIsNativePdf === 'function' && checkIsNativePdf()) return;
    } catch (_) {}
    if (dfPersistTimer) clearTimeout(dfPersistTimer);
    dfPersistTimer = setTimeout(() => {
      dfPersistTimer = null;
      try { dfPersistSaveNow(); } catch (_) {}
    }, DF_PERSIST_DEBOUNCE_MS);
  }
  function dfPersistSaveNow() {
    if (!DF_PERSIST_ENABLED) return;
    if (dfPersistIsRestoring) return;
    try {
      if (typeof checkIsNativePdf === 'function' && checkIsNativePdf()) return;
      if (!chrome?.storage?.local) return;
    } catch (_) { return; }
    let items = dfPersistCollectItems();
    // Size cap: bada ho to oldest hatao (newest rakho)
    try {
      let size = JSON.stringify(items).length;
      while (size > DF_PERSIST_MAX_BYTES && items.length > 1) {
        items.shift();
        size = JSON.stringify(items).length;
      }
    } catch (_) {}
    const key = dfPersistKey();
    try {
      if (!items.length) {
        chrome.storage.local.remove(key, () => {
          try {
            chrome.storage.local.get([DF_PERSIST_INDEX_KEY], (res) => {
              const idx = (res && res[DF_PERSIST_INDEX_KEY]) || {};
              if (idx[key]) {
                delete idx[key];
                chrome.storage.local.set({ [DF_PERSIST_INDEX_KEY]: idx }, () => {});
              }
            });
          } catch (_) {}
        });
        return;
      }
      const payload = { v: 1, url: dfPersistNormalizeUrl(), updatedAt: Date.now(), items };
      chrome.storage.local.set({ [key]: payload }, () => {
        try {
          // Quota full ho to sabse purane pages chup-chaap hatao aur ek baar retry karo — user ko kuch pata nahi chalega, koi toast nahi.
          const qErr = (chrome.runtime && chrome.runtime.lastError) ? (chrome.runtime.lastError.message || 'quota') : null;
          if (qErr) {
            try {
              chrome.storage.local.get([DF_PERSIST_INDEX_KEY], (res2) => {
                try {
                  const idx2 = (res2 && res2[DF_PERSIST_INDEX_KEY]) || {};
                  const keys2 = Object.keys(idx2).filter((k) => k !== key);
                  keys2.sort((a, b) => (idx2[a] || 0) - (idx2[b] || 0));
                  // Aadhe se zyada purane hatao taaki jagah pakki bane
                  const evict2 = keys2.slice(0, Math.max(1, Math.ceil(keys2.length / 2) || keys2.length));
                  const doneRetry = () => {
                    try {
                      chrome.storage.local.set({ [key]: payload }, () => {
                        try {
                          chrome.storage.local.get([DF_PERSIST_INDEX_KEY], (res3) => {
                            try {
                              const idx3 = (res3 && res3[DF_PERSIST_INDEX_KEY]) || {};
                              idx3[key] = Date.now();
                              chrome.storage.local.set({ [DF_PERSIST_INDEX_KEY]: idx3 }, () => {});
                            } catch (_) {}
                          });
                        } catch (_) {}
                      });
                    } catch (_) {}
                  };
                  if (evict2.length) {
                    evict2.forEach((k) => { delete idx2[k]; });
                    chrome.storage.local.remove(evict2, () => {
                      try { chrome.storage.local.set({ [DF_PERSIST_INDEX_KEY]: idx2 }, () => {}); } catch (_) {}
                      doneRetry();
                    });
                  } else {
                    doneRetry();
                  }
                } catch (_) {}
              });
            } catch (_) {}
            return;
          }
          chrome.storage.local.get([DF_PERSIST_INDEX_KEY], (res) => {
            try {
              const idx = (res && res[DF_PERSIST_INDEX_KEY]) || {};
              idx[key] = Date.now();
              const keys = Object.keys(idx);
              if (keys.length > DF_PERSIST_MAX_PAGES) {
                keys.sort((a, b) => (idx[a] || 0) - (idx[b] || 0));
                const evict = keys.slice(0, keys.length - DF_PERSIST_MAX_PAGES);
                evict.forEach((k) => { delete idx[k]; });
                chrome.storage.local.remove(evict, () => {
                  chrome.storage.local.set({ [DF_PERSIST_INDEX_KEY]: idx }, () => {});
                });
              } else {
                chrome.storage.local.set({ [DF_PERSIST_INDEX_KEY]: idx }, () => {});
              }
            } catch (_) {}
          });
        } catch (_) {}
      });
    } catch (_) {}
  }
  function dfPersistDeleteSaved() {
    try {
      if (!chrome?.storage?.local) return;
      const key = dfPersistKey();
      chrome.storage.local.remove(key, () => {
        try {
          chrome.storage.local.get([DF_PERSIST_INDEX_KEY], (res) => {
            const idx = (res && res[DF_PERSIST_INDEX_KEY]) || {};
            if (idx[key]) {
              delete idx[key];
              chrome.storage.local.set({ [DF_PERSIST_INDEX_KEY]: idx }, () => {});
            }
          });
        } catch (_) {}
      });
    } catch (_) {}
  }
  function dfPersistObserveLayer(layer) {
    if (!layer || dfPersistObserved.has(layer)) return;
    try {
      dfPersistObserved.add(layer);
      const obs = new MutationObserver(() => dfPersistScheduleSave());
      obs.observe(layer, { childList: true });
    } catch (_) {}
  }
  function dfPersistRestoreNow() {
    if (!DF_PERSIST_ENABLED) return;
    if (dfPersistIsRestoring) return;
    try {
      const existingNodes = document.querySelectorAll('#drawflow-svg-layer > *, .drawflow-inner-svg > *');
      if (existingNodes.length > 0) {
        existingNodes.forEach((n) => {
          if (n && n.style && n.style.display === 'none') {
            n.style.display = '';
          }
          if (n) n._dfHiddenByAnchor = false;
        });
        return; // In-session drawing maujood hai — duplicate restore ya wipe bilkul nahi karna!
      }
    } catch (_) {}
    try {
      if (typeof checkIsNativePdf === 'function' && checkIsNativePdf()) return;
      if (!chrome?.storage?.local) return;
    } catch (_) { return; }
    const key = dfPersistKey();
    try {
      chrome.storage.local.get([key], (res) => {
        try {
          const data = res && res[key];
          const items = (data && data.items) || [];
          if (!items.length) return;
          dfPersistIsRestoring = true;
          let restored = 0;
          const parser = new DOMParser();
          items.forEach((it) => {
            try {
              if (!it || !it.html) return;
              let targetLayer = null;
              if (it.container) {
                try {
                  const cont = document.querySelector(it.container);
                  if (cont && cont.isConnected) {
                    targetLayer = getOrCreateSvgLayer(cont);
                  }
                } catch (_) {}
              }
              if (!targetLayer) targetLayer = getOrCreateSvgLayer(null);
              const doc = parser.parseFromString(
                '<svg xmlns="http://www.w3.org/2000/svg">' + it.html + '</svg>',
                'image/svg+xml'
              );
              const src = doc && doc.documentElement && doc.documentElement.firstChild;
              if (!src) return;
              const node = document.importNode(src, true);
              if (!node || node.nodeType !== 1) return;
              if (node.classList && node.classList.contains('df-vanishing-stroke')) return;
              if (it.page) {
                try {
                  node.setAttribute('data-df-page', it.page);
                  node._dfPageNum = it.page;
                } catch (_) {}
              }
              // Restored notes page-level hain — viewport-center ke transient element par anchor karne se PDF/SPA re-render par kuch second me vanish ho jate the.
              // Isliye stable container (ya null) par anchor karo taaki anchor-pruner inhe delete/hide na kare.
              try {
                const c = targetLayer._dfContainer || null;
                node._dfAnchorEl = (c && c.isConnected) ? c : null;
              } catch (_) {
                node._dfAnchorEl = null;
              }
              try {
                node._dfHiddenByAnchor = false;
                if (node.style) node.style.display = '';
              } catch (_) {}
              targetLayer.appendChild(node);
              dfPersistObserveLayer(targetLayer);
              restored++;
            } catch (_) {}
          });
          try {
            if (typeof ensureSavedLayersConnected === 'function') ensureSavedLayersConnected();
          } catch (_) {}
          try {
            if (typeof syncBookReaderPageVisibility === 'function') syncBookReaderPageVisibility();
          } catch (_) {}
          try {
            state.undoStack = [];
            state.redoStack = [];
            if (typeof updateUndoRedoButtons === 'function') updateUndoRedoButtons();
          } catch (_) {}
          dfPersistIsRestoring = false;
          // Restore ke baad existing layers observe karo taaki aage auto-save chale
          try {
            document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg').forEach((l) => dfPersistObserveLayer(l));
          } catch (_) {}
          try {
            if (typeof syncBookReaderPageVisibility === 'function') syncBookReaderPageVisibility();
          } catch (_) {}
        } catch (_) {
          dfPersistIsRestoring = false;
        }
      });
    } catch (_) {}
  }

  // --- TOOLBAR & SETTINGS AUTO-RESUME ACROSS PAGE NAVIGATIONS & REFRESH ---
  try {
    const localSaved = loadSessionState();
    const isLocalOpen = checkSessionOpenFlag();

    // Synchronous 0ms resume from sessionStorage on same-origin navigation or tab reload
    if (isLocalOpen && !state.active) {
      activateDrawFlow(false, true, localSaved);
    }

    // Verify with background service worker if THIS specific tab or link-follow is active
    if (chrome?.runtime?.id) {
      try {
        chrome.runtime.sendMessage({ type: 'GET_TAB_DRAWLY_ACTIVE' }, (bgRes) => {
          if (!checkValidOrCleanup()) return;
          if (chrome.runtime.lastError) return;
          const isTabActive = (bgRes && bgRes.active === true);
          const isMinimized = minBadge && minBadge.classList.contains('open');
          if (isTabActive && (!state.active || (wrapper.classList.contains('hidden') && !isMinimized))) {
            const bgSess = (bgRes?.session && typeof bgRes.session === 'object') ? bgRes.session : {};
            const localSess = (localSaved && typeof localSaved === 'object') ? localSaved : {};
            const toRestore = Object.assign({}, localSess, bgSess);
            if (!toRestore.tool || toRestore.tool === 'cursor') {
              toRestore.tool = toRestore.drawSubTool || bgSess.tool || 'pen';
            }
            activateDrawFlow(false, true, toRestore);
          } else if (!isTabActive && state.active) {
            deactivateDrawFlow(false);
          }
        });
      } catch (_) {}
    }
  } catch (_) {}

  // Auto-persist and notify background when following a SAME-SITE link from an active Drawly page
  // Cross-site links (e.g., Google search result → wikipedia.org) should NOT carry Drawly to the new site
  const handleLinkFollowEvent = (e) => {
    if (!state.active) return;
    const link = e.target?.closest?.('a[href], [role="link"]');
    if (link && link.href && !link.href.startsWith('javascript:')) {
      saveSessionState();
      try {
        // Only notify background for same-hostname links (within the same website)
        const linkUrl = new URL(link.href, location.href);
        if (linkUrl.hostname === location.hostname) {
          chrome.runtime.sendMessage({
            type: 'DRAWLY_LINK_FOLLOWED',
            targetUrl: link.href,
            ...getToolbarGeometry()
          });
        }
      } catch (_) {}
    }
  };
  document.addEventListener('click', handleLinkFollowEvent, { capture: true, passive: true });
  document.addEventListener('auxclick', (e) => {
    if (e.button === 1) handleLinkFollowEvent(e); // Middle-click (open in new tab)
  }, { capture: true, passive: true });

  // Proactive DOM-ready and load verification: ensure toolbar stays mounted and visible after page layout
  const ensureToolbarDockedAndVisible = () => {
    if (!state.active) {
      if (checkSessionOpenFlag()) {
        activateDrawFlow(false, true, loadSessionState());
      }
      return;
    }
    const targetParent = document.body || document.documentElement;
    let needsAdapt = false;
    if (targetParent && (!host.isConnected || host.parentElement !== targetParent)) {
      try {
        targetParent.appendChild(host);
        needsAdapt = true;
      } catch (_) {}
    }
    // If Drawly is currently minimized to floating pill, KEEP toolbar hidden!
    if (minBadge && minBadge.classList.contains('open')) {
      if (!wrapper.classList.contains('hidden')) {
        wrapper.classList.add('hidden');
      }
      wrapper.style.display = 'none';
      if (needsAdapt) {
        adaptToolbarToViewport();
      }
      return;
    }
    if (wrapper.classList.contains('hidden')) {
      wrapper.classList.remove('hidden');
      wrapper.style.display = '';
      needsAdapt = true;
    }
    if (needsAdapt) {
      adaptToolbarToViewport();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureToolbarDockedAndVisible, { once: true });
  } else {
    setTimeout(ensureToolbarDockedAndVisible, 40);
  }
  window.addEventListener('load', ensureToolbarDockedAndVisible, { once: true });
  setTimeout(ensureToolbarDockedAndVisible, 300);

  // Handle browser Back / Forward cache (BFCache) and page transitions cleanly
  window.addEventListener('pagehide', () => {
    if (isDrawing) {
      isDrawing = false;
      if (!hasDraggedStroke && currentElement) {
        try { currentElement.remove(); } catch (_) {}
      }
      currentElement = null;
    }
    hasDraggedStroke = false;
    maxDragDistance = 0;
    if (state.active) {
      saveSessionState();
      // Sync latest geometry to background (does NOT mark as link-follow)
      try {
        chrome.runtime.sendMessage({
          type: 'DRAWLY_GEOMETRY_SYNC',
          ...getToolbarGeometry()
        });
      } catch (_) {}
    }
  }, { signal: instanceSignal });

  window.addEventListener('pageshow', (e) => {
    if (!checkValidOrCleanup()) return;
    isDrawing = false;
    isSlashingStars = false;
    hasDraggedStroke = false;
    maxDragDistance = 0;
    try {
      const saved = loadSessionState();
      if (checkSessionOpenFlag()) {
        if (!state.active) {
          activateDrawFlow(false, true, saved);
        } else if (e && e.persisted && saved && saved.tool) {
          applySessionSettings(saved);
          try {
            setTool(saved.tool || 'cursor');
          } catch (_) {
            try { setTool('cursor'); } catch (_) {}
          }
        }
        if (state.active) {
          ensureSavedLayersConnected();
          syncStickyTopHeadersZIndex(true);
          ensureToolbarDockedAndVisible();
        }
      }
    } catch (_) {}
  }, { signal: instanceSignal });

  // --- SPA ROUTE CHANGE & IN-PLACE VIEW UNMOUNT CLEANUP (e.g. PW Books -> Book PDF) ---
  let currentRouteKey = getPageRouteKey();
  let spaCheckRaf = null;
  let spaDomDebounceTimer = null;
  let spaRestoreTimer = null;

  function clearAllLayersForPageChange() {
    try {
      // 1. Close any open inline text editor without committing onto the new page
      shadow.querySelectorAll('.df-text-input-box, .df-text-editor-card').forEach(card => {
        try {
          if (typeof card._dfCommit === 'function') card._dfCommit(false);
          else card.remove();
        } catch (_) {
          try { card.remove(); } catch (__) {}
        }
      });

      // 2. Deselect active shape and reset in-flight drawing state
      if (selectedShape) deselectShape();
      isDrawing = false;
      isSlashingStars = false;
      hasDraggedStroke = false;
      maxDragDistance = 0;
      currentElement = null;
      activeStrokeMetrics = null;
      lastActiveScrollContainer = null;

      // 3. Clear main SVG layer and remove all inner scroll container layers from the old page
      const layers = getActiveSvgLayers();
      layers.forEach(layer => {
        const target = (typeof getDrawingTarget === 'function') ? getDrawingTarget(layer) : layer;
        while (target.firstChild) target.removeChild(target.firstChild);
        if (layer.id === 'drawflow-svg-layer') {
          layer._dfMaxW = 0;
          layer._dfMaxH = 0;
          updateLayerDimensions(layer);
        } else {
          if (layer._dfContainer) layer._dfContainer._dfInnerSvgLayer = null;
          try { layer.remove(); } catch (_) {}
        }
      });

      savedLayers.clear();
      const mainLayer = document.getElementById('drawflow-svg-layer');
      if (mainLayer) savedLayers.add(mainLayer);

      state.undoStack = [];
      state.redoStack = [];
      if (typeof updateUndoRedoButtons === 'function') updateUndoRedoButtons();

      if (state.active) {
        saveSessionState();
        if (spaRestoreTimer) clearTimeout(spaRestoreTimer);
        spaRestoreTimer = setTimeout(() => {
          spaRestoreTimer = null;
          if (state.active && typeof dfPersistRestoreNow === 'function') {
            dfPersistRestoreNow();
          }
        }, 120);
      }
    } catch (_) {}
  }

  function checkSpaPageOrViewChange() {
    if (!checkValidOrCleanup()) return;
    const nextRouteKey = getPageRouteKey();
    if (nextRouteKey !== currentRouteKey) {
      // If we are on Archive.org BookReader (/details/...), preserve annotations while within the same book details item
      const isArchiveDetails = location.hostname.includes('archive.org') && location.pathname.includes('/details/');
      // Persist current annotations before switching routes
      try { if (typeof dfPersistSaveNow === 'function') dfPersistSaveNow(); } catch (_) {}
      currentRouteKey = nextRouteKey;
      if (!isArchiveDetails) {
        clearAllLayersForPageChange();
      }
      ensureToolbarDockedAndVisible();
      return;
    }

    if (isDrawing) return;

    // 1. Reconnect or rescue inner scroll container SVG layers whose container was unmounted
    Array.from(savedLayers).forEach(layer => {
      if (!layer || layer.id === 'drawflow-svg-layer') return;
      if (!layer._dfContainer || !layer._dfContainer.isConnected) {
        if (layer._dfContainerSelector) {
          try {
            const reconnected = document.querySelector(layer._dfContainerSelector);
            if (reconnected && reconnected.isConnected) {
              layer._dfContainer = reconnected;
              reconnected._dfInnerSvgLayer = layer;
              reconnected.appendChild(layer);
              updateLayerDimensions(layer);
              return;
            }
          } catch (_) {}
        }
        // NEVER delete user drawings: rescue them to mainLayer!
        if (layer.childElementCount > 0) {
          const mainLayer = getOrCreateSvgLayer(null);
          const mainTarget = getDrawingTarget(mainLayer);
          if (mainTarget) {
            Array.from(layer.children).forEach(child => {
              if (child.nodeType === 1 && child.tagName.toLowerCase() !== 'defs') {
                mainTarget.appendChild(child);
              }
            });
          }
        }
        if (selectedShape && layer.contains(selectedShape)) {
          deselectShape();
        }
        if (layer._dfContainer) layer._dfContainer._dfInnerSvgLayer = null;
        try { layer.remove(); } catch (_) {}
        savedLayers.delete(layer);
      }
    });

    // 2. If an open text editor card's underlying view was unmounted, close it cleanly
    const openEditor = shadow.querySelector('.df-text-editor-card');
    if (openEditor && openEditor._dfAnchorEl && !openEditor._dfAnchorEl.isConnected) {
      try {
        if (typeof openEditor._dfCommit === 'function') openEditor._dfCommit(false);
        else openEditor.remove();
      } catch (_) {}
    }

    // 3. User annotations belong to the canvas/layer and are NEVER hidden or deleted on webpage virtualization!
    // Ensure all existing drawings in active layers remain fully visible.
    const layers = getActiveSvgLayers();
    layers.forEach(layer => {
      const target = (typeof getDrawingTarget === 'function') ? getDrawingTarget(layer) : layer;
      if (!target || !target.firstChild) return;
      Array.from(target.children).forEach(el => {
        if (el && el.style && el.style.display === 'none') {
          // If shape is bound to a specific book page in 2up mode, let syncBookReaderPageVisibility manage it
          if (!el.getAttribute('data-df-page') && !el._dfPageNum) {
            el.style.display = '';
          }
        }
        if (el) el._dfHiddenByAnchor = false;
      });
    });
    try { if (typeof syncBookReaderPageVisibility === 'function') syncBookReaderPageVisibility(); } catch (_) {}
  }

  function scheduleSpaPageOrViewCheck() {
    if (spaCheckRaf) return;
    spaCheckRaf = requestAnimationFrame(() => {
      spaCheckRaf = null;
      checkSpaPageOrViewChange();
      try { if (typeof syncBookReaderPageVisibility === 'function') syncBookReaderPageVisibility(); } catch (_) {}
    });
  }

  window.addEventListener('popstate', scheduleSpaPageOrViewCheck, { signal: instanceSignal });
  window.addEventListener('hashchange', scheduleSpaPageOrViewCheck, { signal: instanceSignal });
  try {
    if (window.navigation && typeof window.navigation.addEventListener === 'function') {
      window.navigation.addEventListener('navigate', () => {
        setTimeout(scheduleSpaPageOrViewCheck, 0);
        setTimeout(scheduleSpaPageOrViewCheck, 80);
      }, { signal: instanceSignal });
    }
  } catch (_) {}

  // Multi-signal instant page flip listeners (Keyboard arrows & Flip navigation clicks)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'PageUp' || e.key === 'PageDown') {
      setTimeout(() => { try { if (typeof syncBookReaderPageVisibility === 'function') syncBookReaderPageVisibility(); } catch (_) {} }, 40);
      setTimeout(() => { try { if (typeof syncBookReaderPageVisibility === 'function') syncBookReaderPageVisibility(); } catch (_) {} }, 160);
      setTimeout(() => { try { if (typeof syncBookReaderPageVisibility === 'function') syncBookReaderPageVisibility(); } catch (_) {} }, 400);
    }
  }, { signal: instanceSignal, capture: true });

  window.addEventListener('click', (e) => {
    const t = e.target;
    if (!t) return;
    if (t.closest && t.closest('.BRnav, .BRcontrols, .nav-btn, .flip-btn, [class*="arrow"], [class*="next"], [class*="prev"], .BRpage, .BRleaf')) {
      setTimeout(() => { try { if (typeof syncBookReaderPageVisibility === 'function') syncBookReaderPageVisibility(); } catch (_) {} }, 40);
      setTimeout(() => { try { if (typeof syncBookReaderPageVisibility === 'function') syncBookReaderPageVisibility(); } catch (_) {} }, 160);
      setTimeout(() => { try { if (typeof syncBookReaderPageVisibility === 'function') syncBookReaderPageVisibility(); } catch (_) {} }, 400);
    }
  }, { signal: instanceSignal, capture: true });

  try {
    if (typeof MutationObserver === 'function' && (document.body || document.documentElement)) {
      const spaDomObserver = new MutationObserver((mutations) => {
        if (isDrawing || isSlashingStars) return;
        let hasExternalMutation = false;
        for (let i = 0; i < mutations.length; i++) {
          const t = mutations[i].target;
          if (!t || !(t instanceof Element)) continue;
          if (t.id === 'drawflow-svg-layer' || t.id === 'drawflow-overlay-root' || t.id === 'df-laser-canvas') continue;
          if (t.classList && (t.classList.contains('drawflow-inner-svg') || t.classList.contains('drawflow-drawing-target'))) continue;
          if (t.namespaceURI === 'http://www.w3.org/2000/svg') continue;
          hasExternalMutation = true;
          break;
        }
        if (!hasExternalMutation) return;
        if (spaDomDebounceTimer) clearTimeout(spaDomDebounceTimer);
        spaDomDebounceTimer = setTimeout(() => {
          spaDomDebounceTimer = null;
          scheduleSpaPageOrViewCheck();
        }, 160);
      });
      spaDomObserver.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true
      });
      instanceSignal?.addEventListener('abort', () => {
        if (spaDomDebounceTimer) clearTimeout(spaDomDebounceTimer);
        try { spaDomObserver.disconnect(); } catch (_) {}
      });
    }
  } catch (_) {}

  // --- MESSAGE LISTENER FROM POPUP OR BACKGROUND ---
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!checkValidOrCleanup()) {
      // Return silently so dead instances do not intercept or hijack responses
      return false;
    }

    // Native PDF Tab Guard (Native browser PDF plugin cannot sync scroll with DOM extensions)
    if (checkIsNativePdf()) {
      if (message.type === 'TOGGLE_TOOLBAR' || message.type === 'START_DRAWFLOW' || message.type === 'START_DRAWLY') {
        try { showToast("PDFs have built-in browser drawing tools."); } catch (_) {}
      }
      sendResponse({
        active: false,
        restricted: true,
        isPdf: true,
        theme: 'light',
        pageTheme: 'light'
      });
      return false;
    }

    if (message.type === 'START_DRAWFLOW' || message.type === 'START_DRAWLY') {
      try {
        if (message.theme && message.isManual) {
          state.manualThemeSet = true;
          setDrawFlowTheme(message.theme, false);
        } else if (!state.manualThemeSet) {
          const defaultTheme = message.theme || 'light';
          setDrawFlowTheme(defaultTheme, false);
        }
        const showToast = !message.isAutoResume && !message.startTour;
        activateDrawFlow(showToast, !!message.isAutoResume, message.session || null);
        if (message.startTour) {
          startInteractiveTour(true);
        }
        sendResponse({
          active: state.active,
          theme: state.theme || 'light',
          pageTheme: state.theme || 'light',
          visible: state.active && !wrapper.classList.contains('hidden'),
          tourStarted: !!message.startTour
        });
      } catch (err) {
        console.error('[Drawly] Error in START_DRAWLY:', err);
        sendResponse({ active: false, error: err?.message });
      }
    } else if (message.type === 'CLOSE_DRAWFLOW' || message.type === 'CLOSE_DRAWLY') {
      try {
        deactivateDrawFlow(true);
        sendResponse({
          active: state.active,
          theme: state.theme,
          pageTheme: detectPageOrSystemTheme(),
          visible: false
        });
      } catch (err) {
        sendResponse({ active: false, error: err?.message });
      }
    } else if (message.type === 'SET_THEME') {
      state.manualThemeSet = true;
      setDrawFlowTheme(message.theme, true);
      sendResponse({
        success: true,
        theme: state.theme
      });
    } else if (message.type === 'START_TOUR') {
      try {
        if (!state.active) {
          activateDrawFlow(false);
        }
        startInteractiveTour(true);
        sendResponse({ success: true });
      } catch (err) {
        console.error('[Drawly] Error starting tour:', err);
        sendResponse({ success: false, error: err?.message });
      }
    } else if (message.type === 'TOGGLE_TOOLBAR') {
      if (!state.active) {
        activateDrawFlow(true);
      } else if (minBadge && minBadge.classList.contains('open')) {
        wrapper.classList.remove('hidden');
        wrapper.style.display = '';
        minBadge.classList.remove('open');
        adaptToolbarToViewport();
        saveSessionState();
      } else {
        deactivateDrawFlow(true);
      }
      sendResponse({
        active: state.active,
        theme: state.theme,
        visible: state.active && !wrapper.classList.contains('hidden')
      });
    } else if (message.type === 'TOGGLE_INTERACT_MODE') {
      if (!state.active) activateDrawFlow(false);
      setTool(state.tool === 'cursor' ? 'pen' : 'cursor');
      sendResponse({ tool: state.tool });
    } else if (message.type === 'SET_TOOL') {
      if (!state.active || wrapper.classList.contains('hidden')) {
        activateDrawFlow(false);
      }
      const reqTool = message.tool;
      if (reqTool === 'spotlight') {
        if (typeof toggleSpotlight === 'function') {
          toggleSpotlight();
        }
      } else if (reqTool === 'shapes') {
        setTool(state.currentShapeTool || 'rect');
      } else if (reqTool) {
        setTool(reqTool);
      }
      sendResponse({
        success: true,
        tool: state.tool,
        spotlightActive: !!state.spotlightActive
      });
    } else if (message.type === 'SET_ORIENTATION') {
      if (!state.active || wrapper.classList.contains('hidden')) {
        activateDrawFlow(false);
      }
      setToolbarDirection(!!message.vertical, { showToastNotify: true, smartGlide: true });
      sendResponse({
        success: true,
        isVertical: isVerticalToolbar
      });
    } else if (message.type === 'TOGGLE_VISIBILITY') {
      state.isVisible = state.isVisible === false ? true : false;
      const layers = document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg');
      layers.forEach(l => {
        l.style.opacity = state.isVisible ? '1' : '0';
        l.style.transition = 'opacity 0.18s ease';
      });
      showToast(state.isVisible ? 'Annotations Visible' : 'Annotations Hidden');
      sendResponse({
        success: true,
        isVisible: state.isVisible
      });
    } else if (message.type === 'CAPTURE_SCREENSHOT') {
      setTimeout(() => {
        captureFullVisibleTab('both');
      }, 90);
      sendResponse({ success: true });
    } else if (message.type === 'CLEAR_ANNOTATIONS') {
      try { clearActiveVanishingCluster(); } catch (_) {}
      try { if (typeof deselectShape === 'function') deselectShape(); } catch (_) {}
      const layers = document.querySelectorAll('#drawflow-svg-layer, .drawflow-inner-svg');
      const clearedItems = [];
      layers.forEach(layer => {
        target = getDrawingTarget(layer);
        while (target && target.firstChild) {
          try { clearedItems.push({ element: target.firstChild, parent: target }); } catch (_) {}
          target.removeChild(target.firstChild);
        }
      });
      try { if (typeof dfPersistDeleteSaved === 'function') dfPersistDeleteSaved(); } catch (_) {}
      const clearedCount = clearedItems.length;
      if (clearedCount > 0) {
        try { state.redoStack = []; } catch (_) {}
        dfPushUndo({ type: 'clear-all', items: clearedItems });
      }
      if (clearedCount > 0) showToast('All cleared');
      sendResponse({ success: true, clearedCount });
    } else if (message.type === 'GET_STATUS') {
      const isToolbarVisible = state.active && !wrapper.classList.contains('hidden');
      const totalCount = document.querySelectorAll('#drawflow-svg-layer path, #drawflow-svg-layer rect, #drawflow-svg-layer ellipse, #drawflow-svg-layer line, #drawflow-svg-layer .df-annotation-text, #drawflow-svg-layer .df-star-stamp, .drawflow-inner-svg > *').length;
      sendResponse({
        active: state.active,
        theme: state.theme || 'light',
        pageTheme: state.theme || 'light',
        toolbarVisible: isToolbarVisible,
        minimized: minBadge.classList.contains('open'),
        isVertical: isVerticalToolbar,
        isVisible: state.isVisible !== false,
        spotlightActive: !!state.spotlightActive,
        tool: isShapeTool(state.tool) ? 'shapes' : ((state.tool === 'vanishing') ? 'pen' : ((state.tool === 'star') ? 'stamp' : state.tool)),
        rawTool: state.tool,
        color: state.color,
        annotationsCount: totalCount
      });
    }
    return true;
  });

  console.log('Drawly: GPU-Composited Native SVG Vector Engine Loaded.');
})();