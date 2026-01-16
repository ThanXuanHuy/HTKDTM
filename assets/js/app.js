/* ==============================
   APP.JS – CORE LOGIC (MINIMAL)
   ============================== */

// ---------- Utils ----------
function uid(){
  return "u_" + Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function getLS(key, fallback){
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function setLS(key, val){
  localStorage.setItem(key, JSON.stringify(val));
}

// ---------- Seed ----------
function seed(){
  if(getLS("seeded", false)) return;

  const users = [];

  // ===== GIÁO VIÊN DUY NHẤT (MẶC ĐỊNH) =====
  users.push({
    id: uid(),
    name: "Giáo viên",
    email: "deptrainhat2004@gmail.com",
    pass: "abc123",
    role: "teacher"
  });

  setLS("users", users);
  setLS("seeded", true);
}
function ensureSingleTeacher(){
  const users = getLS("users", []);
  const exists = users.some(u => u.role === "teacher");
  if(exists) return;

  users.push({
    id: uid(),
    name: "Giáo viên",
    email: "deptrainhat2004@gmail.com",
    pass: "abc123",
    role: "teacher"
  });

  setLS("users", users);
}

// ---------- Auth ----------
function registerStudent(name, email, pass){
  const users = getLS("users", []);

  if(users.some(u => u.email === email)){
    return { ok:false, msg:"Email đã tồn tại" };
  }

  const user = {
    id: uid(),
    name,
    email,
    pass,
    role: "student"
  };

  users.push(user);
  setLS("users", users);

  return { ok:true };
}

function login(role, email, pass){
  const users = getLS("users", []);
  const u = users.find(x => x.email === email && x.pass === pass && x.role === role);
  if(!u) return { ok:false, msg:"Sai tài khoản hoặc mật khẩu" };

  setLS("session", { userId: u.id });
  return { ok:true, user: u };
}

function currentUser(){
  const ses = getLS("session", null);
  if(!ses) return null;
  return getLS("users", []).find(u => u.id === ses.userId) || null;
}

function logout(){
  localStorage.removeItem("session");
  location.href = "index.html";
}

// ---------- Expose ----------
window.App = {
  seed,
  ensureSingleTeacher,
  registerStudent,
  login,
  currentUser,
  logout
};
