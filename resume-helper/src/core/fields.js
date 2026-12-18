// 字段定义：每个字段的显示名、网页上常见的叫法（aliases）、值的类型。
// kind: text 普通文本 | date 日期 | longtext 长文本 | enum 选项类（性别、学历等）
// mapKey: 选项类字段在 value-mapper 中对应的同义值表，例如“硕士”≈“硕士研究生”。
// location: true 表示地区类，下拉时按“省/市/区”逐级选择。

export const SECTION_TYPES = {
  basic: { label: "基本信息" },
  education: { label: "教育经历", identity: "school" },
  internships: { label: "实习/工作经历", identity: "company" },
  projects: { label: "项目经历", identity: "name" },
  campus: { label: "校园经历", identity: "organization" },
  awards: { label: "获奖经历", identity: "name" },
  certificates: { label: "证书/语言", identity: "name" }
};

export const RECORD_TYPES = ["education", "internships", "projects", "campus", "awards", "certificates"];

// 版本专属的基本信息（不同简历版本写法不同）；其余基本信息所有版本共用。
export const VERSION_BASIC_KEYS = ["targetPosition", "languageSkills", "professionalSkills", "awardsSummary", "selfEvaluation"];

const START = ["开始时间", "起始时间", "开始日期", "起始日期", "开始年月", "起始年月", "开始"];
const END = ["结束时间", "截止时间", "结束日期", "截止日期", "结束年月", "截止年月", "结束"];
const RANGE = ["起止时间", "起止日期", "起止年月", "时间段", "时间", "日期"];

