import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyImport, maskValue, normalizeProfile, resolveVersion } from "../src/core/profile.js";
import { formatDateForInput, datePartValue } from "../src/core/dates.js";
import { loadProfileFixture } from "./helpers.js";

test("资料文件包含两个版本，默认是运营岗", () => {
  const profile = loadProfileFixture();
  assert.deepEqual(profile.versions.map((version) => version.name), ["运营岗", "技术岗"]);
  assert.equal(profile.activeVersionId, "ops");
});

test("版本合并：共用信息 + 版本专属信息，获奖汇总自动生成", () => {
  const profile = loadProfileFixture();
  const supply = resolveVersion(profile);
  assert.equal(supply.basic.name, "林小舟");
  assert.equal(supply.basic.nativePlace, "浙江绍兴");
  assert.equal(supply.basic.address, "浙江省杭州市示例区滨江交通大学");
  assert.equal(supply.basic.emergencyContact, "林大海");
  assert.equal(supply.basic.emergencyPhone, "13900005678");
  assert.equal(resolveVersion(profile, "tech").basic.emergencyContact, "林大海");
  assert.equal(supply.basic.targetPosition, "供应链运营/物流工程师");
  assert.match(supply.basic.awardsSummary, /^2025年第三届示例杯全国大学生数据分析竞赛全国二等奖；2025年第五届/);
  assert.match(supply.basic.awardsSummary, /；2022-2023年度三好学生$/);
  assert.doesNotMatch(supply.basic.awardsSummary, /-\d{2}年/);
  assert.equal(supply.awards[0].date, "2025-12-01");
  assert.equal(supply.awards[1].date, "2025-08-01");
  assert.equal(supply.awards[2].date, "2026-08-01");
  assert.equal(supply.awards[4].date, "2025"); // 其他只保留年份
  assert.equal(supply.internships[0].company, "星河供应链管理有限公司");
  const engineering = resolveVersion(profile, "tech");
  assert.equal(engineering.internships[0].company, "蓝桥工程设计研究院");
  assert.match(engineering.basic.professionalSkills, /MIDAS/);
});

test("导入识别：完整资料 / 单个版本 / 无效文件", () => {
  const profile = loadProfileFixture();
  assert.equal(classifyImport(profile).kind, "profile");
  const version = classifyImport({ kind: "resume-version", ...profile.versions[1] });
  assert.equal(version.kind, "version");
  assert.equal(version.data.name, "技术岗");
  assert.throws(() => classifyImport({ foo: 1 }));
});

test("版本 id 重复时自动改名，activeVersionId 无效时回退到第一个", () => {
  const profile = normalizeProfile({ activeVersionId: "x", versions: [{ id: "a", name: "A" }, { id: "a", name: "B" }] });
  assert.equal(profile.versions[1].id, "a_2");
  assert.equal(profile.activeVersionId, "a");
});

test("日期格式按输入框提示变化", () => {
  assert.equal(formatDateForInput("2024-09").value, "2024-09");
  assert.equal(formatDateForInput("2024-09", { placeholder: "YYYY/MM" }).value, "2024/09");
  assert.equal(formatDateForInput("2024-09", { placeholder: "如 2024.09" }).value, "2024.09");
  assert.equal(formatDateForInput("2024-09", { placeholder: "x年x月" }).value, "2024年09月");
  assert.equal(formatDateForInput("2024-09", { inputType: "date" }).value, "2024-09-01");
  assert.equal(formatDateForInput("2024-09", { inputType: "month" }).value, "2024-09");
  assert.equal(formatDateForInput("至今").value, "至今");
  assert.equal(datePartValue("2024-09", "month"), "9");
  assert.equal(datePartValue("2024-09", "year"), "2024");
});

test("内置资料更新后自动合并：新日期生效，自己填的性别和自建版本保留", async () => {
  const { mergeBundled } = await import("../src/core/profile.js");
  const bundled = loadProfileFixture();
  const stored = JSON.parse(JSON.stringify(bundled));
  stored.dataVersion = 1;
  stored.common.gender = "男";
  stored.versions[0].education[0].startDate = "2024-09";
  stored.versions.push({ id: "mine", name: "我自己的版本", education: [] });
  stored.activeVersionId = "tech";
  const merged = mergeBundled(normalizeProfile(stored), bundled);
  assert.equal(merged.common.gender, "男");
  assert.equal(merged.versions[0].education[0].startDate, "2024-09-01");
  assert.ok(merged.versions.some((version) => version.id === "mine"));
  assert.equal(merged.activeVersionId, "tech");
  assert.equal(merged.dataVersion, bundled.dataVersion);
  assert.equal(resolveVersion(merged, "ops").certificates[0].date, "2023-08-01");
});

test("敏感信息打码", () => {
  assert.equal(maskValue("000000200103150000"), "0000**********0000");
});
