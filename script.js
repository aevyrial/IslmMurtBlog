const DBKEY = "db";
const TOKKEY = "token";
const MINPASS = 6;
const PAGESIZE = 5;

var view = "feed";
var q = "";
var page = 1;
var editId = null;
var profileId = null;

function $(s) { return document.querySelector(s); }

function ce(tag, cls) {
  var el = document.createElement(tag);
  if (cls) el.className = cls;
  return el;
}

function clearEl(el) {
  while (el && el.firstChild) el.removeChild(el.firstChild);
}

function nowISO() {
  return new Date().toISOString();
}

function dtRu(iso) {
  return new Date(iso).toLocaleString("ru-RU", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function id(prefix) {
  return prefix + "_" + Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function getDB() {
  var raw = localStorage.getItem(DBKEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function saveDB(db) {
  db.meta.updatedAt = nowISO();
  localStorage.setItem(DBKEY, JSON.stringify(db));
}

function initDB() {
  if (getDB()) return;
  var t = nowISO();
  saveDB({
    meta: { version: 1, createdAt: t, updatedAt: t },
    users: [],
    sessions: [],
    posts: [],
    ratings: [],
    comments: []
  });
}

function makeIni(name) {
  if (!name) return "U";
  name = String(name).trim();
  if (!name) return "U";
  return name[0].toUpperCase();
}

/* ВАЖНО: было сломано, потому что genAvatar не существовал */
function genAvatar(name) {
  return {
    type: "gen",
    ini: makeIni(name),
    c: "#7c3aed"
  };
}

function setAvatar(el, av, fallback) {
  if (!el) return;
  fallback = fallback || "?";

  el.innerHTML = "";
  el.style.background = "";

  if (av && av.type === "img" && av.dataUrl) {
    el.style.background = "#ddd";
    var img = document.createElement("img");
    img.className = "avaImg";
    img.src = av.dataUrl;
    img.alt = "avatar";
    el.appendChild(img);
    return;
  }

  var ini = (av && av.ini) ? av.ini : fallback;
  var c = (av && av.c) ? av.c : "#7c3aed";
  el.style.background = c;
  el.textContent = ini;
}

function avatarEl(av, fallback) {
  fallback = fallback || "?";
  var a = ce("div", "ava");

  if (av && av.type === "img" && av.dataUrl) {
    var img = document.createElement("img");
    img.className = "avaImg";
    img.src = av.dataUrl;
    img.alt = "avatar";
    a.appendChild(img);
    return a;
  }

  a.style.background = (av && av.c) ? av.c : "#7c3aed";
  a.textContent = (av && av.ini) ? av.ini : fallback;
  return a;
}

function fileToDataUrl(file) {
  return new Promise(function (res, rej) {
    var r = new FileReader();
    r.onload = function () { res(r.result); };
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function getToken() { return localStorage.getItem(TOKKEY); }
function setToken(t) { t ? localStorage.setItem(TOKKEY, t) : localStorage.removeItem(TOKKEY); }

function currentUser() {
  var tok = getToken();
  if (!tok) return null;

  var db = getDB();
  if (!db) return null;

  var sess = null;
  for (var i = 0; i < db.sessions.length; i++) {
    if (db.sessions[i].token === tok) { sess = db.sessions[i]; break; }
  }
  if (!sess) return null;

  for (var j = 0; j < db.users.length; j++) {
    if (db.users[j].id === sess.userId) return db.users[j];
  }
  return null;
}

function openModal(mode) {
  setAuthMode(mode || "login");
  var m = $("#modal");
  if (m) {
    m.classList.remove("hidden");
    m.setAttribute("aria-hidden", "false");
  }
}

function closeModal() {
  var modal = $("#modal");
  if (modal) {
    modal.classList.add("hidden");
    modal.setAttribute("aria-hidden", "true");
  }
  var loginErr = $("#loginErr");
  if (loginErr) loginErr.textContent = "";
  var regErr = $("#regErr");
  if (regErr) regErr.textContent = "";
}

function setAuthMode(mode) {
  var loginPage = $("#modalLoginPage");
  var regPage = $("#modalRegPage");
  var title = $("#modalTitle");
  var sub = $("#modalSub");

  if (mode === "login") {
    if (loginPage) loginPage.classList.remove("hidden");
    if (regPage) regPage.classList.add("hidden");
    if (title) title.textContent = "Вход";
    if (sub) sub.textContent = "Чтобы взаимодействовать - нужно войти";
  } else {
    if (loginPage) loginPage.classList.add("hidden");
    if (regPage) regPage.classList.remove("hidden");
    if (title) title.textContent = "Регистрация";
  }
}

function needAuth(text) {
  if (currentUser()) return true;
  alert((text || "Нужно войти") + ".");
  openModal("login");
  return false;
}

function clearLoginForm() {
  var a = $("#loginName");
  var b = $("#loginPass");
  var e = $("#loginErr");
  if (a) a.value = "";
  if (b) b.value = "";
  if (e) e.textContent = "";
}

function clearRegForm() {
  var n = $("#regName");
  var p = $("#regPass");
  var e = $("#regErr");
  var f = $("#regAva");
  var prev = $("#regAvaPreview");

  if (n) n.value = "";
  if (p) p.value = "";
  if (e) e.textContent = "";
  if (f) f.value = "";

  if (prev) setAvatar(prev, genAvatar("?"), "?");
}

/* логин: хранится пароль как есть (упрощенно) */
function login(name, pass) {
  var db = getDB();
  if (!db) return "Нет базы.";

  var u = null;

  name = (name || "").trim().toLowerCase();
  for (var i = 0; i < db.users.length; i++) {
    if ((db.users[i].name || "").toLowerCase() === name) {
      u = db.users[i];
      break;
    }
  }

  if (!u) return "Пользователь не найден.";
  if ((u.pass || "") !== (pass || "")) return "Неверный пароль.";

  var token = "s_" + id("t");
  db.sessions.unshift({
    token: token,
    userId: u.id,
    createdAt: nowISO(),
    expiresAt: null
  });

  saveDB(db);
  setToken(token);
  return null;
}

function register(name, pass, avatarObj) {
  name = (name || "").trim();
  pass = pass || "";

  if (name.length < 2) return "Имя слишком короткое.";
  if (pass.length < MINPASS) return "Пароль меньше 6 символов.";

  var db = getDB();
  if (!db) return "Нет базы.";

  var lower = name.toLowerCase();
  for (var i = 0; i < db.users.length; i++) {
    if ((db.users[i].name || "").toLowerCase() === lower) return "Имя занято.";
  }

  var user = {
    id: "u_" + id("u"),
    name: name,
    pass: pass,
    avatar: avatarObj || genAvatar(name),
    createdAt: nowISO(),
    role: "user"
  };

  db.users.unshift(user);

  var token = "s_" + id("t");
  db.sessions.unshift({ token: token, userId: user.id, createdAt: nowISO(), expiresAt: null });
  saveDB(db);
  setToken(token);

  return null;
}

function logout() {
  var tok = getToken();
  var db = getDB();

  if (tok && db) {
    var next = [];
    for (var i = 0; i < db.sessions.length; i++) {
      if (db.sessions[i].token !== tok) next.push(db.sessions[i]);
    }
    db.sessions = next;
    saveDB(db);
  }

  setToken(null);
  editId = null;
  profileId = null;

  alert("Вы вышли");
  renderHeader();
  setView("feed");
}

function setView(v) {
  view = v;

  var feed = $("#feedView");
  var editor = $("#editorView");
  var profile = $("#profileView");

  if (feed) feed.classList.add("hidden");
  if (editor) editor.classList.add("hidden");
  if (profile) profile.classList.add("hidden");

  if (v === "feed") {
    if (feed) feed.classList.remove("hidden");
    renderFeed();
  }
  if (v === "editor") {
    if (editor) editor.classList.remove("hidden");
    renderEditor();
  }
  if (v === "profile") {
    if (profile) profile.classList.remove("hidden");
    renderProfile();
  }
}

function renderHeader() {
  var u = currentUser();
  var box = $("#me");
  if (!box) return;

  clearEl(box);

  if (!u) {
    var b1 = ce("span", "badge muted");
    b1.textContent = "Гость";
    box.appendChild(b1);

    var btn = ce("button", "ghost");
    btn.id = "authBtn";
    btn.textContent = "Войти / Регистрация";
    btn.onclick = function () { openModal("login"); };
    box.appendChild(btn);
    return;
  }

  box.appendChild(avatarEl(u.avatar, (u.name || "?")[0]));

  var name = ce("div");
  name.style.fontWeight = "900";
  name.textContent = u.name;
  box.appendChild(name);

  var out = ce("button", "ghost");
  out.id = "outBtn";
  out.textContent = "Выйти";
  out.onclick = logout;
  box.appendChild(out);
}

function updateSearchHints() {
  var db = getDB();
  var list = $("#postHints");
  if (!list || !db) return;

  clearEl(list);

  var count = 0;
  for (var i = 0; i < db.posts.length; i++) {
    if (count >= 30) break;

    var p = db.posts[i];
    if (p.isDeleted) continue;

    var t = p.title;
    if (!t) continue;

    var opt = document.createElement("option");
    opt.value = t;
    list.appendChild(opt);

    count++;
  }
}

function getAuthor(db, userId) {
  for (var i = 0; i < db.users.length; i++) {
    if (db.users[i].id === userId) return db.users[i];
  }
  return { id: "?", name: "Неизвестно", avatar: genAvatar("?") };
}

function getPostScore(db, postId) {
  var s = 0;
  for (var i = 0; i < db.ratings.length; i++) {
    var r = db.ratings[i];
    if (r.postId === postId) {
      if (r.value === 1) s = s + 1;
      else if (r.value === -1) s = s - 1;
    }
  }
  return s;
}

function getMyVote(db, postId, userId) {
  for (var i = 0; i < db.ratings.length; i++) {
    var r = db.ratings[i];
    if (r.postId === postId && r.userId === userId) {
      if (r.value === 1) return 1;
      if (r.value === -1) return -1;
      return 0;
    }
  }
  return 0;
}

function getCommentsCount(db, postId) {
  var n = 0;
  for (var i = 0; i < db.comments.length; i++) {
    var c = db.comments[i];
    if (c.postId === postId && !c.isDeleted) n++;
  }
  return n;
}

function renderFeed() {
  renderHeader();

  var db = getDB();
  var u = currentUser();
  if (!db) return;

  var all = [];
  var i = 0;
  while (i < db.posts.length) {
    if (!db.posts[i].isDeleted) {
      all.push(db.posts[i]);
    }
    i++;
  }

  var filtered = all;
  if (q && q.trim() !== "") {
    filtered = [];
    var qq = q.toLowerCase();

    var j = 0;
    while (j < all.length) {
      var title = all[j].title || "";
      title = title.toLowerCase();
      if (title.indexOf(qq) !== -1) filtered.push(all[j]);
      j++;
    }
  }

  var total = filtered.length;
  var pages = 1;

  if (total <= 0) {
    pages = 1;
  } else {
    pages = (total / PAGESIZE) | 0;
    if ((total % PAGESIZE) !== 0) pages = pages + 1;
    if (pages < 1) pages = 1;
  }

  if (page > pages) page = pages;
  if (page < 1) page = 1;

  var start = (page - 1) * PAGESIZE;
  var end = start + PAGESIZE;

  var slice = [];
  var k = start;
  while (k < filtered.length && k < end) {
    slice.push(filtered[k]);
    k++;
  }

  var feedInfo = $("#feedInfo");
  if (feedInfo) {
    if (q && q.trim() !== "") feedInfo.textContent = "Найдено: " + filtered.length;
    else feedInfo.textContent = "Всего статей: " + all.length;
  }

  var pageNum = $("#pageNum");
  if (pageNum) pageNum.textContent = "" + page;

  var prevBtn = $("#prevBtn");
  var nextBtn = $("#nextBtn");
  if (prevBtn) prevBtn.disabled = (page <= 1);
  if (nextBtn) nextBtn.disabled = (page >= pages);

  var postsBox = $("#posts");
  if (!postsBox) return;
  clearEl(postsBox);

  if (slice.length === 0) {
    var card = ce("div", "card");
    var m = ce("div", "muted");
    if (u) m.textContent = "Пока нет статей. Создай первую.";
    else m.textContent = "Пока нет статей. Войди, чтобы создать первую статью.";
    card.appendChild(m);
    postsBox.appendChild(card);

    updateSearchHints();
    return;
  }

  var n = 0;
  while (n < slice.length) {
    postsBox.appendChild(renderPost(db, slice[n], u));
    n++;
  }

  updateSearchHints();
}

function renderPost(db, p, u) {
  var a = getAuthor(db, p.authorId);
  var score = getPostScore(db, p.id);

  var myvote = 0;
  if (u) myvote = getMyVote(db, p.id, u.id);

  var mine = false;
  if (u && p.authorId === u.id) mine = true;

  var cc = getCommentsCount(db, p.id);

  var card = ce("div", "card");
  card.id = "post_" + p.id;

  var head = ce("div", "head");
  card.appendChild(head);

  var left = ce("div");
  head.appendChild(left);

  var h3 = ce("h3");
  h3.textContent = p.title || "";
  left.appendChild(h3);

  var meta = ce("div", "post__meta muted small");
  left.appendChild(meta);

  meta.appendChild(avatarEl(a.avatar, (a.name || "?")[0]));

  var authorBtn = ce("button", "linkBtn");
  authorBtn.textContent = a.name || "Неизвестно";
  authorBtn.onclick = function () { openProfile(p.authorId); };
  meta.appendChild(authorBtn);

  var created = ce("span");
  created.textContent = "• " + dtRu(p.createdAt);
  meta.appendChild(created);

  if (p.updatedAt) {
    var upd = ce("span");
    upd.textContent = "• обновлено " + dtRu(p.updatedAt);
    meta.appendChild(upd);
  }

  var right = ce("span", "badge");
  right.innerHTML = "Рейтинг: <b>" + score + "</b>";
  head.appendChild(right);

  var body = ce("div", "post__body");
  body.textContent = p.body || "";
  card.appendChild(body);

  var actions = ce("div", "post__actions");
  card.appendChild(actions);

  var up = ce("button", "");
  up.textContent = "▲";
  if (myvote !== 1) up.className = "ghost";
  up.onclick = function () {
    if (needAuth("Чтобы поставить лайк")) vote(p.id, 1);
  };
  actions.appendChild(up);

  var dn = ce("button", "");
  dn.textContent = "▼";
  if (myvote !== -1) dn.className = "ghost";
  dn.onclick = function () {
    if (needAuth("Чтобы поставить дизлайк")) vote(p.id, -1);
  };
  actions.appendChild(dn);

  if (mine) {
    var e = ce("button", "ghost");
    e.textContent = "Редактировать";
    e.onclick = function () { editId = p.id; setView("editor"); };
    actions.appendChild(e);

    var d = ce("button", "ghost");
    d.textContent = "Удалить";
    d.onclick = function () { deletePost(p.id); };
    actions.appendChild(d);
  }

  if (!u) {
    var info = ce("span", "badge");
    info.textContent = "Войдите, чтобы оценивать и комментировать";
    actions.appendChild(info);
  }

  var cbadge = ce("span", "badge");
  cbadge.textContent = "Комментариев: " + cc;
  actions.appendChild(cbadge);

  var comments = ce("div", "comments");
  card.appendChild(comments);

  var row = ce("div", "row");
  comments.appendChild(row);

  var ta = document.createElement("textarea");
  ta.id = "ct_" + p.id;
  ta.rows = 2;
  ta.placeholder = u ? "Комментарий…" : "Войдите, чтобы комментировать";
  ta.onfocus = function () {
    if (!currentUser()) {
      alert("Чтобы комментировать — нужно войти.");
      openModal("login");
      ta.blur();
    }
  };
  row.appendChild(ta);

  var send = ce("button");
  send.textContent = "Отправить";
  send.onclick = function () {
    if (needAuth("Чтобы комментировать")) addComment(p.id, null);
  };
  row.appendChild(send);

  comments.appendChild(renderCommentsTree(db, p.id, null, 0));

  return card;
}

function renderCommentsTree(db, postId, parentId, depth) {
  var wrap = ce("div");
  var list = [];

  for (var i = 0; i < db.comments.length; i++) {
    var c = db.comments[i];

    if (c.isDeleted) continue;
    if (c.postId !== postId) continue;

    var cParent = c.parentId;
    if (!cParent) cParent = null;

    var need = parentId;
    if (!need) need = null;

    if (cParent === need) list.push(c);
  }

  list.sort(function (a, b) {
    return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
  });

  if (list.length === 0) {
    if (parentId === null) {
      var empty = ce("div", "muted small");
      empty.style.marginTop = "10px";
      empty.textContent = "Пока пусто.";
      wrap.appendChild(empty);
    }
    return wrap;
  }

  for (var j = 0; j < list.length; j++) {
    wrap.appendChild(renderOneComment(db, postId, list[j], depth));
  }

  return wrap;
}

function renderOneComment(db, postId, c, depth) {
  var a = getAuthor(db, c.authorId);

  var item = ce("div", "citem" + (depth ? " indent" : ""));
  item.appendChild(avatarEl(a.avatar, (a.name || "?")[0]));

  var box = ce("div", "cbox");

  var top = ce("div", "muted small");
  var abtn = ce("button", "linkBtn");
  abtn.textContent = a.name || "Неизвестно";
  abtn.onclick = function () { openProfile(c.authorId); };
  top.appendChild(abtn);

  var ts = ce("span");
  ts.textContent = " • " + dtRu(c.createdAt);
  top.appendChild(ts);

  var text = ce("div", "ctext");
  text.textContent = c.text || "";

  var rep = ce("button", "ghost");
  rep.textContent = "Ответить";

  var replyWrap = ce("div", "row hidden");
  replyWrap.id = "rw_" + c.id;

  var rt = document.createElement("textarea");
  rt.id = "rt_" + c.id;
  rt.rows = 2;
  rt.placeholder = "Ответ…";

  var ok = ce("button");
  ok.textContent = "Ок";

  rep.onclick = function () {
    if (!needAuth("Чтобы ответить")) return;
    replyWrap.classList.toggle("hidden");
  };

  ok.onclick = function () {
    if (!needAuth("Чтобы ответить")) return;
    addComment(postId, c.id);
  };

  replyWrap.appendChild(rt);
  replyWrap.appendChild(ok);

  box.appendChild(top);
  box.appendChild(text);
  box.appendChild(rep);
  box.appendChild(replyWrap);

  box.appendChild(renderCommentsTree(db, postId, c.id, depth + 1));

  item.appendChild(box);
  return item;
}

function vote(postId, dir) {
  var u = currentUser();
  if (!u) return;

  var db = getDB();
  if (!db) return;

  var r = null;
  for (var i = 0; i < db.ratings.length; i++) {
    if (db.ratings[i].postId === postId && db.ratings[i].userId === u.id) {
      r = db.ratings[i];
      break;
    }
  }

  if (!r) {
    db.ratings.push({ postId: postId, userId: u.id, value: dir });
  } else {
    if (r.value === dir) r.value = 0;
    else r.value = dir;
  }

  var cleaned = [];
  for (var k = 0; k < db.ratings.length; k++) {
    if ((db.ratings[k].value || 0) !== 0) cleaned.push(db.ratings[k]);
  }
  db.ratings = cleaned;

  saveDB(db);
  renderFeed();
}

function addComment(postId, parentId) {
  var u = currentUser();
  if (!u) return;

  var db = getDB();
  if (!db) return;

  var post = null;
  for (var i = 0; i < db.posts.length; i++) {
    if (db.posts[i].id === postId && !db.posts[i].isDeleted) { post = db.posts[i]; break; }
  }
  if (!post) return;

  var text = "";
  if (parentId) text = ($("#rt_" + parentId).value || "").trim();
  else text = ($("#ct_" + postId).value || "").trim();

  if (!text || text.length < 2) {
    alert("Слишком короткий текст");
    return;
  }

  db.comments.push({
    id: "c_" + id("c"),
    postId: postId,
    parentId: parentId,
    authorId: u.id,
    text: text,
    createdAt: nowISO(),
    updatedAt: null,
    isDeleted: false
  });

  saveDB(db);
  renderFeed();
}

function renderEditor() {
  var pe = $("#postErr");
  if (pe) pe.textContent = "";

  if (!needAuth("Чтобы писать статьи")) { setView("feed"); return; }

  var db = getDB();
  var u = currentUser();
  if (!db || !u) return;

  var p = null;
  if (editId) {
    for (var i = 0; i < db.posts.length; i++) {
      if (db.posts[i].id === editId && !db.posts[i].isDeleted) { p = db.posts[i]; break; }
    }
  }

  var et = $("#editTitle");
  if (et) et.textContent = p ? "Редактирование" : "Новая статья";

  var pt = $("#postTitle");
  var pb = $("#postBody");

  if (pt) pt.value = p ? (p.title || "") : "";
  if (pb) pb.value = p ? (p.body || "") : "";
}

function savePost() {
  if (!needAuth("Чтобы сохранить статью")) return;

  var titleEl = $("#postTitle");
  var bodyEl = $("#postBody");
  var errEl = $("#postErr");

  var title = titleEl ? titleEl.value.trim() : "";
  var body = bodyEl ? bodyEl.value.trim() : "";

  if (title.length < 4) { if (errEl) errEl.textContent = "Заголовок слишком короткий."; return; }
  if (body.length < 10) { if (errEl) errEl.textContent = "Текст слишком короткий."; return; }

  var db = getDB();
  var u = currentUser();
  var t = nowISO();

  if (!db || !u) return;

  if (editId) {
    var p = null;
    for (var i = 0; i < db.posts.length; i++) {
      if (db.posts[i].id === editId && !db.posts[i].isDeleted) { p = db.posts[i]; break; }
    }
    if (!p) { if (errEl) errEl.textContent = "Статья не найдена."; return; }
    if (p.authorId !== u.id) { if (errEl) errEl.textContent = "Нельзя редактировать чужую статью."; return; }

    p.title = title;
    p.body = body;
    p.updatedAt = t;
    alert("Сохранено");
  } else {
    db.posts.unshift({
      id: "p_" + id("p"),
      title: title,
      body: body,
      authorId: u.id,
      createdAt: t,
      updatedAt: null,
      isDeleted: false
    });
    alert("Опубликовано");
  }

  saveDB(db);
  editId = null;
  setView("feed");
}

function deletePost(postId) {
  if (!needAuth("Чтобы удалить статью")) return;

  var db = getDB();
  var u = currentUser();
  if (!db || !u) return;

  var p = null;
  for (var i = 0; i < db.posts.length; i++) {
    if (db.posts[i].id === postId && !db.posts[i].isDeleted) { p = db.posts[i]; break; }
  }

  if (!p) { alert("Статья не найдена"); return; }
  if (p.authorId !== u.id) { alert("Нельзя удалить чужую статью"); return; }
  if (!confirm("Удалить статью?")) return;

  p.isDeleted = true;

  for (var j = 0; j < db.comments.length; j++) {
    if (db.comments[j].postId === postId) db.comments[j].isDeleted = true;
  }

  var nr = [];
  for (var k = 0; k < db.ratings.length; k++) {
    if (db.ratings[k].postId !== postId) nr.push(db.ratings[k]);
  }
  db.ratings = nr;

  saveDB(db);
  alert("Удалено");
  renderFeed();
}

function openProfile(userId) {
  profileId = userId;
  setView("profile");
}

function renderProfile() {
  var db = getDB();
  if (!db) return;

  var u = null;
  for (var i = 0; i < db.users.length; i++) {
    if (db.users[i].id === profileId) { u = db.users[i]; break; }
  }
  if (!u) { alert("Пользователь не найден"); setView("feed"); return; }

  setAvatar($("#profileAva"), u.avatar, (u.name || "?")[0]);
  var pn = $("#profileName");
  if (pn) pn.textContent = u.name;
  var ps = $("#profileSub");
  if (ps) ps.textContent = "";

  var likes = 0;
  for (var j = 0; j < db.ratings.length; j++) {
    if (db.ratings[j].userId === u.id && db.ratings[j].value === 1) likes++;
  }

  var posts = [];
  for (var k = 0; k < db.posts.length; k++) {
    if (!db.posts[k].isDeleted && db.posts[k].authorId === u.id) posts.push(db.posts[k]);
  }

  var comms = 0;
  for (var m = 0; m < db.comments.length; m++) {
    if (!db.comments[m].isDeleted && db.comments[m].authorId === u.id) comms++;
  }

  var stLikes = $("#stLikes");
  var stPosts = $("#stPosts");
  var stComments = $("#stComments");
  if (stLikes) stLikes.textContent = String(likes);
  if (stPosts) stPosts.textContent = String(posts.length);
  if (stComments) stComments.textContent = String(comms);

  var box = $("#profilePosts");
  if (!box) return;

  clearEl(box);

  if (!posts.length) {
    var empty = ce("div", "muted");
    empty.textContent = "У пользователя пока нет статей.";
    box.appendChild(empty);
    return;
  }

  for (var n = 0; n < posts.length; n++) {
    (function (post) {
      var row = ce("div");
      row.style.padding = "8px 0";
      row.style.borderTop = "1px solid #e5e7eb"; /* было var(--line) */

      var b = ce("button", "linkBtn");
      b.id = "pp_" + post.id;
      b.textContent = post.title || "";
      b.onclick = function () {
        setView("feed");
        setTimeout(function () {
          var el = document.getElementById("post_" + post.id);
          if (el) el.scrollIntoView({ behavior: "smooth" });
        }, 0);
      };

      var d = ce("div", "muted small");
      d.textContent = dtRu(post.createdAt);

      row.appendChild(b);
      row.appendChild(d);
      box.appendChild(row);
    })(posts[n]);
  }
}

function bindUI() {
  var searchBtn = $("#searchBtn");
  var qInput = $("#q");

  if (searchBtn) {
    searchBtn.onclick = function () {
      q = qInput ? qInput.value.trim() : "";
      page = 1;
      setView("feed");
    };
  }

  if (qInput) {
    qInput.onkeydown = function (e) {
      if (e.key === "Enter") {
        q = qInput.value.trim();
        page = 1;
        setView("feed");
      }
    };
  }

  var prevBtn = $("#prevBtn");
  var nextBtn = $("#nextBtn");

  if (prevBtn) {
    prevBtn.onclick = function () {
      page = page - 1;
      if (page < 1) page = 1;
      renderFeed();
    };
  }

  if (nextBtn) {
    nextBtn.onclick = function () {
      page = page + 1;
      renderFeed();
    };
  }

  var newBtn = $("#newBtn");
  if (newBtn) {
    newBtn.onclick = function () {
      if (!needAuth("Чтобы написать статью")) return;
      editId = null;
      setView("editor");
    };
  }

  var postForm = $("#postForm");
  if (postForm) {
    postForm.onsubmit = function (e) {
      e.preventDefault();
      savePost();
    };
  }

  var cancelBtn = $("#cancelBtn");
  var backBtn = $("#backBtn");
  if (cancelBtn) cancelBtn.onclick = function () { editId = null; setView("feed"); };
  if (backBtn) backBtn.onclick = function () { editId = null; setView("feed"); };

  var profileBackBtn = $("#profileBackBtn");
  if (profileBackBtn) profileBackBtn.onclick = function () { setView("feed"); };

  var modalClose = $("#modalClose");
  var modalBg = $("#modalBg");
  if (modalClose) modalClose.onclick = closeModal;
  if (modalBg) modalBg.onclick = closeModal;

  document.addEventListener("keydown", function (e) {
    var m = $("#modal");
    if (!m) return;
    if (e.key === "Escape" && !m.classList.contains("hidden")) closeModal();
  });

  var toReg = $("#toRegBtn");
  var toLogin = $("#toLoginBtn");
  if (toReg) toReg.onclick = function () { setAuthMode("reg"); };
  if (toLogin) toLogin.onclick = function () { setAuthMode("login"); };

  var loginForm = $("#loginForm");
  if (loginForm) {
    loginForm.onsubmit = function (e) {
      e.preventDefault();
      var err = login($("#loginName").value.trim(), $("#loginPass").value);
      var le = $("#loginErr");
      if (le) le.textContent = err || "";
      if (!err) {
        alert("Вход выполнен");
        clearLoginForm();
        closeModal();
        renderHeader();
        setView("feed");
      }
    };
  }

  /* РЕГИСТРАЦИЯ (починено, без async) */
  var regForm = $("#regForm");
  if (regForm) {
    regForm.onsubmit = function (e) {
      e.preventDefault();

      var name = $("#regName").value.trim();
      var pass = $("#regPass").value;

      /* аватар без загрузки файла — просто генерим */
      var ava = genAvatar(name);

      var err = register(name, pass, ava);
      var re = $("#regErr");
      if (re) re.textContent = err || "";

      if (!err) {
        alert("Регистрация успешна");
        clearRegForm();
        closeModal();
        renderHeader();
        setView("feed");
      }
    };
  }

  /* если есть превью аватара в регистрации — покажем дефолт */
  var prev = $("#regAvaPreview");
  if (prev) setAvatar(prev, genAvatar("?"), "?");
}

/* START */
initDB();
bindUI();
renderHeader();
setView("feed");