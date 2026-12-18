import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { normalizeProfile, resolveVersion } from "../src/core/profile.js";

export function setupDom(html) {
  const dom = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, { pretendToBeVisual: true });
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.Node = dom.window.Node;
  return dom.window.document;
}

export function loadProfileFixture() {
  return normalizeProfile(JSON.parse(readFileSync(new URL("../data/profile.json", import.meta.url), "utf8")));
}

export function resolvedFixture(versionId) {
  return resolveVersion(loadProfileFixture(), versionId);
}
