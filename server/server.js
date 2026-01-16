const express = require("express");
const cors = require("cors");
const session = require("express-session");
const fs = require("fs");
const path = require("path");
const { appendAbilityTestRow } = require("./googleSheets");

const app = express();

// ✅ Nếu bạn mở web từ http://localhost:3000 thì cors() có cũng được
// ✅ Nếu bạn mở từ Live Server (5500) thì phải cấu hình origin cụ thể
app.use(cors({
  origin: ["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5500", "http://127.0.0.1:5500", "http://127.0.0.1:8088"],
  credentials: true
}));

app.use(express.json());

// ✅ Session cookie
app.use(session({
  secret: "smart-learning-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax" }
}));

// Serve frontend (mở web luôn từ server)
const ROOT = path.join(__dirname, "..");
app.use(express.static(ROOT));

const DATA_PATH = path.join(__dirname, "data", "users.json");
const PROGRESS_PATH = path.join(__dirname, "data", "progress.json");
const COUNTER_PATH = path.join(__dirname, "data", "counter.json");
// ===== ENSURE DATA FILES EXIST (KHÔNG ĐỂ SERVER CRASH) =====
const DATA_DIR = path.join(__dirname, "data");

function ensureDataFiles(){
  if(!fs.existsSync(DATA_DIR)){
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if(!fs.existsSync(DATA_PATH)){
    fs.writeFileSync(DATA_PATH, "[]", "utf-8");
  }

  if(!fs.existsSync(PROGRESS_PATH)){
    fs.writeFileSync(
      PROGRESS_PATH,
      JSON.stringify({ students: [] }, null, 2),
      "utf-8"
    );
  }

  if(!fs.existsSync(COUNTER_PATH)){
    fs.writeFileSync(
      COUNTER_PATH,
      JSON.stringify({ student: 0 }, null, 2),
      "utf-8"
    );
  }
}

// 🚀 GỌI NGAY KHI SERVER START
ensureDataFiles();

function readCounter(){
  try { return JSON.parse(fs.readFileSync(COUNTER_PATH, "utf-8")); }
  catch { return { student: 0 }; }
}

function writeCounter(counter){
  fs.writeFileSync(COUNTER_PATH, JSON.stringify(counter, null, 2), "utf-8");
}

function generateStudentId(){
  const counter = readCounter();
  counter.student = (counter.student || 0) + 1;
  writeCounter(counter);
  return "MSV" + String(counter.student).padStart(3, "0"); // MSV001
}

function readProgress(){
  try {
    const p = JSON.parse(fs.readFileSync(PROGRESS_PATH, "utf-8"));
    if(!p || !Array.isArray(p.students)) return { students: [] };
    return p;
  } catch {
    return { students: [] };
  }
}
function writeProgress(p){
  fs.writeFileSync(PROGRESS_PATH, JSON.stringify(p, null, 2), "utf-8");
}

function readUsers() {
  const raw = fs.readFileSync(DATA_PATH, "utf-8");
  return JSON.parse(raw);
}

function writeUsers(users) {
  fs.writeFileSync(DATA_PATH, JSON.stringify(users, null, 2), "utf-8");
}

function uid(prefix="u") {
  return prefix + "_" + Math.random().toString(16).slice(2) + Date.now().toString(16);
}

// Đảm bảo luôn có GV duy nhất
function ensureSingleTeacher(users) {
  const teacherEmail = "deptrainhat200406@gmail.com";

  const keptTeacher = users.find(u => u.role === "teacher" && u.email === teacherEmail);
  const filtered = users.filter(u => u.role !== "teacher");

  filtered.unshift(keptTeacher || {
    id: "GV1",
    name: "Giáo viên",
    email: teacherEmail,
    pass: "abc123",
    role: "teacher"
  });

  return filtered;
}

function requireLogin(req, res, next){
  if(!req.session.user) return res.status(401).json({ ok:false, msg:"Chưa đăng nhập" });
  next();
}
function requireTeacher(req, res, next){
  if(!req.session.user || req.session.user.role !== "teacher"){
    return res.status(403).json({ ok:false, msg:"Không có quyền" });
  }
  next();
}
// ===== TOPICS PERSIST (topics.json) =====
const TOPICS_PATH = path.join(__dirname, "data", "topics.json");
ensureTopicsFile();

function ensureTopicsFile() {
  const dir = path.dirname(TOPICS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (!fs.existsSync(TOPICS_PATH)) {
    const seed = [
      { id:"oop",  name:"Lập trình cơ bản (OOP)", desc:"Cú pháp + tư duy OOP cơ bản.", level:"beginner" },
      { id:"web",  name:"Web cơ bản", desc:"HTML, CSS, JavaScript căn bản.", level:"beginner" },
      { id:"se",   name:"Thiết kế hệ thống", desc:"Kiến trúc và quy trình xây dựng phần mềm.", level:"basic" },
      { id:"db",   name:"Cơ sở dữ liệu", desc:"SQL, mô hình dữ liệu và truy vấn.", level:"basic" },
      { id:"data", name:"Python cho dữ liệu", desc:"Xử lý dữ liệu, thao tác pandas.", level:"intermediate" },
      { id:"viz",  name:"Trực quan hóa dữ liệu", desc:"Biểu đồ, dashboard hiển thị thông tin.", level:"intermediate" }
    ];
    fs.writeFileSync(TOPICS_PATH, JSON.stringify(seed, null, 2), "utf-8");
  }
}

function readTopics() {
  ensureTopicsFile();
  try {
    const raw = fs.readFileSync(TOPICS_PATH, "utf-8");
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function writeTopics(topics) {
  ensureTopicsFile();
  fs.writeFileSync(TOPICS_PATH, JSON.stringify(topics, null, 2), "utf-8");
}

function normalizeTopicId(id) {
  return String(id || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "");
}
// ===== Ability Question Bank (10 câu / mỗi level-track) =====
const ABILITY_BANK = {
  se: {
    beginner: [
      { id:"se_b1", text:"HTML là gì?", options:["Ngôn ngữ đánh dấu","Ngôn ngữ lập trình","Hệ điều hành","Trình duyệt"], answerIndex:0 },
      { id:"se_b2", text:"CSS dùng để làm gì?", options:["Tạo cấu trúc","Tạo style giao diện","Lưu dữ liệu","Chạy server"], answerIndex:1 },
      { id:"se_b3", text:"JavaScript chạy chủ yếu ở đâu?", options:["Trình duyệt","CPU","RAM","Router"], answerIndex:0 },
      { id:"se_b4", text:"Biến trong JS khai báo bằng?", options:["var/let/const","int","float","char"], answerIndex:0 },
      { id:"se_b5", text:"HTTP là gì?", options:["Giao thức truyền dữ liệu web","Ngôn ngữ","Database","File"], answerIndex:0 },
      { id:"se_b6", text:"API thường dùng để?", options:["Giao tiếp giữa client-server","Vẽ ảnh","Tăng RAM","Cài Windows"], answerIndex:0 },
      { id:"se_b7", text:"Git dùng để?", options:["Quản lý phiên bản code","Tạo UI","Chạy DB","Nén file"], answerIndex:0 },
      { id:"se_b8", text:"OOP là viết tắt của?", options:["Object Oriented Programming","Open Online Program","Only One Process","None"], answerIndex:0 },
      { id:"se_b9", text:"SQL dùng để?", options:["Truy vấn dữ liệu","Thiết kế UI","Chạy JS","Vẽ biểu đồ"], answerIndex:0 },
      { id:"se_b10", text:"Bug nghĩa là?", options:["Lỗi chương trình","Tính năng","Máy chủ","Thiết kế"], answerIndex:0 },
    ],
    // nếu chưa làm level khác, tạm dùng lại beginner cho khỏi lỗi
    basic: [],
    intermediate: [],
    advanced: []
  }
};

// fallback: nếu basic/intermediate/advanced rỗng => dùng beginner
function getAbilityQuestions(track, level){
  const t = ABILITY_BANK[track] || ABILITY_BANK.se;
  const arr = (t[level] && t[level].length === 10) ? t[level] : t.beginner;
  return arr.slice(0, 10);
}


// ✅ Lấy danh sách môn học (cho student-topics.html)
app.get("/api/topics", requireLogin, (req, res) => {
  if(req.session.user.role !== "student"){
    return res.status(403).json({ ok:false, msg:"Chỉ sinh viên mới dùng được" });
  }
  const topics = readTopics();
  return res.json({ ok:true, topics });
});
// ================= TEACHER TOPICS API =================

// GV xem danh sách topics
app.get("/api/teacher/topics", requireLogin, requireTeacher, (req, res) => {
  const topics = readTopics();
  return res.json({ ok: true, topics });
});

// GV thêm topic
app.post("/api/teacher/topics", requireLogin, requireTeacher, (req, res) => {
  const { id, name, desc, level } = req.body || {};

  if (!name || !String(name).trim()) {
    return res.status(400).json({ ok: false, msg: "Thiếu tên chủ đề (name)" });
  }

  const newTopic = {
    id: normalizeTopicId(id || name),
    name: String(name).trim(),
    desc: String(desc || "").trim(),
    level: level || "beginner"
  };

  if (!newTopic.id) {
    return res.status(400).json({ ok: false, msg: "Topic id không hợp lệ" });
  }

  const allowLevels = ["beginner", "basic", "intermediate", "advanced"];
  if (!allowLevels.includes(newTopic.level)) newTopic.level = "beginner";

  const topics = readTopics();
  if (topics.some(t => t.id === newTopic.id)) {
    return res.status(400).json({ ok: false, msg: "Topic id đã tồn tại" });
  }

  topics.unshift(newTopic);
  writeTopics(topics);
  return res.json({ ok: true, topic: newTopic });
});

// GV xoá topic
app.delete("/api/teacher/topics/:id", requireLogin, requireTeacher, (req, res) => {
  const id = normalizeTopicId(req.params.id);
  const topics = readTopics();
  const next = topics.filter(t => t.id !== id);

  if (next.length === topics.length) {
    return res.status(404).json({ ok: false, msg: "Không tìm thấy topic để xoá" });
  }

  writeTopics(next);
  return res.json({ ok: true });
});

// ✅ Cập nhật progress khi SV ôn tập / làm test
app.post("/api/progress/update", requireLogin, (req, res) => {
  const user = req.session.user;
  if(user.role !== "student"){
    return res.status(403).json({ ok:false, msg:"Chỉ sinh viên mới dùng được" });
  }

  const { topicId, action, score } = req.body || {};
  // action: "test" | "review"
  if(!topicId || !["test","review"].includes(action)){
    return res.status(400).json({ ok:false, msg:"Thiếu topicId hoặc action" });
  }

  const topics = readTopics();
  const topicDef = topics.find(t => t.id === topicId);
  if(!topicDef) return res.status(400).json({ ok:false, msg:"Topic không tồn tại" });

  const progress = readProgress();
  let st = progress.students.find(s => s.userId === user.id);

  if(!st){
    st = { userId: user.id, topics: [] };
    progress.students.push(st);
  }

  let t = st.topics.find(x => x.id === topicId);
  if(!t){
    t = { id: topicId, name: topicDef.name, avgScore: 0, testsDone: 0, lastActive: null };
    st.topics.push(t);
  }

  t.lastActive = new Date().toISOString();

  // ôn tập: chỉ cập nhật lastActive
  if(action === "review"){
    writeProgress(progress);
    return res.json({ ok:true, topic: t });
  }

  // làm test: cập nhật điểm
  const sc = Number(score);
  if(Number.isNaN(sc) || sc < 0 || sc > 100){
    return res.status(400).json({ ok:false, msg:"score phải là số 0..100" });
  }

  const oldTests = t.testsDone || 0;
  const oldAvg = t.avgScore || 0;
  t.avgScore = Math.round(((oldAvg * oldTests) + sc) / (oldTests + 1));
  t.testsDone = oldTests + 1;

  writeProgress(progress);
  return res.json({ ok:true, topic: t });
});

// ---------- API ----------
// Đăng ký sinh viên
app.post("/api/register-student", (req, res) => {
  const { name, email, pass } = req.body || {};
  if (!name || !email || !pass) return res.status(400).json({ ok: false, msg: "Thiếu dữ liệu" });

  let users = ensureSingleTeacher(readUsers());
  writeUsers(users); // ✅ lưu lại để chắc chắn luôn có teacher

  if (users.some(u => u.email === email)) {
    return res.json({ ok: false, msg: "Email đã tồn tại" });
  }

  const studentId = generateStudentId();
  users.push({ id: studentId, name, email, pass, role: "student" });
  writeUsers(users);
  return res.json({ ok: true, studentId });
});

// Login (student/teacher)
app.post("/api/login", (req, res) => {
  const { role, email, pass } = req.body || {};
  if (!role || !email || !pass) return res.status(400).json({ ok: false, msg: "Thiếu dữ liệu" });

  let users = ensureSingleTeacher(readUsers());
  writeUsers(users);

  const u = users.find(x => x.role === role && x.email === email && x.pass === pass);
  if (!u) return res.json({ ok: false, msg: "Sai tài khoản hoặc mật khẩu" });

  // ✅ Lưu session trên server
  req.session.user = { id: u.id, name: u.name, email: u.email, role: u.role };

  return res.json({ ok: true });
});

// ✅ Lấy user đang đăng nhập
app.get("/api/me", (req, res) => {
  if(!req.session.user) return res.json({ ok:false });
  return res.json({ ok:true, user: req.session.user });
});

// ✅ Logout
app.post("/api/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok:true }));
});
app.get("/api/ai/next-step", requireLogin, (req, res) => {
  const user = req.session.user; // {id,name,email,role}
  if(user.role !== "student"){
    return res.status(403).json({ ok:false, msg:"Chỉ sinh viên mới dùng được" });
  }

  const progress = readProgress();
  let st = progress.students.find(s => s.userId === user.id);

  // Nếu chưa có record sinh viên -> tạo record tối thiểu
  if(!st){
    st = { userId: user.id, abilityTests: [] };
    progress.students.push(st);
    writeProgress(progress);
  }
  // Chuẩn hoá abilityTests để khỏi lỗi
  if(!Array.isArray(st.abilityTests)) st.abilityTests = [];

  const tests = st.abilityTests;

  // Map tên track để hiển thị đẹp (tuỳ bạn bổ sung)
  const TRACK_NAME = {
    se: "Công nghệ phần mềm",
    web: "Web",
    oop: "OOP",
    db: "Cơ sở dữ liệu",
    data: "Dữ liệu",
    mobile: "Mobile"
  };
  const trackLabel = (t) => TRACK_NAME[t] || t;

  // 0) Chưa làm bài nào -> gợi ý làm kiểm tra năng lực
  if(tests.length === 0){
    return res.json({
      ok:true,
      suggestion: {
        title: "Làm kiểm tra năng lực (bắt đầu từ Beginner)",
        reason: "Bạn chưa có dữ liệu kiểm tra năng lực nào, hãy làm 1 bài để hệ thống hiểu trình độ.",
        actionLabel: "Kiểm tra năng lực",
        actionUrl: "student-ability-test.html"
      }
    });
  }

  // 1) Tính điểm trung bình theo track và tìm track yếu nhất
  const byTrack = new Map(); // track -> {sum, count, lastAt}
  for(const t of tests){
    const track = (t.track || "se").toString();
    const percent = Number(t.percent);
    if(Number.isNaN(percent)) continue;

    const item = byTrack.get(track) || { sum:0, count:0, lastAt: 0 };
    item.sum += percent;
    item.count += 1;

    const at = Date.parse(t.at || "") || 0;
    if(at > item.lastAt) item.lastAt = at;

    byTrack.set(track, item);
  }

  // Nếu data bẩn (không có percent hợp lệ)
  if(byTrack.size === 0){
    return res.json({
      ok:true,
      suggestion: {
        title: "Làm lại kiểm tra năng lực",
        reason: "Dữ liệu điểm hiện tại không hợp lệ, hãy làm 1 bài để cập nhật điểm.",
        actionLabel: "Kiểm tra năng lực",
        actionUrl: "student-ability-test.html"
      }
    });
  }

  // Track yếu nhất = avg thấp nhất
  let weakestTrack = null;
  let weakestAvg = Infinity;

  for(const [track, stat] of byTrack.entries()){
    const avg = stat.sum / stat.count;
    if(avg < weakestAvg){
      weakestAvg = avg;
      weakestTrack = track;
    }
  }

  // 2) Lấy bài gần nhất để quyết định “tăng level” hay “ôn lại”
  const latest = [...tests].sort((a,b)=> (Date.parse(b.at||"")||0) - (Date.parse(a.at||"")||0))[0];
  const latestPercent = Number(latest.percent);
  const latestTrack = (latest.track || "se").toString();
  const latestLevel = (latest.level || "beginner").toString();

  // rule gợi ý level tiếp theo (đơn giản)
  function nextLevel(level){
    const order = ["beginner","basic","intermediate","advanced"];
    const i = order.indexOf(level);
    return order[Math.min(i+1, order.length-1)];
  }
  function prevLevel(level){
    const order = ["beginner","basic","intermediate","advanced"];
    const i = order.indexOf(level);
    return order[Math.max(i-1, 0)];
  }

  // 3) Luật gợi ý
  // - Nếu bài gần nhất < 50%: làm lại level thấp hơn / hoặc ôn lại
  if(!Number.isNaN(latestPercent) && latestPercent < 50){
    const lv = prevLevel(latestLevel);
    return res.json({
      ok:true,
      suggestion: {
        title: `Ôn lại ${trackLabel(latestTrack)} (${lv})`,
        reason: `Bài gần nhất bạn đạt ${latestPercent}%. Nên củng cố nền tảng trước khi lên mức cao hơn.`,
        actionLabel: "Làm lại kiểm tra",
        actionUrl: `student-ability-test.html?track=${encodeURIComponent(latestTrack)}&level=${encodeURIComponent(lv)}`
      }
    });
  }

  // - Nếu bài gần nhất >= 80%: thử level cao hơn cùng track
  if(!Number.isNaN(latestPercent) && latestPercent >= 80){
    const lv = nextLevel(latestLevel);
    return res.json({
      ok:true,
      suggestion: {
        title: `Thử thách level cao hơn: ${trackLabel(latestTrack)} (${lv})`,
        reason: `Bài gần nhất bạn đạt ${latestPercent}%. Có thể nâng độ khó để tiến bộ nhanh.`,
        actionLabel: "Làm bài nâng cao",
        actionUrl: `student-ability-test.html?track=${encodeURIComponent(latestTrack)}&level=${encodeURIComponent(lv)}`
      }
    });
  }

  // - Còn lại: tập trung track yếu nhất theo trung bình
  const avg = Math.round(weakestAvg);
  return res.json({
    ok:true,
    suggestion: {
      title: `Tập trung cải thiện: ${trackLabel(weakestTrack)}`,
      reason: `Điểm trung bình theo track thấp nhất hiện tại là ~${avg}%. Hãy làm thêm bài để cải thiện.`,
      actionLabel: "Làm kiểm tra",
      actionUrl: `student-ability-test.html?track=${encodeURIComponent(weakestTrack)}&level=beginner`
    }
  });
});
// ===== Ability APIs =====

// Lấy 10 câu theo track + level
app.get("/api/ability/questions", requireLogin, (req, res) => {
  const user = req.session.user;
  if(user.role !== "student"){
    return res.status(403).json({ ok:false, msg:"Chỉ sinh viên mới dùng được" });
  }

  const track = (req.query.track || "se").toString();
  const level = (req.query.level || "beginner").toString();

  const questions = getAbilityQuestions(track, level).map(q => ({
    id: q.id,
    text: q.text,
    options: q.options
    // ✅ không trả answerIndex về client
  }));

  return res.json({ ok:true, questions });
});

// Nộp bài: chấm điểm 10 câu, mỗi câu đúng = 1 điểm, lưu progress.json
app.post("/api/ability/submit", requireLogin, async (req, res) => {
  const user = req.session.user;
  if(user.role !== "student"){
    return res.status(403).json({ ok:false, msg:"Chỉ sinh viên mới dùng được" });
  }

  const { track, level, answers } = req.body || {};
  if(!track || !level || !answers || typeof answers !== "object"){
    return res.status(400).json({ ok:false, msg:"Thiếu track/level/answers" });
  }

  const bank = getAbilityQuestions(track, level);
  if(bank.length !== 10){
    return res.status(500).json({ ok:false, msg:"Ngân hàng câu hỏi chưa đủ 10 câu" });
  }

  // chấm điểm: đúng 1 điểm / câu
  let score = 0;
  for(const q of bank){
    const chosen = answers[q.id];
    if(Number(chosen) === Number(q.answerIndex)) score += 1;
  }

  // lưu progress
  const progress = readProgress();
  let st = progress.students.find(s => s.userId === user.id);
  if(!st){
    st = { userId: user.id, abilityTests: [] };
    progress.students.push(st);
  }
  if(!Array.isArray(st.abilityTests)) st.abilityTests = [];

  st.abilityTests.push({
    at: new Date().toISOString(),
    track,
    level,
    score,         // 0..10
    total: 10,
    percent: Math.round((score/10)*100)
  });
  // ===== tạo dữ liệu review (đúng/sai + đáp án đúng) =====
  const review = bank.map(q => {
    const chosen = answers[q.id];
    const correct = q.answerIndex;

    return {
      id: q.id,
      chosenIndex: (chosen === undefined || chosen === null) ? null : Number(chosen),
      correctIndex: Number(correct),
      isCorrect: Number(chosen) === Number(correct)
    };
  });

  writeProgress(progress);
  // ✅ Ghi thêm 1 dòng lên Google Sheet
  try {
    await appendAbilityTestRow([
      new Date().toISOString(),         // at
      user.id,                          // student_id (MSV001)
      track,                            // track
      level,                            // level
      score,                            // score
      10,                               // total
      Math.round((score / 10) * 100),   // percent
    ]);
  } catch (e) {
    console.error("Append Google Sheet failed:", e.message);
    // Không return lỗi để tránh làm hỏng flow nộp bài
  }
  return res.json({
    ok: true,
    score,
    total: 10,
    percent: Math.round((score/10) * 100),
    review
  });
});

// Lấy danh sách sinh viên (dành cho GV)
app.get("/api/students", requireTeacher, (req, res) => {
  let users = ensureSingleTeacher(readUsers());
  writeUsers(users);
  const students = users
    .filter(u => u.role === "student")
    .map(u => ({ id: u.id, name: u.name, email: u.email }));
  return res.json({ ok: true, students });
});

// Xoá sinh viên theo id (GV)
app.delete("/api/students/:id", requireTeacher, (req, res) => {
  const id = req.params.id;
  let users = ensureSingleTeacher(readUsers());

  const before = users.length;
  users = users.filter(u => !(u.role === "student" && u.id === id));
  if (users.length === before) return res.json({ ok: false, msg: "Không tìm thấy sinh viên" });

  writeUsers(users);
  return res.json({ ok: true });
});
// ===== Student Analytics: CHỈ DỰA VÀO abilityTests =====
app.get("/api/student/analytics", requireLogin, (req, res) => {
  const user = req.session.user;
  if (user.role !== "student") {
    return res.status(403).json({ ok:false });
  }

  const progress = readProgress();
  const st =
    progress.students.find(s => s.userId === user.id) ||
    { userId: user.id, abilityTests: [] };

  const tests = Array.isArray(st.abilityTests) ? st.abilityTests : [];

  // ===== điểm năng lực TB =====
  const avgPercent = tests.length
    ? tests.reduce((s,t)=>s+(t.percent||0),0)/tests.length
    : 0;
  const abilityAvg10 = Math.round((avgPercent/10)*100)/100;

  // ===== bài mới nhất =====
  const latest = [...tests].sort(
    (a,b)=>new Date(b.at)-new Date(a.at)
  )[0];

  const latestScore10 = latest ? latest.score : 0;
  const level = latest?.level || "beginner";
  const track = latest?.track || "se";

  // ===== điểm tổng hợp =====
  const overall10 = Math.round(
    (abilityAvg10*0.7 + latestScore10*0.3)*100
  )/100;

  // ===== tần suất học =====
  const days = new Set();
  const now = Date.now();
  for(const t of tests){
    const ts = new Date(t.at).getTime();
    if(now-ts <= 7*24*60*60*1000){
      days.add(new Date(ts).toISOString().slice(0,10));
    }
  }

  // ===== mảng yếu nhất =====
  // ===== mảng yếu nhất =====
  let weakestTrack = null;
  if (tests.length) {
    const map = {}; // track -> {sum, count}
    for (const t of tests) {
      const tr = t.track || "se";       // tránh undefined
      const p  = Number(t.percent) || 0;

      map[tr] ??= { sum: 0, count: 0 };
      map[tr].sum += p;
      map[tr].count += 1;
    }
    weakestTrack = Object.entries(map)
      .map(([track, v]) => ({ track, avg: v.sum / v.count }))
      .sort((a, b) => a.avg - b.avg)[0];
  }
  res.json({
    ok:true,
    user,
    analytics:{
      abilityAvg10,
      latestScore10,
      overall10,
      level,
      track,
      activeDaysLast7: days.size,
      weakestTrack
    }
  });
});
// Mở index
app.get("/", (req, res) => res.sendFile(path.join(ROOT, "index.html")));

const PORT = 3000;
app.listen(PORT, () => {
  console.log("Server running at http://localhost:" + PORT);
});
