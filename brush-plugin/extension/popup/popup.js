// Drawly - Simple & Advanced Popup Controller (Default: Browser Theme | Light / Dark)

document.addEventListener('DOMContentLoaded', async () => {
  const i18n = (key, fallback) => {
    try {
      if (typeof chrome !== 'undefined' && chrome?.i18n?.getMessage) {
        const msg = chrome.i18n.getMessage(key);
        if (msg) return msg;
      }
    } catch (_) {}
    return fallback;
  };

  // --- 1. CORE DOM REFERENCES ---
  const logoBox = document.getElementById('logo-box');
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const toggleBtn = document.getElementById('toggle-btn');
  const centerStatusText = document.getElementById('center-status-text');
  const statusText = document.getElementById('status-text');
  const tabSubtitle = document.getElementById('tab-subtitle');

  // --- 2. VIEW SWITCHING REFERENCES ---
  const viewMain = document.getElementById('view-main');
  const viewDonate = document.getElementById('view-donate');
  const viewDonateUpi = document.getElementById('view-donate-upi');
  const viewDonateCrypto = document.getElementById('view-donate-crypto');
  const viewSupport = document.getElementById('view-support');

  const linkDonate = document.getElementById('link-donate');
  const linkSupport = document.getElementById('link-support');
  const btnBack = document.getElementById('btn-back');
  const btnGotoUpi = document.getElementById('btn-goto-upi');
  const btnBackUpi = document.getElementById('btn-back-upi');
  const btnGotoCrypto = document.getElementById('btn-goto-crypto');
  const btnBackCrypto = document.getElementById('btn-back-crypto');
  const btnBackSupport = document.getElementById('btn-back-support');

  // --- 3. UPI REFERENCES & TIMERS ---
  const btnCopyUpi = document.getElementById('btn-copy-upi');
  const upiIdText = document.getElementById('upi-id-text');
  const copyBtnText = document.getElementById('copy-btn-text');
  const upiCopyBox = document.getElementById('upi-copy-box');
  let upiCopyTimer = null;

  // --- 4. CRYPTO REFERENCES & TIMERS ---
  const cryptoTabBtns = document.querySelectorAll('.crypto-tab-btn');
  const cryptoNetworkBadge = document.getElementById('crypto-network-badge');
  const cryptoNetworkDot = document.querySelector('.crypto-network-dot');
  const cryptoNetworkText = document.getElementById('crypto-network-text');
  const cryptoQrImage = document.getElementById('crypto-qr-image');
  const cryptoQrCaption = document.getElementById('crypto-qr-caption');
  const cryptoIdLabel = document.getElementById('crypto-id-label');
  const cryptoIdText = document.getElementById('crypto-id-text');
  const cryptoCopyBox = document.getElementById('crypto-copy-box');
  const btnCopyCrypto = document.getElementById('btn-copy-crypto');
  const copyCryptoText = document.getElementById('copy-crypto-text');
  const usdtNetworkSelector = document.getElementById('usdt-network-selector');
  const usdtNetBtns = document.querySelectorAll('.usdt-net-btn');
  let cryptoCopyTimer = null;

  // --- Localize Static UI Elements ---
  const linkFeature = document.getElementById('link-feature');
  if (linkDonate) linkDonate.textContent = i18n('popup_btn_donate', 'Donate');
  if (linkFeature) linkFeature.textContent = i18n('popup_btn_request', 'Request Feature');
  if (linkSupport) linkSupport.textContent = i18n('popup_btn_support', 'Support');
  document.querySelectorAll('.donate-back-btn span').forEach(el => {
    el.textContent = i18n('popup_back', 'Back');
  });

  // --- 5. CRYPTO DATA & CONFIG ---
  let currentCoin = 'btc';
  let currentUsdtNet = 'sol';

  const CRYPTO_DATA = {
    btc: {
      label: 'BTC:',
      name: 'Bitcoin',
      network: 'Bitcoin (Native SegWit)',
      address: 'bc1qnaf533twadnssndneprcq5hwc29s5328dyyza9',
      qr: 'btc-qr.png',
      caption: 'Scan with any Bitcoin wallet',
      color: '#f7931a',
      lightColor: '#d97706'
    },
    eth: {
      label: 'ETH:',
      name: 'Ethereum',
      network: 'Ethereum (ETH)',
      address: '0x3608e066E9F9BE0e7B675b198d3b1BaC368f81a9',
      qr: 'eth-qr.png',
      caption: 'Scan with any Web3 / ETH wallet',
      color: '#627eea',
      lightColor: '#4f6de6'
    },
    usdt: {
      sol: {
        label: 'USDT (SOL):',
        name: 'Tether (SOL)',
        network: 'Solana (SOL)',
        address: 'JCavyPuHrMqMm6JRfjBpDJEX6asFZiiVNZ4vTTSxfXUp',
        qr: 'sol-qr.png',
        caption: 'USDT on SOL',
        color: '#9945ff',
        lightColor: '#7c3aed'
      },
      bep20: {
        label: 'USDT (BSC):',
        name: 'Tether (BSC)',
        network: 'BNB Smart Chain (BSC)',
        address: '0x3608e066E9F9BE0e7B675b198d3b1BaC368f81a9',
        qr: 'bsc-qr.png',
        caption: 'USDT on BSC',
        color: '#f0b90b',
        lightColor: '#b8860b'
      },
      trc20: {
        label: 'USDT (TRX):',
        name: 'Tether (TRX)',
        network: 'Tron (TRX)',
        address: 'TX5zwjA5dXg6q9deCy2au8uNttS3BRYri4',
        qr: 'trx-qr.png',
        caption: 'USDT on TRX',
        color: '#ff3b50',
        lightColor: '#dc2626'
      }
    }
  };

  // --- 6. STATE VARIABLES ---
  let currentTabId = null;
  let isDrawlyActive = false;
  let isRestricted = false;
  let isManualThemeSet = false;

  function getSystemTheme() {
    return 'light';
  }

  let currentTheme = 'light';

  // --- 7. THEME & DISPLAY FUNCTIONS ---
  function getCurrentCoinData() {
    if (currentCoin === 'usdt') {
      return CRYPTO_DATA.usdt[currentUsdtNet] || CRYPTO_DATA.usdt.sol;
    }
    return CRYPTO_DATA[currentCoin];
  }

  function renderCurrentCoin() {
    const coin = getCurrentCoinData();
    if (!coin) return;

    const isLight = document.body.classList.contains('theme-light');
    const coinColor = isLight ? (coin.lightColor || coin.color) : coin.color;

    if (currentCoin === 'usdt') {
      if (cryptoNetworkBadge) cryptoNetworkBadge.style.display = 'none';
      if (usdtNetworkSelector) usdtNetworkSelector.style.display = 'flex';
      usdtNetBtns.forEach(btn => {
        const isActive = (btn.getAttribute('data-net') === currentUsdtNet);
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', String(isActive));
        if (isActive) {
          btn.style.backgroundColor = coinColor;
          btn.style.color = (currentUsdtNet === 'bep20' && !isLight) ? '#000000' : '#ffffff';
          btn.style.boxShadow = `0 1px 4px ${coinColor}55`;
        } else {
          btn.style.backgroundColor = 'transparent';
          btn.style.color = '';
          btn.style.boxShadow = 'none';
        }
      });
    } else {
      if (usdtNetworkSelector) usdtNetworkSelector.style.display = 'none';
      if (cryptoNetworkBadge) {
        cryptoNetworkBadge.style.display = 'inline-flex';
        cryptoNetworkBadge.style.backgroundColor = isLight ? `${coinColor}14` : `${coinColor}18`;
        cryptoNetworkBadge.style.borderColor = isLight ? `${coinColor}35` : `${coinColor}44`;
      }
      if (cryptoNetworkDot) {
        cryptoNetworkDot.style.backgroundColor = coinColor;
        cryptoNetworkDot.style.boxShadow = `0 0 6px ${coinColor}aa`;
      }
      if (cryptoNetworkText) {
        cryptoNetworkText.textContent = coin.network;
        cryptoNetworkText.style.color = coinColor;
      }
    }

    if (cryptoQrImage) {
      cryptoQrImage.src = coin.qr;
      cryptoQrImage.alt = `${coin.name} QR Code`;
    }
    if (cryptoQrCaption) cryptoQrCaption.textContent = coin.caption;
    if (cryptoIdLabel) {
      cryptoIdLabel.textContent = coin.label;
      cryptoIdLabel.style.color = isLight ? '#636366' : 'rgba(235, 235, 245, 0.6)';
    }
    if (cryptoIdText) {
      cryptoIdText.textContent = coin.address;
      cryptoIdText.setAttribute('data-address', coin.address);
      cryptoIdText.title = coin.address;
      cryptoIdText.style.color = coinColor;
    }
    if (cryptoCopyBox) {
      cryptoCopyBox.style.borderColor = isLight ? `${coinColor}44` : `${coinColor}55`;
    }

    if (cryptoCopyTimer) clearTimeout(cryptoCopyTimer);
    btnCopyCrypto?.classList.remove('copied');
    if (copyCryptoText) copyCryptoText.textContent = 'Copy';
  }

  function setCryptoCoin(coinKey) {
    currentCoin = coinKey;
    cryptoTabBtns.forEach(btn => {
      const isActive = (btn.getAttribute('data-coin') === coinKey);
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    renderCurrentCoin();
  }

  function renderTheme(theme) {
    currentTheme = (theme === 'light') ? 'light' : 'dark';
    const isLight = (currentTheme === 'light');
    document.documentElement.classList.toggle('theme-light', isLight);
    document.body.classList.toggle('theme-light', isLight);
    if (themeToggleBtn) {
      themeToggleBtn.setAttribute('aria-checked', String(isLight));
      themeToggleBtn.setAttribute('title', isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode');
    }
    try {
      localStorage.setItem('df_popup_theme', currentTheme);
    } catch (_) {}
    renderCurrentCoin();
  }

  let restrictedFeedbackTimer = null;

  function renderState(active) {
    isDrawlyActive = !!active;

    if (restrictedFeedbackTimer) {
      clearTimeout(restrictedFeedbackTimer);
      restrictedFeedbackTimer = null;
    }
    toggleBtn?.classList.remove('is-disabled', 'shake');
    toggleBtn?.removeAttribute('aria-disabled');
    if (toggleBtn) {
      toggleBtn.setAttribute('title', isDrawlyActive ? 'Turn off Drawly' : 'Turn on Drawly');
    }

    if (isDrawlyActive) {
      toggleBtn?.classList.add('is-active');
      logoBox?.classList.add('active-glow');
      if (centerStatusText) centerStatusText.textContent = i18n('popup_status_on', 'Drawly is on.');
      if (statusText) {
        statusText.textContent = i18n('popup_status_active', 'Active');
        statusText.className = 'status-sublabel is-active';
      }
    } else {
      toggleBtn?.classList.remove('is-active');
      logoBox?.classList.remove('active-glow');
      if (centerStatusText) centerStatusText.textContent = i18n('popup_status_off', 'Drawly is off.');
      if (statusText) {
        statusText.textContent = i18n('popup_status_inactive', 'Inactive');
        statusText.className = 'status-sublabel';
      }
    }
  }

  let isPdfTab = false;

  function isPdfUrl(url) {
    if (!url || typeof url !== 'string') return false;
    const clean = url.split('?')[0].split('#')[0].toLowerCase().trim();
    return clean.endsWith('.pdf');
  }

  function renderPdfRestricted(customTitle) {
    isRestricted = true;
    isPdfTab = true;
    isDrawlyActive = false;
    if (restrictedFeedbackTimer) {
      clearTimeout(restrictedFeedbackTimer);
      restrictedFeedbackTimer = null;
    }
    toggleBtn?.classList.add('is-disabled');
    toggleBtn?.classList.remove('is-active', 'shake');
    toggleBtn?.setAttribute('aria-disabled', 'true');
    toggleBtn?.setAttribute('title', "Please use your browser's built-in drawing tools for PDF files");
    if (centerStatusText) centerStatusText.textContent = i18n('popup_cannot_pdf', 'Cannot run on PDF files');
    if (statusText) {
      statusText.textContent = i18n('popup_cannot_pdf_sub', "Use browser's built-in PDF tools");
      statusText.className = 'status-sublabel is-restricted';
    }
    if (tabSubtitle && customTitle) {
      tabSubtitle.textContent = customTitle;
    }
  }

  function renderRestricted(customTitle) {
    isRestricted = true;
    isPdfTab = false;
    isDrawlyActive = false;
    if (restrictedFeedbackTimer) {
      clearTimeout(restrictedFeedbackTimer);
      restrictedFeedbackTimer = null;
    }
    toggleBtn?.classList.add('is-disabled');
    toggleBtn?.classList.remove('is-active', 'shake');
    toggleBtn?.setAttribute('aria-disabled', 'true');
    toggleBtn?.setAttribute('title', 'Drawly cannot run on system or store pages');
    if (centerStatusText) centerStatusText.textContent = i18n('popup_cannot_run', 'Cannot run here');
    if (statusText) {
      statusText.textContent = i18n('popup_cannot_run_sub', 'Open any standard website to draw');
      statusText.className = 'status-sublabel is-restricted';
    }
    if (tabSubtitle && customTitle) {
      tabSubtitle.textContent = customTitle;
    }
  }

  function getTabDisplayTitle(tab) {
    const rawUrl = tab?.url || tab?.pendingUrl;
    if (!rawUrl) return 'System Page';
    try {
      const u = new URL(rawUrl);
      if (isPdfUrl(rawUrl)) {
        const parts = u.pathname.split('/').filter(Boolean);
        const fileName = parts.pop() || 'Document.pdf';
        try {
          return decodeURIComponent(fileName);
        } catch (_) {
          return fileName;
        }
      }
      if (u.protocol === 'edge:' || u.protocol === 'chrome:') {
        const pageName = u.hostname || u.pathname.replace(/^\//, '') || 'settings';
        return `${u.protocol}//${pageName}`;
      }
      if (u.hostname) {
        return u.hostname.replace(/^www\./, '');
      }
    } catch (_) {}
    return 'System Page';
  }

  async function getActiveTab() {
    try {
      // 1. Current Window First: in popups/extensions, currentWindow is the window where the popup was clicked (including PWAs and standalone app windows)
      const winTabs = await chrome.tabs.query({ active: true, currentWindow: true });
      if (winTabs && winTabs[0] && winTabs[0].id) return winTabs[0];

      // 2. Last Focused Window Fallback
      const lastTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (lastTabs && lastTabs[0] && lastTabs[0].id) return lastTabs[0];

      // 3. Global active tab fallback
      const allTabs = await chrome.tabs.query({ active: true });
      if (allTabs && allTabs[0] && allTabs[0].id) return allTabs[0];
    } catch (_) {}
    return null;
  }

  function isRestrictedUrl(url) {
    if (!url || typeof url !== 'string') return true;
    const u = url.toLowerCase().trim();
    if (!u) return true;

    // Direct PDF Files (Handled natively by browser PDF editor)
    if (isPdfUrl(u)) {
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

    // Official Browser Extension Web Stores (Browser engines block content scripts on store pages)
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

  // --- 8. COPY FUNCTIONS ---
  async function copyUpiAddress() {
    const upiVal = upiIdText?.textContent?.trim() || 'drawly@ptyes';
    try {
      await navigator.clipboard.writeText(upiVal);
      if (upiCopyTimer) clearTimeout(upiCopyTimer);
      if (copyBtnText) copyBtnText.textContent = 'Copied';
      btnCopyUpi?.classList.add('copied');
      upiCopyTimer = setTimeout(() => {
        if (copyBtnText) copyBtnText.textContent = 'Copy';
        btnCopyUpi?.classList.remove('copied');
      }, 2000);
    } catch (_) {}
  }

  async function copyCryptoAddress() {
    const coin = getCurrentCoinData();
    const cryptoVal = coin?.address || cryptoIdText?.getAttribute('data-address') || cryptoIdText?.textContent?.trim() || '';
    if (!cryptoVal) return;

    try {
      await navigator.clipboard.writeText(cryptoVal);
      if (cryptoCopyTimer) clearTimeout(cryptoCopyTimer);
      if (copyCryptoText) copyCryptoText.textContent = 'Copied';
      btnCopyCrypto?.classList.add('copied');
      cryptoCopyTimer = setTimeout(() => {
        if (copyCryptoText) copyCryptoText.textContent = 'Copy';
        btnCopyCrypto?.classList.remove('copied');
      }, 2000);
    } catch (_) {}
  }

  // Helper to send message to content script with auto-injection & progressive retry
  async function sendToTab(message) {
    const tab = await getActiveTab();
    if (tab?.id) {
      currentTabId = tab.id;
      isPdfTab = isPdfUrl(tab.url || tab.pendingUrl);
      isRestricted = isRestrictedUrl(tab.url || tab.pendingUrl);
    }
    if (!currentTabId || isRestricted) {
      const title = tab ? getTabDisplayTitle(tab) : 'System Page';
      if (isPdfTab) {
        renderPdfRestricted(title);
      } else {
        renderRestricted(title);
      }
      return { restricted: true, isPdf: isPdfTab };
    }

    const isStartMsg = (message?.type === 'START_DRAWFLOW' || message?.type === 'START_DRAWLY' || message?.type === 'START_TOUR');

    // 1. Direct message attempt
    try {
      const res = await chrome.tabs.sendMessage(currentTabId, message);
      if (res && typeof res === 'object') {
        if (res.restricted && res.isPdf) {
          renderPdfRestricted(tab ? getTabDisplayTitle(tab) : 'System Page');
          return res;
        }
        // If starting Drawly, only treat as resolved if active is true!
        // If content script returned active: false or error, fall through to injection & retry!
        if (!isStartMsg || res.active === true || res.success === true) {
          return res;
        }
      }
    } catch (msgErr) {
      const errMsg = String(msgErr?.message || msgErr).toLowerCase();
      if (
        errMsg.includes('cannot access') ||
        errMsg.includes('extensions gallery') ||
        errMsg.includes('restricted') ||
        errMsg.includes('not allowed')
      ) {
        const title = tab ? getTabDisplayTitle(tab) : 'System Page';
        if (isPdfTab) {
          renderPdfRestricted(title);
        } else {
          renderRestricted(title);
        }
        return { restricted: true, isPdf: isPdfTab };
      }
    }

    // 2. If direct message failed or returned inactive on start, inject content.css and content.js
    try {
      await chrome.scripting.insertCSS({
        target: { tabId: currentTabId },
        files: ['content.css']
      }).catch(() => {});

      // Pre-arm open flag if starting Drawly so content.js boots straight into active state
      if (isStartMsg) {
        await chrome.scripting.executeScript({
          target: { tabId: currentTabId },
          func: (extId) => {
            try {
              sessionStorage.setItem(`__drawflow_toolbar_open_${extId}__`, '1');
              sessionStorage.setItem('__drawflow_toolbar_open__', '1');
              sessionStorage.setItem('drawly_active', '1');
            } catch (_) {}
          },
          args: [chrome.runtime.id]
        }).catch(() => {});
      }

      await chrome.scripting.executeScript({
        target: { tabId: currentTabId },
        files: ['content.js']
      });

      // 3. Progressive retry attempts (60ms, 150ms, 300ms, 600ms)
      const delays = [60, 150, 300, 600];
      for (const delay of delays) {
        await new Promise(r => setTimeout(r, delay));
        try {
          const res = await chrome.tabs.sendMessage(currentTabId, message);
          if (res && typeof res === 'object') {
            if (res.restricted && res.isPdf) {
              renderPdfRestricted(tab ? getTabDisplayTitle(tab) : 'System Page');
              return res;
            }
            if (isStartMsg && res.active !== true) {
              continue;
            }
            return res;
          }
        } catch (_) {}
      }
    } catch (err) {
      console.warn('[Drawly] Failed to inject/communicate with tab:', err);
      const errStr = String(err?.message || err).toLowerCase();
      if (
        errStr.includes('cannot access') ||
        errStr.includes('extensions gallery') ||
        errStr.includes('restricted') ||
        errStr.includes('forbidden') ||
        errStr.includes('not allowed') ||
        errStr.includes('permission') ||
        errStr.includes('protected')
      ) {
        const title = tab ? getTabDisplayTitle(tab) : 'System Page';
        if (isPdfTab) {
          renderPdfRestricted(title);
        } else {
          renderRestricted(title);
        }
        return { restricted: true, isPdf: isPdfTab };
      }
      return null;
    }
    return null;
  }

  // --- 9. EVENT LISTENERS (REGISTERED UNCONDITIONALLY) ---

  // Dark / Light Mode Toggle
  themeToggleBtn?.addEventListener('click', async () => {
    document.documentElement.classList.remove('is-hydrating');
    document.body.classList.remove('is-hydrating');
    const nextTheme = (currentTheme === 'dark') ? 'light' : 'dark';
    isManualThemeSet = true;
    renderTheme(nextTheme);
    try {
      localStorage.setItem('df_popup_theme', currentTheme);
      chrome.storage.local.set({ df_active_page_theme: currentTheme }).catch(() => {});
    } catch (_) {}
    if (!isRestricted && currentTabId) {
      try {
        await chrome.tabs.sendMessage(currentTabId, { type: 'SET_THEME', theme: currentTheme });
      } catch (_) {}
    }
  });

  // Power Button (Tactile Toggle with Live Recovery)
  toggleBtn?.addEventListener('click', async () => {
    // Always refresh active tab dynamically on click
    const tab = await getActiveTab();
    if (tab?.id) {
      currentTabId = tab.id;
      isPdfTab = isPdfUrl(tab.url || tab.pendingUrl);
      isRestricted = isRestrictedUrl(tab.url || tab.pendingUrl);
    }

    if (isRestricted) {
      // Clear any prior timer so fast multiple clicks never cut the message short
      if (restrictedFeedbackTimer) {
        clearTimeout(restrictedFeedbackTimer);
        restrictedFeedbackTimer = null;
      }

      // Smooth haptic reflow restart
      toggleBtn.classList.remove('shake');
      void toggleBtn.offsetWidth; // force CSS animation restart
      toggleBtn.classList.add('shake');

      const title = tab ? getTabDisplayTitle(tab) : 'System Page';
      if (isPdfTab) {
        renderPdfRestricted(title);
      } else {
        renderRestricted(title);
      }

      restrictedFeedbackTimer = setTimeout(() => {
        toggleBtn.classList.remove('shake');
        restrictedFeedbackTimer = null;
      }, 400);
      return;
    }

    if (!currentTabId) {
      console.warn('[Drawly] No tab id available');
      return;
    }

    const targetState = !isDrawlyActive;
    renderState(targetState); // Instant visual feedback

    try {
      chrome.runtime.sendMessage({
        type: 'DRAWFLOW_STATUS_CHANGED',
        tabId: currentTabId,
        active: targetState,
        theme: currentTheme
      });
    } catch (_) {}

    const msgType = targetState ? 'START_DRAWFLOW' : 'CLOSE_DRAWFLOW';
    const res = await sendToTab({
      type: msgType,
      theme: currentTheme,
      isManual: isManualThemeSet,
      autoTheme: !isManualThemeSet
    });

    if (res && res.restricted) {
      const title = tab ? getTabDisplayTitle(tab) : 'System Page';
      if (res.isPdf || isPdfTab) {
        renderPdfRestricted(title);
      } else {
        renderRestricted(title);
      }
      return;
    }

    if (res && typeof res.active === 'boolean') {
      renderState(res.active);
      if (res.theme && !isManualThemeSet) {
        renderTheme(res.theme);
      }
      try {
        chrome.runtime.sendMessage({
          type: 'DRAWFLOW_STATUS_CHANGED',
          tabId: currentTabId,
          active: res.active,
          theme: res.theme || currentTheme
        });
      } catch (_) {}
    } else {
      const check = await sendToTab({ type: 'GET_STATUS' });
      if (check && check.restricted) {
        const title = tab ? getTabDisplayTitle(tab) : 'System Page';
        if (check.isPdf || isPdfTab) {
          renderPdfRestricted(title);
        } else {
          renderRestricted(title);
        }
      } else if (check && typeof check.active === 'boolean') {
        renderState(check.active);
        if (check.theme && !isManualThemeSet) {
          renderTheme(check.theme);
        }
      } else {
        renderState(false);
      }
    }
  });

  // Navigation: Open Donations View
  linkDonate?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    viewMain?.classList.remove('active');
    viewSupport?.classList.remove('active');
    viewDonateUpi?.classList.remove('active');
    viewDonateCrypto?.classList.remove('active');
    viewDonate?.classList.add('active');
  });

  // Navigation: Back from Donations to Main
  btnBack?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    viewDonate?.classList.remove('active');
    viewDonateUpi?.classList.remove('active');
    viewDonateCrypto?.classList.remove('active');
    viewSupport?.classList.remove('active');
    viewMain?.classList.add('active');
  });

  // Navigation: Go to Dedicated UPI Screen
  btnGotoUpi?.addEventListener('click', (e) => {
    e.preventDefault();
    viewDonate?.classList.remove('active');
    viewDonateUpi?.classList.add('active');
  });

  // Navigation: Back from UPI to Donations List
  btnBackUpi?.addEventListener('click', (e) => {
    e.preventDefault();
    viewDonateUpi?.classList.remove('active');
    viewDonate?.classList.add('active');
  });

  // Navigation: Go to Dedicated Crypto Screen
  btnGotoCrypto?.addEventListener('click', (e) => {
    e.preventDefault();
    viewDonate?.classList.remove('active');
    viewDonateCrypto?.classList.add('active');
  });

  // Navigation: Back from Crypto to Donations List
  btnBackCrypto?.addEventListener('click', (e) => {
    e.preventDefault();
    viewDonateCrypto?.classList.remove('active');
    viewDonate?.classList.add('active');
  });

  // Crypto Coin Tabs (BTC / ETH / USDT)
  cryptoTabBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setCryptoCoin(btn.getAttribute('data-coin'));
    });
  });

  // USDT Network Selector (SOL / BSC / TRX)
  usdtNetBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      currentUsdtNet = btn.getAttribute('data-net') || 'sol';
      renderCurrentCoin();
    });
  });

  // Copy UPI Button & Box Click
  btnCopyUpi?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    copyUpiAddress();
  });

  upiCopyBox?.addEventListener('click', (e) => {
    if (e.target !== btnCopyUpi && !btnCopyUpi?.contains(e.target)) {
      copyUpiAddress();
    }
  });

  // Copy Crypto Button & Box Click
  btnCopyCrypto?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    copyCryptoAddress();
  });

  cryptoCopyBox?.addEventListener('click', (e) => {
    if (e.target !== btnCopyCrypto && !btnCopyCrypto?.contains(e.target)) {
      copyCryptoAddress();
    }
  });

  // Dynamic Browser Store Review Link (Auto-detects active browser store)
  const reviewLink = document.getElementById('link-donate-review');
  const storeSuffix = document.getElementById('donate-store-suffix');
  if (reviewLink) {
    try {
      const ua = navigator.userAgent;
      let storeName = 'Web Store';
      let reviewUrl = 'https://chromewebstore.google.com/';

      if (ua.includes('Edg/')) {
        storeName = 'Microsoft Edge Add-ons';
        reviewUrl = 'https://microsoftedge.microsoft.com/addons/detail/aaoifahchcnhbamanahpagjoeadjpcni';
      } else if (ua.includes('OPR/') || ua.includes('Opera/')) {
        storeName = 'Opera Add-ons';
        reviewUrl = 'https://addons.opera.com/extensions/details/drawly-draw-on-web-page-marker/';
      } else if (ua.includes('Firefox/')) {
        storeName = 'Firefox Add-ons';
        reviewUrl = 'https://addons.mozilla.org/firefox/addon/drawly/';
      } else {
        const extId = chrome.runtime?.id;
        storeName = 'Chrome Web Store';
        reviewUrl = extId ? `https://chromewebstore.google.com/detail/${extId}/reviews` : 'https://chromewebstore.google.com/';
      }

      reviewLink.href = reviewUrl;
      reviewLink.setAttribute('href', reviewUrl);
      reviewLink.title = `Leave a review on ${storeName}`;
      if (storeSuffix) {
        storeSuffix.textContent = `on ${storeName}.`;
      }
    } catch (_) {}
  }

  // Navigation: Open Support View
  linkSupport?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    viewMain?.classList.remove('active');
    viewDonate?.classList.remove('active');
    viewSupport?.classList.add('active');
  });

  // Navigation: Back from Support to Main
  btnBackSupport?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    viewSupport?.classList.remove('active');
    viewMain?.classList.add('active');
  });

  // Launch Interactive Feature Tour directly on web page
  document.getElementById('btn-restart-tour')?.addEventListener('click', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-restart-tour');
    const tab = await getActiveTab();
    if (tab?.id) {
      currentTabId = tab.id;
      isRestricted = isRestrictedUrl(tab.url || tab.pendingUrl);
    }
    if (isRestricted || !currentTabId) {
      if (btn) {
        btn.classList.add('shake');
        setTimeout(() => btn.classList.remove('shake'), 400);
      }
      return;
    }

    if (btn) {
      btn.style.pointerEvents = 'none';
      btn.style.opacity = '0.7';
    }

    try {
      // 1. Send atomic activation + tour start
      await sendToTab({
        type: 'START_DRAWFLOW',
        theme: currentTheme,
        isManual: isManualThemeSet,
        startTour: true
      });
      // 2. Also send direct START_TOUR to ensure both content script channels catch it
      await sendToTab({ type: 'START_TOUR' });
    } catch (_) {}

    setTimeout(() => {
      window.close();
    }, 120);
  });

  // Support Version & Browser Info
  try {
    const manifest = chrome.runtime.getManifest();
    const versionEl = document.getElementById('support-version-info');
    if (versionEl && manifest?.version) {
      versionEl.textContent = `version of Drawly: ${manifest.version}`;
    }

    const browserEl = document.getElementById('support-browser-info');
    if (browserEl) {
      const ua = navigator.userAgent;
      let bName = 'Chrome';
      let bVer = '124.0';
      if (ua.includes('Edg/')) {
        bName = 'Edge';
        const m = ua.match(/Edg\/([0-9.]+)/);
        if (m) bVer = m[1];
      } else if (ua.includes('Firefox/')) {
        bName = 'Firefox';
        const m = ua.match(/Firefox\/([0-9.]+)/);
        if (m) bVer = m[1];
      } else {
        const m = ua.match(/Chrome\/([0-9.]+)/);
        if (m) bVer = m[1];
      }
      browserEl.textContent = `browser: ${bName} ${bVer.split('.')[0] || '124'}`;
    }
  } catch (_) {}

  // External anchor links
  document.querySelectorAll('a[href]').forEach(link => {
    link.addEventListener('click', (e) => {
      const url = link.getAttribute('href');
      if (url && url !== '#' && !url.startsWith('javascript:')) {
        if (url.startsWith('mailto:')) return;
        e.preventDefault();
        chrome.tabs.create({ url });
      }
    });
  });

  // Runtime message listener for live status updates from content script
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && (msg.type === 'DRAWFLOW_STATUS_CHANGED' || msg.type === 'DRAWLY_STATUS_CHANGED')) {
      if (!msg.tabId || msg.tabId === currentTabId) {
        renderState(!!msg.active);
      }
    }
  });

  // --- 10. INITIALIZATION: THEME & ACTIVE TAB ---

  // Purge any legacy manual lock to ensure fresh dynamic page & browser auto-detection
  try {
    chrome.storage.local.remove(['df_theme_manual', 'df_theme']);
  } catch (_) {}

  // Double rAF unfreeze helper: keeps transitions suppressed until DOM paint completes
  let unfreezeTriggered = false;
  function unfreezeTransitions() {
    if (unfreezeTriggered) return;
    unfreezeTriggered = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.documentElement.classList.remove('is-hydrating');
        document.body.classList.remove('is-hydrating');
      });
    });
  }

  // Safety fallback to unfreeze transitions in case tab IPC takes longer
  setTimeout(unfreezeTransitions, 180);

  // Initialize synchronously with cached theme or browser system preference
  const cachedPopupTheme = (() => {
    try { return localStorage.getItem('df_popup_theme'); } catch (_) { return null; }
  })();
  const initialTheme = cachedPopupTheme || getSystemTheme();
  renderTheme(initialTheme);

  // Instantly check chrome.storage.local for active tab theme saved by background
  try {
    chrome.storage.local.get(['df_active_page_theme'], (res) => {
      if (res && res.df_active_page_theme && !isManualThemeSet) {
        renderTheme(res.df_active_page_theme);
      }
    });
  } catch (_) {}

  // Live listen for system/browser theme changes if not manually set on this view
  try {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: light)');
    const handleSystemThemeChange = (e) => {
      if (!isManualThemeSet) {
        const newSysTheme = e.matches ? 'light' : 'dark';
        renderTheme(newSysTheme);
      }
    };
    if (mediaQuery?.addEventListener) {
      mediaQuery.addEventListener('change', handleSystemThemeChange);
    } else if (mediaQuery?.addListener) {
      mediaQuery.addListener(handleSystemThemeChange);
    }
  } catch (_) {}

  // Query active tab and initialize tab state & theme
  try {
    const tab = await getActiveTab();
    if (tab && tab.id) {
      currentTabId = tab.id;
      isPdfTab = isPdfUrl(tab.url || tab.pendingUrl);
      isRestricted = isRestrictedUrl(tab.url || tab.pendingUrl);
      const displayTitle = getTabDisplayTitle(tab);

      if (isRestricted) {
        if (isPdfTab) {
          renderPdfRestricted(displayTitle);
        } else {
          renderRestricted(displayTitle);
        }
        unfreezeTransitions();
      } else {
        if (tabSubtitle) {
          tabSubtitle.textContent = displayTitle;
        }

        // Check current tab Drawly status & auto-detected page theme
        try {
          const res = await sendToTab({ type: 'GET_STATUS' });
          if (res && res.restricted) {
            if (res.isPdf || isPdfTab) {
              renderPdfRestricted(displayTitle);
            } else {
              renderRestricted(displayTitle);
            }
          } else if (res && typeof res.active === 'boolean') {
            renderState(res.active);
          } else {
            renderState(false);
          }
          // ADAPT POPUP THEME TO CURRENT TAB / WEBPAGE AUTOMATICALLY:
          if (res && !isManualThemeSet) {
            const tabTheme = res.theme || res.pageTheme;
            if (tabTheme) {
              renderTheme(tabTheme);
            }
          }
        } catch (_) {
          renderState(false);
        } finally {
          unfreezeTransitions();
        }
      }
    } else {
      renderRestricted('System Page');
      unfreezeTransitions();
    }
  } catch (err) {
    console.warn('[Drawly] Could not query active tab:', err);
    renderRestricted('System Page');
    unfreezeTransitions();
  }

  function parsedDomain(url) {
    try {
      const parsed = new URL(url);
      return parsed.hostname ? parsed.hostname.replace(/^www\./, '') : '';
    } catch (_) {
      return '';
    }
  }
});
