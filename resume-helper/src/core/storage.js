// 资料保存在浏览器本地（chrome.storage.local），不上传任何服务器。
import { emptyProfile, mergeBundled, normalizeProfile } from "./profile.js";

const KEY = "profile";
const BACKUP_KEY = "profileBackup";

export async function loadProfile() {
  const data = await chrome.storage.local.get(KEY);
  if (data[KEY]) return normalizeProfile(data[KEY]);
  return seedProfile();
}

export async function saveProfile(profile) {
  const normalized = normalizeProfile(profile);
  // 保存时保留数据版本号，避免下次重新加载插件时被当成旧资料再合并一次
  const current = (await chrome.storage.local.get(KEY))[KEY];
  normalized.dataVersion = Math.max(normalized.dataVersion, Number(current?.dataVersion || 0));
  normalized.updatedAt = new Date().toISOString().slice(0, 10);
  await chrome.storage.local.set({ [KEY]: normalized });
  return normalized;
}

// 读取打包在插件里的初始资料（来自 data/profile.json）。
export async function loadBundledProfile() {
  const response = await fetch(chrome.runtime.getURL("default-profile.json"));
  if (!response.ok) throw new Error("插件内没有初始资料文件");
  return normalizeProfile(await response.json());
}

export async function seedProfile() {
  try {
    const profile = await loadBundledProfile();
    await chrome.storage.local.set({ [KEY]: profile });
    return profile;
  } catch {
    const profile = emptyProfile();
    await chrome.storage.local.set({ [KEY]: profile });
    return profile;
  }
}

// 插件安装/重新加载时调用：内置资料比浏览器里的新，就合并进来，并把旧资料存一份备份。
export async function syncBundledProfile() {
  let bundled;
  try {
    bundled = await loadBundledProfile();
  } catch {
    return { updated: false };
  }
  const data = await chrome.storage.local.get(KEY);
  if (!data[KEY]) {
    await chrome.storage.local.set({ [KEY]: bundled });
    return { updated: true };
  }
  const stored = normalizeProfile(data[KEY]);
  if (bundled.dataVersion <= stored.dataVersion) return { updated: false };
  await chrome.storage.local.set({
    [BACKUP_KEY]: { savedAt: new Date().toISOString(), profile: stored },
    [KEY]: mergeBundled(stored, bundled)
  });
  return { updated: true };
}

export async function loadBackup() {
  const data = await chrome.storage.local.get(BACKUP_KEY);
  return data[BACKUP_KEY] || null;
}

export async function restoreBackup() {
  const backup = await loadBackup();
  if (!backup) throw new Error("没有可恢复的备份");
  await chrome.storage.local.set({ [KEY]: normalizeProfile(backup.profile) });
  return normalizeProfile(backup.profile);
}

export async function setActiveVersion(versionId) {
  const profile = await loadProfile();
  if (!profile.versions.some((version) => version.id === versionId)) throw new Error("版本不存在");
  profile.activeVersionId = versionId;
  return saveProfile(profile);
}

export function onProfileChanged(callback) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]?.newValue) callback(normalizeProfile(changes[KEY].newValue));
  });
}
