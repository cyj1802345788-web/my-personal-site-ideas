// Drawly - Background Service Worker (Manifest V3)

function isRestrictedUrl(url) {
  if (!url || typeof url !== 'string') return true;
  const u = url.toLowerCase().trim();
  if (!u) return true;

  // Direct PDF Files (Handled natively by browser PDF editor)
  const clean = u.split('?')[0].split('#')[0];
  if (clean.endsWith('.pdf')) {
    return true;
  }

  // Browser Internal Schemes
  if (
    u.startsWith('chrome://') ||
    u.startsWith('chrome-extension://') ||
    u.startsWith('chrome-search://') ||
    u.startsWith('chrome-untrusted://') ||
    u.startsWith('edge://') ||
    u.startsWith('edge-extension://') ||
    u.startsWith('edge-untrusted://') ||
    u.startsWith('extension://') ||
    u.startsWith('about:') ||
    u.startsWith('view-source:') ||
    u.startsWith('devtools://') ||
    u.startsWith('data:') ||
    u.startsWith('javascript:') ||
    u.startsWith('blob:')
  ) {
    return true;
  }

  // Official Browser Extension Web Stores (Browser engine restricts content scripts on store domains)
  if (
    u.includes('microsoftedge.microsoft.com') ||
    u.includes('chromewebstore.google.com') ||
    u.includes('chrome.google.com/webstore') ||
    u.includes('addons.opera.com') ||
    u.includes('addons.mozilla.org')
  ) {
    return true;
  }

  return false;
}

function isNewTabUrl(url) {
  if (!url || typeof url !== 'string') return true;
  const u = url.toLowerCase().trim();
  return u === '' ||
         u === 'about:blank' ||
         u.startsWith('edge://newtab') ||
         u.startsWith('chrome://newtab') ||
         u.startsWith('about:newtab') ||
         u.includes('newtab');
}

// Extract toolbar geometry fields from any message/session object
function extractGeometry(msg) {
  const g = {};
  if (msg && typeof msg === 'object') {
    if (typeof msg.posX === 'number' && !isNaN(msg.posX)) g.posX = msg.posX;
    if (typeof msg.posY === 'number' && !isNaN(msg.posY)) g.posY = msg.posY;
    if (typeof msg.hasCustomPos !== 'undefined') g.hasCustomPos = !!msg.hasCustomPos;
    if (typeof msg.isVertical === 'boolean') g.isVertical = msg.isVertical;
    if (typeof msg.dockRight === 'boolean') g.dockRight = msg.dockRight;
    if (msg.drawSubTool) g.drawSubTool = msg.drawSubTool;
    if (msg.currentShapeTool) g.currentShapeTool = msg.currentShapeTool;
    if (msg.color) g.color = msg.color;
    if (typeof msg.width === 'number') g.width = msg.width;
    if (msg.highlighterColor) g.highlighterColor = msg.highlighterColor;
    if (typeof msg.highlighterWidth === 'number') g.highlighterWidth = msg.highlighterWidth;
    if (msg.highlighterMode) g.highlighterMode = msg.highlighterMode;
    if (typeof msg.fillShape === 'boolean') g.fillShape = msg.fillShape;
    if (msg.stampType) g.stampType = msg.stampType;
    if (msg.stampSize) g.stampSize = msg.stampSize;
  }
  return g;
}

// Tab-scoped Active Drawly registry (persisted in chrome.storage.local for service worker dormancy)
const activeTabs = new Map();
const tabThemes = new Map();
let activeTabsReady = false;

async function persistActiveTabs() {
  try {
    const obj = {};
    activeTabs.forEach((val, tid) => {
      if (val && val.active) {
        obj[String(tid)] = val;
      }
    });
    await chrome.storage.local.set({ drawly_active_tabs: obj });
  } catch (_) {}
}

async function initActiveTabs() {
  try {
    const res = await chrome.storage.local.get(['drawly_active_tabs']);
    const saved = res?.drawly_active_tabs;
    if (saved && typeof saved === 'object') {
      activeTabs.clear();
      Object.entries(saved).forEach(([tid, data]) => {
        const numId = Number(tid);
        if (data && data.active && !isNaN(numId)) {
          activeTabs.set(numId, data);
        }
      });
    }
  } catch (_) {}
  activeTabsReady = true;
}
const initPromise = initActiveTabs();

