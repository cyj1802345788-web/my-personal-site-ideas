// 构建脚本：把 src 下的代码打包到 dist/，dist/ 就是在 Edge 里加载的插件目录。
import { build, context } from "esbuild";
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const watch = process.argv.includes("--watch");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

function copyStatic() {
  cpSync(join(root, "manifest.json"), join(dist, "manifest.json"));
  for (const page of ["sidepanel", "options"]) {
    mkdirSync(join(dist, page), { recursive: true });
    for (const ext of ["html", "css"]) {
      const file = join(root, "src", page, `${page}.${ext}`);
      if (existsSync(file)) cpSync(file, join(dist, page, `${page}.${ext}`));
    }
  }
  // 首次安装时用来初始化资料。dist/ 含个人信息，不要分享给别人。
  const profile = join(root, "data", "profile.json");
  if (existsSync(profile)) cpSync(profile, join(dist, "default-profile.json"));
}

const options = {
  bundle: true,
  target: "chrome120",
  logLevel: "info",
  sourcemap: watch ? "inline" : false
};

const entries = [
  { entryPoints: [join(root, "src/background/index.js")], outfile: join(dist, "background.js"), format: "esm" },
  // 内容脚本不能用 ES 模块，打包成立即执行的普通脚本。
  { entryPoints: [join(root, "src/content/index.js")], outfile: join(dist, "content.js"), format: "iife" },
  { entryPoints: [join(root, "src/sidepanel/sidepanel.js")], outfile: join(dist, "sidepanel/sidepanel.js"), format: "esm" },
  { entryPoints: [join(root, "src/options/options.js")], outfile: join(dist, "options/options.js"), format: "esm" }
];

copyStatic();
if (watch) {
  for (const entry of entries) {
    const ctx = await context({ ...options, ...entry });
    await ctx.watch();
  }
  console.log("监听中：修改代码后会自动重新打包（HTML/CSS 修改需重新运行）。");
} else {
  await Promise.all(entries.map((entry) => build({ ...options, ...entry })));
  console.log("构建完成：dist/");
}
