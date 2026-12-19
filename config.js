/* ============================================================
 * config.js —— 唯一需要你自己改的文件
 *   Project URL: Project Settings -> Data API / API -> Project URL
 *   Publishable key: Project Settings -> API Keys -> Publishable key (sb_publishable_...)
 *   切勿填写 sb_secret_ 开头的密钥。
 * ============================================================ */
const SUPABASE_URL = "https://staff-supabase-proxy.3985435379.workers.dev/";
const SUPABASE_KEY = "sb_publishable_7Yp_AbpYwotQI1rmAGdiuQ_gLUFaLWZ";
const APP_NAME = "杏柒工作系统";

// 登录用的 Edge Function 地址（自建登录，返回身份 token）
const FN_LOGIN = SUPABASE_URL + "/functions/v1/login";

// Supabase 客户端（全局唯一）
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// 文案映射
const ROLE_CN = {admin:"管理员", manager:"主管", employee:"员工"};
const EMP_CN  = {active:"在职", probation:"试用期", on_leave:"休假", resigned:"离职"};
const ATT_CN  = {present:"正常", late:"迟到", early:"早退", absent:"缺勤", leave:"请假", overtime:"加班"};
const GENDER_CN = {male:"男", female:"女", other:"其他"};