async function getActiveTabData(tabId) {
  if (!activeTabsReady) await initPromise;
  if (!tabId) return null;
  const numId = Number(tabId);
  let data = activeTabs.get(numId);
  if (!data) {
    try {
      const res = await chrome.storage.local.get(['drawly_active_tabs']);
      const saved = res?.drawly_active_tabs;
      if (saved && saved[String(numId)] && saved[String(numId)].active) {
        data = saved[String(numId)];
        activeTabs.set(numId, data);
      }
    } catch (_) {}
  }
  return data || null;
}

// Link navigation lineage tracker (only follow Drawly when navigated via link from an active page)
let lastLinkFollow = null;

// Browser Startup: All tabs MUST start strictly OFF by default
chrome.runtime.onStartup?.addListener(async () => {
  activeTabs.clear();
  lastLinkFollow = null;
  try {
    await chrome.storage.local.remove(['drawly_enabled', 'drawly_active_tabs', 'df_active_session']).catch(() => {});
    if (chrome.storage?.session) {
      await chrome.storage.session.clear().catch(() => {});
    }
  } catch (_) {}
  console.log('Drawly: Browser started, all tabs initialized to OFF.');
});

// Extension Install, Update, or Reload: All tabs start strictly OFF by default
chrome.runtime.onInstalled.addListener(async (details) => {
  activeTabs.clear();
  lastLinkFollow = null;
  try {
    await chrome.storage.local.remove(['drawly_enabled', 'drawly_active_tabs', 'df_active_session']).catch(() => {});
    if (chrome.storage?.session) {
      await chrome.storage.session.clear().catch(() => {});
    }
  } catch (_) {}

  if (details.reason === 'install') {
    await chrome.storage.local.set({
      lastTool: 'pen',
      strokeColor: '#ffdd00',
      strokeWidth: 4,
      eraserMode: 'stroke'
    }).catch(() => {});
    console.log('Drawly successfully installed.');
  }

  // Inject content scripts into existing tabs so shortcuts and popup messaging work immediately
  try {
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      const tabUrl = tab?.url || tab?.pendingUrl;
      if (!tab?.id || !tabUrl || isRestrictedUrl(tabUrl)) {
        continue;
      }
      try {
        await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content.css'] }).catch(() => {});
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] }).catch(() => {});
      } catch (_) {}
    }
  } catch (_) {}
});

// Clean up tab tracking when a tab is closed
chrome.tabs.onRemoved?.addListener(async (tabId) => {
  const numId = Number(tabId);
  tabThemes.delete(numId);
  if (activeTabs.has(numId)) {
    activeTabs.delete(numId);
    persistActiveTabs();
  }
});

// Sync active tab theme to chrome.storage.local for instantaneous zero-latency popup hydration
chrome.tabs.onActivated?.addListener(async (activeInfo) => {
  try {
    const tabId = activeInfo?.tabId;
    if (tabId && tabThemes.has(tabId)) {
      const theme = tabThemes.get(tabId);
      if (theme) {
        await chrome.storage.local.set({ df_active_page_theme: theme }).catch(() => {});
      }
    }
  } catch (_) {}
});

