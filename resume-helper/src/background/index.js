// 后台：右键菜单、快捷键，以及在侧边栏和网页之间转发消息。
import { syncBundledProfile } from "../core/storage.js";

const MENU_ID = "rh-fill-region";
const PAGE_MENU_ID = "rh-fill-page";

chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

chrome.runtime.onInstalled.addListener(async () => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_ID, title: "简历助手：填写此区域", contexts: ["all"] });
    chrome.contextMenus.create({ id: PAGE_MENU_ID, title: "简历助手：自动填写整页", contexts: ["all"] });
  });
  // 首次安装写入内置资料；重新加载时如果内置资料更新了，自动合并（保留你自己填的内容）
  await syncBundledProfile();
});

// 记住每个标签页里最后一次点输入框的是哪个框架（iframe），快捷键和侧边栏就发到那里。
async function rememberFrame(tabId, frameId) {
  await chrome.storage.session.set({ [`frame_${tabId}`]: frameId });
}
async function lastFrame(tabId) {
  const data = await chrome.storage.session.get(`frame_${tabId}`);
  return data[`frame_${tabId}`] ?? 0;
}

async function sendToFrame(tabId, frameId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message, { frameId });
  } catch {
    // 插件安装前就打开的网页没有内容脚本，补注入一次再试。
    try {
      await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ["content.js"] });
      return await chrome.tabs.sendMessage(tabId, message, { frameId });
    } catch (error) {
      if (frameId !== 0) return sendToFrame(tabId, 0, message);
      return { ok: false, reason: "unreachable", message: "这个页面不允许插件操作（如浏览器设置页、扩展商店），或网页还没加载完" };
    }
  }
}

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab;
}

// 整页填写：表单可能在 iframe 里，选输入框最多的那个框架。
async function bestFormFrame(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]),textarea,select').length
    });
    const best = results.filter((item) => typeof item.result === "number").sort((a, b) => b.result - a.result)[0];
    return best && best.result > 0 ? best.frameId : 0;
  } catch {
    return 0;
  }
}

// 发给页面里所有框架（先确保每个框架都有内容脚本；重复注入会被脚本自己忽略）
async function broadcast(tabId, message) {
  try {
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ["content.js"] });
  } catch {
    /* 受限页面或部分框架无法注入 */
  }
  try {
    return (await chrome.tabs.sendMessage(tabId, message)) || { ok: true };
  } catch {
    return { ok: false, reason: "unreachable", message: "这个页面不允许插件操作（如浏览器设置页、扩展商店），或网页还没加载完" };
  }
}

async function openPage(tabId) {
  return sendToFrame(tabId, await bestFormFrame(tabId), { type: "RH_OPEN_PAGE" });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab?.id) return;
  if (info.menuItemId === MENU_ID) sendToFrame(tab.id, info.frameId ?? 0, { type: "RH_OPEN_REGION", source: "context" });
  if (info.menuItemId === PAGE_MENU_ID) openPage(tab.id);
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  tab ||= await activeTab();
  if (!tab?.id) return;
  if (command === "fill-region") sendToFrame(tab.id, await lastFrame(tab.id), { type: "RH_OPEN_REGION", source: "focus" });
  if (command === "fill-page") openPage(tab.id);
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(`frame_${tabId}`));

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "RH_FOCUS" && sender.tab?.id) {
    rememberFrame(sender.tab.id, sender.frameId ?? 0);
    return false;
  }
  if (message?.type === "RH_PICK_DONE" && sender.tab?.id) {
    // 某个框架里已经点选了，其余框架退出点选模式
    rememberFrame(sender.tab.id, sender.frameId ?? 0);
    chrome.tabs.sendMessage(sender.tab.id, { type: "RH_STOP_PICK" }).catch(() => {});
    return false;
  }
  if (message?.type === "RH_TO_PAGE") {
    (async () => {
      const tab = await activeTab();
      if (!tab?.id) return { ok: false, reason: "unreachable", message: "没有找到当前网页" };
      if (message.payload?.type === "RH_OPEN_PAGE") return openPage(tab.id);
      if (message.payload?.type === "RH_START_PICK") return broadcast(tab.id, message.payload);
      return sendToFrame(tab.id, await lastFrame(tab.id), message.payload);
    })()
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, reason: "unreachable", message: error.message }));
    return true;
  }
  if (message?.type === "RH_OPEN_OPTIONS") {
    chrome.runtime.openOptionsPage();
    return false;
  }
  return false;
});