export const FIELDS = {
  basic: [
    { key: "name", label: "姓名", aliases: ["姓名", "名字", "真实姓名", "中文姓名", "应聘人姓名", "name", "fullname", "realname"] },
    { key: "gender", label: "性别", kind: "enum", mapKey: "profile.gender", aliases: ["性别", "gender", "sex"] },
    { key: "birthDate", label: "出生日期", kind: "date", aliases: ["出生日期", "出生年月", "出生年月日", "生日", "birthday", "birthdate", "birth"] },
    { key: "age", label: "年龄", aliases: ["年龄", "周岁", "age"] },
    { key: "ethnicity", label: "民族", kind: "enum", mapKey: "profile.ethnicity", aliases: ["民族", "ethnicity", "nation"] },
    { key: "politicalStatus", label: "政治面貌", kind: "enum", mapKey: "profile.politicalStatus", aliases: ["政治面貌", "政治身份", "政治面目"] },
    { key: "nationality", label: "国籍", aliases: ["国籍", "nationality", "国家/地区"] },
    { key: "health", label: "健康状况", kind: "enum", mapKey: "basic.health", aliases: ["健康状况", "身体状况", "健康情况", "身体健康状况", "健康"] },
    { key: "maritalStatus", label: "婚姻状况", kind: "enum", mapKey: "basic.maritalStatus", aliases: ["婚姻状况", "婚姻状态", "婚姻情况", "婚否", "婚姻"] },
    { key: "heightCm", label: "身高(cm)", aliases: ["身高", "身高cm", "身高(cm)", "height"] },
    { key: "weightKg", label: "体重(kg)", aliases: ["体重", "体重kg", "体重(kg)", "weight"] },
    // 视力：下拉选项常写成“5.1（正常）”“4.2（500度）”，按开头的数字对应（见 value-mapper 的 basic.vision）
    { key: "visionLeft", label: "左眼裸视", mapKey: "basic.vision", aliases: ["左眼裸视", "左眼裸眼视力", "左眼裸眼", "左眼视力"] },
    { key: "visionRight", label: "右眼裸视", mapKey: "basic.vision", aliases: ["右眼裸视", "右眼裸眼视力", "右眼裸眼", "右眼视力"] },
    { key: "visionLeftCorrected", label: "左眼矫正", mapKey: "basic.vision", aliases: ["左眼矫正", "左眼矫正视力"] },
    { key: "visionRightCorrected", label: "右眼矫正", mapKey: "basic.vision", aliases: ["右眼矫正", "右眼矫正视力"] },
    { key: "idType", label: "证件类型", kind: "enum", mapKey: "identity.documentType", aliases: ["证件类型", "证件种类", "证件类别"] },
    { key: "idCard", label: "身份证号", sensitive: true, aliases: ["身份证号", "身份证号码", "证件号码", "证件号", "身份证", "idcard", "idno"] },
    { key: "phone", label: "手机号码", aliases: ["手机号码", "手机号", "手机", "联系电话", "电话号码", "电话", "移动电话", "联系方式", "mobile", "phone", "tel", "telephone"] },
    { key: "email", label: "邮箱", aliases: ["电子邮箱", "邮箱地址", "邮箱", "电子邮件", "邮件", "email", "e-mail", "mail"] },
    { key: "currentCity", label: "现居住地", location: true, mapKey: "location.currentCity", aliases: ["现居住地", "现居住城市", "现居地", "现居城市", "现所在地", "所在地", "所在城市", "当前所在地", "当前城市", "目前所在地", "居住地", "常住地", "现住址", "居住城市"] },
    { key: "nativePlace", label: "籍贯", location: true, mapKey: "location.nativePlace", aliases: ["籍贯", "祖籍"] },
    { key: "domicile", label: "户口所在地", location: true, mapKey: "location.domicile", aliases: ["户口所在地", "户籍所在地", "户籍地", "户籍", "户口", "户籍地址"] },
    { key: "birthPlace", label: "出生地", location: true, mapKey: "location.birthPlace", aliases: ["出生地", "出生地点", "生源地", "生源所在地"] },
    { key: "address", label: "通讯地址", aliases: ["通讯地址", "通信地址", "联系地址", "家庭地址", "家庭住址", "详细地址", "邮寄地址", "现住址详细地址"] },
    { key: "postalCode", label: "邮政编码", aliases: ["邮政编码", "邮编"] },
    // 紧急联系人：问的是别人的信息，但这几个字段是专门为它准备的，不受“非本人信息”规则拦截（other: true）
    { key: "emergencyContact", label: "紧急联系人", other: true, aliases: ["紧急联系人", "紧急联系人姓名"] },
    { key: "emergencyPhone", label: "紧急联系电话", other: true, aliases: ["紧急联系电话", "紧急联系人电话", "紧急联系人手机", "紧急联系人手机号", "紧急联系方式"] },
    { key: "emergencyRelation", label: "与紧急联系人关系", other: true, aliases: ["与紧急联系人关系", "紧急联系人关系"] },
    { key: "professionalTitle", label: "专业技术职称", aliases: ["专业技术职称", "专业技术资格", "技术职称", "职称"] },
    { key: "targetPosition", label: "求职意向", aliases: ["求职意向", "意向岗位", "意向职位", "期望职位", "期望岗位", "应聘职位", "应聘岗位", "目标岗位", "求职岗位"] },
    { key: "targetCity", label: "期望城市", location: true, mapKey: "location.targetCity", aliases: ["期望城市", "意向城市", "期望工作地点", "意向工作地点", "期望工作城市"] },
    { key: "highestEducation", label: "最高学历", kind: "enum", mapKey: "education.level", aliases: ["最高学历", "学历"] },
    { key: "highestDegree", label: "最高学位", kind: "enum", mapKey: "education.degree", aliases: ["最高学位", "学位"] },
    { key: "currentSchool", label: "毕业院校", aliases: ["毕业院校", "毕业学校", "最高学历毕业院校", "当前学校", "就读学校", "就读院校", "所在院校", "学校"] },
    { key: "currentMajor", label: "专业", aliases: ["所学专业", "专业", "专业名称"] },
    { key: "enrollmentDate", label: "入学时间", kind: "date", aliases: ["入学时间", "入学日期", "入学年月"] },
    { key: "graduationDate", label: "毕业时间", kind: "date", aliases: ["毕业时间", "预计毕业时间", "毕业日期", "毕业年月"] },
    { key: "graduationYear", label: "毕业届别", aliases: ["毕业届别", "届别", "毕业年份", "毕业届"] },
    { key: "englishLevel", label: "英语等级", kind: "enum", mapKey: "language.englishLevel", aliases: ["英语等级", "英语水平", "外语水平", "外语等级", "英语四六级"] },
    { key: "englishScore", label: "英语成绩", aliases: ["英语成绩", "英语分数", "六级成绩", "四六级成绩", "cet成绩", "英语等级成绩"] },
    { key: "mandarin", label: "普通话等级", aliases: ["普通话等级", "普通话水平", "普通话"] },
    { key: "languageSkills", label: "语言能力", kind: "longtext", aliases: ["语言能力", "语言技能", "外语能力"] },
    { key: "professionalSkills", label: "专业技能", kind: "longtext", aliases: ["专业技能", "技能特长", "个人技能", "掌握技能", "技能", "计算机能力", "计算机水平", "软件技能"] },
    { key: "certificates", label: "证书", kind: "longtext", aliases: ["所获证书", "技能证书", "资格证书", "证书"] },
    { key: "awardsSummary", label: "获奖情况", kind: "longtext", aliases: ["获奖情况", "获奖经历", "荣誉奖项", "奖惩情况", "所获荣誉", "获得荣誉", "荣誉"] },
    { key: "selfEvaluation", label: "自我评价", kind: "longtext", aliases: ["自我评价", "自我介绍", "个人简介", "个人优势", "自我描述", "个人评价"] },
    { key: "hobbies", label: "兴趣爱好", aliases: ["兴趣爱好", "爱好", "兴趣", "特长爱好"] }
  ],
  education: [
    { key: "school", label: "学校", aliases: ["学校名称", "学校", "院校名称", "院校", "毕业院校", "就读院校", "school", "university"] },
    { key: "college", label: "学院", aliases: ["学院", "院系", "所在院系", "所在学院", "学院名称"] },
    { key: "major", label: "专业", aliases: ["专业名称", "所学专业", "专业", "major"] },
    { key: "level", label: "学历", kind: "enum", mapKey: "education.level", aliases: ["学历", "学历层次", "教育程度", "学段", "学历类别"] },
    { key: "degree", label: "学位", kind: "enum", mapKey: "education.degree", aliases: ["学位", "学位类型"] },
    { key: "mode", label: "学习形式", kind: "enum", mapKey: "education.educationMode", aliases: ["学习形式", "培养方式", "就读形式", "是否全日制", "学历类型", "教育形式", "学习方式"] },
    // 教育经历里：网页写“开始时间”= 入学时间，写“结束时间”= 毕业时间
    { key: "startDate", label: "入学时间（开始时间）", kind: "date", aliases: ["入学时间", "入学日期", "入学年月", "就读开始时间", "在校开始时间", "教育开始时间", "学习开始时间", ...START] },
    { key: "endDate", label: "毕业时间（结束时间）", kind: "date", aliases: ["毕业时间", "毕业日期", "毕业年月", "预计毕业时间", "就读结束时间", "在校结束时间", "教育结束时间", "学习结束时间", "离校时间", ...END] },
    { key: "range", label: "就读时间", kind: "range", aliases: ["就读时间", "在校时间", "学习时间", ...RANGE] },
    { key: "gpa", label: "成绩/绩点", aliases: ["绩点", "gpa", "平均成绩", "加权平均分", "平均分", "成绩"] },
    { key: "rank", label: "排名", aliases: ["专业排名", "成绩排名", "排名"] },
    { key: "courses", label: "主修课程", kind: "longtext", aliases: ["主修课程", "主要课程", "核心课程", "所学课程"] },
    { key: "description", label: "在校情况", kind: "longtext", aliases: ["在校情况", "学业水平", "在校经历", "补充说明", "描述", "备注"] }
  ],
  internships: [
    { key: "company", label: "公司名称", aliases: ["公司名称", "公司", "单位名称", "实习单位", "实习公司", "工作单位", "企业名称", "单位", "company"] },
    { key: "position", label: "职位", aliases: ["职位名称", "职位", "岗位名称", "岗位", "职务", "实习岗位", "实习职位", "担任职务", "工作岗位", "position"] },
    { key: "department", label: "部门", aliases: ["所在部门", "部门"] },
    { key: "city", label: "工作地点", aliases: ["工作地点", "实习地点", "工作城市", "所在城市", "城市", "地点"] },
    { key: "startDate", label: "开始时间", kind: "date", aliases: ["入职时间", "实习开始时间", ...START] },
    { key: "endDate", label: "结束时间", kind: "date", aliases: ["离职时间", "实习结束时间", ...END] },
    { key: "range", label: "起止时间", kind: "range", aliases: ["实习时间", "工作时间", "任职时间", "在职时间", ...RANGE] },
    { key: "description", label: "工作内容", kind: "longtext", aliases: ["工作内容", "实习内容", "工作描述", "实习描述", "职责描述", "工作职责", "主要工作", "经历描述", "描述", "内容", "职责"] }
  ],
  projects: [
    { key: "name", label: "项目名称", aliases: ["项目名称", "项目名", "名称"] },
    { key: "role", label: "担任角色", aliases: ["担任角色", "项目角色", "角色", "担任职务", "职务", "项目职务"] },
    { key: "startDate", label: "开始时间", kind: "date", aliases: ["项目开始时间", ...START] },
    { key: "endDate", label: "结束时间", kind: "date", aliases: ["项目结束时间", ...END] },
    { key: "range", label: "项目时间", kind: "range", aliases: ["项目时间", "项目周期", ...RANGE] },
    { key: "description", label: "项目描述", kind: "longtext", aliases: ["项目描述", "项目内容", "项目介绍", "项目职责", "项目成果", "主要工作", "描述", "内容", "职责"] }
  ],
  campus: [
    { key: "organization", label: "组织名称", aliases: ["组织名称", "社团名称", "学生组织", "社团", "组织", "名称", "单位名称"] },
    { key: "position", label: "职务", aliases: ["担任职务", "职务", "职位", "角色", "担任角色"] },
    { key: "startDate", label: "开始时间", kind: "date", aliases: START },
    { key: "endDate", label: "结束时间", kind: "date", aliases: END },
    { key: "range", label: "起止时间", kind: "range", aliases: ["任职时间", ...RANGE] },
    { key: "description", label: "经历描述", kind: "longtext", aliases: ["经历描述", "工作内容", "主要工作", "描述", "内容", "职责"] }
  ],
  awards: [
    // 网页只有一个“获奖项/奖项”框时填全称（名称+等级）；名称和等级分开时分别填
    { key: "fullName", label: "获奖全称", aliases: ["获奖项", "获奖项目", "所获奖项", "获得奖项", "奖项", "奖项全称", "获奖全称", "获奖内容", "获奖名称及等级", "奖励名称及等级", "荣誉奖项", "获奖情况", "荣誉"] },
    { key: "name", label: "奖项名称", aliases: ["奖项名称", "获奖名称", "荣誉名称", "奖励名称", "竞赛名称", "比赛名称", "名称"] },
    { key: "level", label: "奖项级别", aliases: ["奖项级别", "获奖级别", "荣誉级别", "级别"] },
    { key: "result", label: "获奖等级", aliases: ["获奖等级", "奖项等级", "获奖结果", "等级", "名次"] },
    { key: "date", label: "获奖时间", kind: "date", aliases: ["获奖时间", "获奖日期", "颁发时间", "时间", "日期"] },
    { key: "issuer", label: "颁发单位", aliases: ["颁发单位", "颁发机构", "授予单位", "颁奖单位"] },
    { key: "description", label: "说明", kind: "longtext", aliases: ["获奖描述", "描述", "说明", "备注"] }
  ],
  certificates: [
    { key: "name", label: "证书名称", aliases: ["证书名称", "资格证书", "证书", "名称", "语言类型", "语种"] },
    { key: "score", label: "成绩", aliases: ["成绩", "分数", "得分"] },
    { key: "date", label: "获得时间", kind: "date", aliases: ["获得时间", "取得时间", "发证时间", "颁发时间", "时间", "日期"] },
    { key: "issuer", label: "发证机构", aliases: ["发证机构", "发证单位", "颁发机构"] }
  ]
};

// 判断一个区域属于哪类经历时用的关键词（标题或字段名里出现即加分）。
export const TYPE_HINTS = {
  basic: /基本信息|个人信息|基础信息|联系方式|个人资料|联系信息/,
  education: /教育|学历|学校|院校|就读|入学/,
  internships: /实习|工作经历|工作经验|职业经历|公司|单位/,
  projects: /项目/,
  campus: /校园|社团|学生会|学生干部|学生工作|组织经历/,
  awards: /获奖|奖项|荣誉|奖励|竞赛/,
  certificates: /证书|语言能力|外语|资格/
};

export function getFieldDef(type, key) {
  return (FIELDS[type] || []).find((def) => def.key === key) || null;
}

// 给 value-mapper / picker 用的键名。日期类键名需以 Date 或 .date 结尾，地区类以 location. 开头。
export function legacyKey(type, def) {
  if (!def) return "";
  if (def.mapKey) return def.mapKey;
  return `${type}.${def.key}`;
}