// Automatically inherit active Drawly state ONLY when a same-site link is clicked from an active tab
chrome.tabs.onCreated?.addListener(async (tab) => {
  try {
    if (!tab || !tab.id) return;
    const tabUrl = tab.url || tab.pendingUrl || '';

    // Brand new tabs (via '+', Cmd/Ctrl+T, or direct New Tab) must start strictly OFF!
    if (isNewTabUrl(tabUrl)) {
      activeTabs.delete(tab.id);
      persistActiveTabs();
      return;
    }

    // Only inherit if opened from an active tab via an explicit recent user link click (within 4 seconds)
    let parentSession = null;
    if (lastLinkFollow && (Date.now() - lastLinkFollow.time < 4000) && (!tab.openerTabId || lastLinkFollow.fromTabId === tab.openerTabId)) {
      parentSession = lastLinkFollow.session;
    }

    if (parentSession && parentSession.active) {
      // Verify same-site domain (only inherit for same website)
      let openerHost = '', targetHost = '';
      try { openerHost = parentSession.url ? new URL(parentSession.url).hostname : ''; } catch (_) {}
      try { targetHost = (tabUrl || lastLinkFollow.targetUrl) ? new URL(tabUrl || lastLinkFollow.targetUrl).hostname : ''; } catch (_) {}

      if (openerHost && targetHost && openerHost === targetHost) {
        const inherited = {
          active: true,
          theme: parentSession?.theme,
          tool: (parentSession?.tool && parentSession.tool !== 'cursor') ? parentSession.tool : (parentSession?.drawSubTool || 'pen'),
          drawSubTool: parentSession?.drawSubTool || 'pen',
          lastLinkFollowAt: Date.now(),
          updatedAt: Date.now(),
          url: tabUrl,
          ...extractGeometry(parentSession)
        };
        activeTabs.set(tab.id, inherited);
        persistActiveTabs();
        lastLinkFollow = null; // Consumed for this tab
        return;
      }
    }

    // In all other cases (including '+' button and cross-site links), start strictly OFF!
    activeTabs.delete(tab.id);
    persistActiveTabs();
  } catch (_) {}
});

