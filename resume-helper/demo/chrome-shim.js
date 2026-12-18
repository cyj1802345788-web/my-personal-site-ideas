// 在普通网页里模拟插件环境（chrome.storage / chrome.runtime），只用于演示和测试。
(function () {
  const listeners = [];
  let profile = null;
  const ready = fetch("../data/profile.json").then((response) => response.json()).then((data) => { profile = data; });
  window.chrome = {
    storage: {
      local: { get: async () => { await ready; return { profile }; }, set: async (data) => { profile = data.profile; } },
      onChanged: { addListener() {} }
    },
    runtime: {
      sendMessage: async () => ({}),
      onMessage: { addListener: (fn) => listeners.push(fn) },
      getURL: (path) => `../${path}`
    }
  };
  // 模拟侧边栏/快捷键给网页发消息
  window.rhSend = (message) => new Promise((resolve) => {
    for (const fn of listeners) if (fn(message, {}, resolve) === true) return;
    resolve(undefined);
  });
})();