function normalizeUrlDocKey(rawUrl) {
  try {
    const u = new URL(rawUrl);
    let p = u.pathname;
    if (u.hostname.includes('archive.org')) {
      const m = p.match(/^\/(?:details|stream|embed)\/([^/?#]+)/i);
      if (m && m[1]) return u.origin + `/details/${m[1]}`;
    }
    p = p.replace(/\/(?:page|p)\/[^/]+/gi, '')
         .replace(/\/mode\/[^/]+/gi, '')
         .replace(/\/chapter\/[^/]+/gi, '')
         .replace(/\/(?:page|p)\/\d+/gi, '');
    return u.origin + p;
  } catch (_) {
    return String(rawUrl || '').split('#')[0];
  }
}

// Automatically restore Drawly toolbar ONLY when following same-site links or refreshing an active page
chrome.tabs.onUpdated?.addListener(async (tabId, changeInfo, tab) => {
  const tabUrl = tab?.url || tab?.pendingUrl;
  if (!tabUrl || isRestrictedUrl(tabUrl) || isNewTabUrl(tabUrl)) {
    return;
  }

  // Pre-check if this specific tab was registered as active
  const sessionData = await getActiveTabData(tabId);
  if (!sessionData || !sessionData.active) {
    return; // Direct fresh website visit or inactive tab -> Strictly do NOT open Drawly!
  }

  // On 'loading', wait so old page doesn't respond
  if (changeInfo.status === 'loading') {
    return;
  }

  // SAME-SITE CHECK: Drawly should ONLY auto-resume within the same website
  // Cross-site navigations (e.g., Google → Wikipedia, search result clicks) or address-bar searches should deactivate
  let prevHostname = '', newHostname = '';
  try { prevHostname = sessionData.url ? new URL(sessionData.url).hostname : ''; } catch (_) {}
  try { newHostname = new URL(tabUrl).hostname; } catch (_) {}
  const isSameSite = Boolean(prevHostname && newHostname && prevHostname === newHostname);

  // Cross-site navigation detected: deactivate Drawly
  if (!isSameSite) {
    activeTabs.delete(tabId);
    persistActiveTabs();
    return;
  }

  // If this is an in-page SPA URL update (history.pushState / replaceState / hashchange)
  // on the same site, the page never unloaded — preserve active Drawly state!
  if (changeInfo.status !== 'loading' && !changeInfo.status) {
    sessionData.url = tabUrl;
    activeTabs.set(tabId, sessionData);
    persistActiveTabs();
    return;
  }

  const isSameDoc = Boolean(sessionData.url && normalizeUrlDocKey(sessionData.url) === normalizeUrlDocKey(tabUrl));
  const isSameUrl = Boolean(sessionData.url && sessionData.url === tabUrl) || isSameDoc;
  const isRecentLinkFollow = Boolean(isSameSite && sessionData.lastLinkFollowAt && (Date.now() - sessionData.lastLinkFollowAt < 10000));
  const isGlobalLastLink = Boolean(isSameSite && lastLinkFollow && lastLinkFollow.fromTabId === tabId && (Date.now() - lastLinkFollow.time < 10000));

  // Deactivate Drawly on direct address bar navigation or address bar search
  if (!isSameUrl && !isRecentLinkFollow && !isGlobalLastLink) {
    activeTabs.delete(tabId);
    persistActiveTabs();
    return;
  }

  sessionData.url = tabUrl;
  activeTabs.set(tabId, sessionData);
  persistActiveTabs();

  // Progressive verification and activation on status 'complete':
  const delays = [40, 160, 450, 1100];
  for (const delay of delays) {
    await new Promise(r => setTimeout(r, delay));
    const curSession = await getActiveTabData(tabId);
    if (!curSession || !curSession.active) return;

    try {
      const res = await chrome.tabs.sendMessage(tabId, { type: 'GET_STATUS' });
      if (res && res.active === true && res.toolbarVisible === true) {
        if (!res.tool || res.tool === 'cursor') {
          const actTool = (curSession?.tool && curSession.tool !== 'cursor') ? curSession.tool : (curSession?.drawSubTool || 'pen');
          await chrome.tabs.sendMessage(tabId, { type: 'SET_TOOL', tool: actTool }).catch(() => {});
        }
        return; // Toolbar is already docked and visible on screen!
      }
      // Content script responded but is not active yet -> Start Drawly on this linked page!
      const activeSession = {
        ...(curSession || {}),
        active: true,
        tool: (curSession?.tool && curSession.tool !== 'cursor') ? curSession.tool : (curSession?.drawSubTool || 'pen')
      };
      const startRes = await chrome.tabs.sendMessage(tabId, {
        type: 'START_DRAWFLOW',
        isAutoResume: true,
        session: activeSession,
        theme: curSession?.theme
      });
      if (startRes && startRes.active === true) {
        return;
      }
    } catch (_) {
      // Content script is automatically injected by manifest.json; wait for next poll
    }
  }
});

// Local customization: the toolbar icon directly toggles drawing, without a popup.
chrome.action.onClicked.addListener(async (tab) => {
  const tabUrl = tab?.url || tab?.pendingUrl;
  if (!tab?.id || !tabUrl || isRestrictedUrl(tabUrl)) return;

  const message = { type: 'TOGGLE_TOOLBAR' };
  try {
    await chrome.tabs.sendMessage(tab.id, message);
  } catch (error) {
    // An existing page may not have the content script after an extension reload.
    // Retry only a missing receiver; other failures may already have toggled it.
    if (!/receiving end does not exist|could not establish connection/i.test(String(error?.message || error))) {
      console.warn('[Drawly] Direct activation failed:', error);
      return;
    }
    try {
      await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content.css'] }).catch(() => {});
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
      await new Promise(resolve => setTimeout(resolve, 100));
      await chrome.tabs.sendMessage(tab.id, message);
    } catch (retryError) {
      console.warn('[Drawly] Direct activation retry failed:', retryError);
    }
  }
});

// Handle Keyboard Shortcuts
chrome.commands.onCommand.addListener(async (command) => {
  try {
    const curTabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = (curTabs && curTabs[0]?.id) ? curTabs[0] : (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))?.[0];
    const tabUrl = tab?.url || tab?.pendingUrl;
    if (!tab || !tab.id || !tabUrl || isRestrictedUrl(tabUrl)) return;

    const msg = (command === 'toggle-drawly' || command === 'toggle-drawflow')
      ? { type: 'TOGGLE_TOOLBAR' }
      : (command === 'toggle-interact' ? { type: 'TOGGLE_INTERACT_MODE' } : null);
    if (!msg) return;

    try {
      await chrome.tabs.sendMessage(tab.id, msg);
    } catch (_) {
      try {
        await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content.css'] }).catch(() => {});
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
        await new Promise(r => setTimeout(r, 100));
        await chrome.tabs.sendMessage(tab.id, msg);
      } catch (_) {}
    }
  } catch (err) {
    console.warn('Error handling shortcut command:', err);
  }
});

// Listen for messages from popup or content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'CAPTURE_VISIBLE_TAB') {
    const windowId = sender.tab ? sender.tab.windowId : null;
    chrome.tabs.captureVisibleTab(windowId, { format: 'png' }, (dataUrl) => {
      if (chrome.runtime.lastError || !dataUrl) {
        sendResponse({ success: false, error: chrome.runtime.lastError?.message || 'Capture failed' });
      } else {
        sendResponse({ success: true, dataUrl });
      }
    });
    return true; // Keep message channel open for async response
  }

  if (message.type === 'DRAWLY_LINK_FOLLOWED') {
    const rawTabId = sender.tab ? sender.tab.id : message.tabId;
    const tabId = rawTabId ? Number(rawTabId) : null;
    if (tabId) {
      const curData = activeTabs.get(tabId) || { active: true, updatedAt: Date.now() };
      curData.active = true;
      curData.lastLinkFollowAt = Date.now();
      curData.targetUrl = message.targetUrl || '';
      curData.updatedAt = Date.now();
      if (sender.tab?.url) curData.url = sender.tab.url;
      const geo = extractGeometry(message);
      Object.assign(curData, geo);
      activeTabs.set(tabId, curData);
      persistActiveTabs();

      lastLinkFollow = {
        fromTabId: tabId,
        time: Date.now(),
        targetUrl: message.targetUrl || '',
        fromUrl: sender.tab?.url || curData.url || '',
        session: { ...curData }
      };
    }
    sendResponse({ success: true });
    return false;
  }

  // GEOMETRY_SYNC & PAGE_UNLOADING: only update toolbar position — do NOT mark as link-follow
  if (message.type === 'DRAWLY_GEOMETRY_SYNC' || message.type === 'DRAWLY_PAGE_UNLOADING') {
    const rawTabId = sender.tab ? sender.tab.id : message.tabId;
    const tabId = rawTabId ? Number(rawTabId) : null;
    if (tabId) {
      const curData = activeTabs.get(tabId);
      if (curData && curData.active) {
        curData.updatedAt = Date.now();
        const geo = extractGeometry(message);
        Object.assign(curData, geo);
        activeTabs.set(tabId, curData);
        persistActiveTabs();
      }
    }
    sendResponse({ success: true });
    return false;
  }

  if (message.type === 'DRAWLY_TAB_THEME_UPDATE') {
    const rawTabId = sender.tab ? sender.tab.id : message.tabId;
    const tabId = rawTabId ? Number(rawTabId) : null;
    if (tabId && message.theme) {
      tabThemes.set(tabId, message.theme);
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs && tabs[0] && tabs[0].id === tabId) {
          chrome.storage.local.set({ df_active_page_theme: message.theme }).catch(() => {});
        }
      });
    }
    sendResponse({ success: true });
    return false;
  }

  if (message.type === 'DRAWFLOW_STATUS_CHANGED' || message.type === 'DRAWLY_STATUS_CHANGED') {
    const rawTabId = sender.tab ? sender.tab.id : message.tabId;
    const tabId = rawTabId ? Number(rawTabId) : null;
    if (tabId && message.theme) {
      tabThemes.set(tabId, message.theme);
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs && tabs[0] && tabs[0].id === tabId) {
          chrome.storage.local.set({ df_active_page_theme: message.theme }).catch(() => {});
        }
      });
    }
    if (message.active) {
      if (tabId) {
        const existing = activeTabs.get(tabId) || {};
        const entry = {
          ...existing,
          active: true,
          theme: message.theme,
          tool: (message.tool && message.tool !== 'cursor') ? message.tool : (existing.tool || 'pen'),
          updatedAt: Date.now(),
          ...extractGeometry(message)
        };
        // Preserve lastLinkFollowAt from actual link-follow events only — never refresh it here
        if (existing.lastLinkFollowAt) entry.lastLinkFollowAt = existing.lastLinkFollowAt;
        // Store the current page URL for same-site comparison during navigation
        if (sender.tab?.url) entry.url = sender.tab.url;
        activeTabs.set(tabId, entry);
      }
    } else {
      if (tabId) {
        activeTabs.delete(tabId);
        if (lastLinkFollow && lastLinkFollow.fromTabId === tabId) {
          lastLinkFollow = null;
        }
      } else {
        activeTabs.clear();
        lastLinkFollow = null;
      }
    }
    persistActiveTabs();
    sendResponse({ success: true });
    return false;
  }

  if (message.type === 'GET_TAB_DRAWLY_ACTIVE') {
    (async () => {
      try {
        const rawTabId = sender.tab ? sender.tab.id : message.tabId;
        const tabId = rawTabId ? Number(rawTabId) : null;
        let tabData = await getActiveTabData(tabId);

        // Same-site check: only resume Drawly if the requesting page is on the same hostname
        const senderUrl = sender.tab?.url || sender.tab?.pendingUrl || '';
        let senderHost = '';
        try { senderHost = senderUrl ? new URL(senderUrl).hostname : ''; } catch (_) {}
        // Brand new tab pages or restricted URLs must strictly be inactive
        if (isNewTabUrl(senderUrl) || isRestrictedUrl(senderUrl)) {
          if (tabId) {
            activeTabs.delete(tabId);
            persistActiveTabs();
          }
          sendResponse({ active: false, tabId: tabId, session: null });
          return;
        }

        // Cross-site navigation check: only resume if the requesting page is on the same hostname
        if (tabData && tabData.active && tabData.url && senderHost) {
          let storedHost = '';
          try { storedHost = new URL(tabData.url).hostname; } catch (_) {}
          if (storedHost && senderHost !== storedHost) {
            // Cross-site navigation detected — deactivate this tab
            if (tabId) {
              activeTabs.delete(tabId);
              persistActiveTabs();
            }
            sendResponse({ active: false, tabId: tabId, session: null });
            return;
          }
        }

        // Check if opened via an explicit user link-click from an active tab (same-site only)
        // Never inherit solely from openerTabId because Chromium sets openerTabId on '+' new tabs as well!
        if ((!tabData || !tabData.active) && lastLinkFollow && (Date.now() - lastLinkFollow.time < 5000)) {
          const isOpenerMatch = !sender.tab?.openerTabId || lastLinkFollow.fromTabId === sender.tab.openerTabId;
          let fromHost = '', targetHost = '';
          try { fromHost = lastLinkFollow.fromUrl ? new URL(lastLinkFollow.fromUrl).hostname : ''; } catch (_) {}
          try { targetHost = lastLinkFollow.targetUrl ? new URL(lastLinkFollow.targetUrl).hostname : ''; } catch (_) {}

          // Strict same-site requirement: both hosts must be non-empty and identical
          if (isOpenerMatch && fromHost && senderHost && fromHost === senderHost && (!targetHost || targetHost === senderHost)) {
            tabData = {
              ...lastLinkFollow.session,
              lastLinkFollowAt: Date.now(),
              updatedAt: Date.now(),
              url: senderUrl
            };
            if (tabId) {
              activeTabs.set(tabId, tabData);
              persistActiveTabs();
            }
            lastLinkFollow = null; // Consumed: cannot be reused by subsequent tabs
          }
        }

        sendResponse({
          active: !!(tabData && tabData.active),
          tabId: tabId,
          session: tabData || null
        });
      } catch (err) {
        sendResponse({ active: false, error: err?.message });
      }
    })();
    return true; // Keep message channel open for async response
  }

  if (message.type === 'GET_ACTIVE_TAB_STATUS') {
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || !tab.id) {
          sendResponse({ active: false, supported: false });
          return;
        }
        const isSupported = tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('about:') && !tab.url.startsWith('chrome-extension://');
        sendResponse({ active: true, supported: isSupported, tabId: tab.id, url: tab.url });
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }

  if (message.type === 'SEND_TAB_COMMAND') {
    (async () => {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.id) {
          const response = await chrome.tabs.sendMessage(tab.id, message.payload);
          sendResponse({ success: true, response });
        } else {
          sendResponse({ success: false, error: 'No active tab' });
        }
      } catch (err) {
        sendResponse({ success: false, error: err?.message });
      }
    })();
    return true;
  }
});
