// ===================== CREDENCIAIS FIREBASE =====================
const firebaseConfig = {
  apiKey: "AIzaSyDsDlBM8gjA6-p4PGp7rIYAu_w8r5WDGwQ",
  authDomain: "ia-workin.firebaseapp.com",
  databaseURL: "https://ia-workin-default-rtdb.firebaseio.com",
  projectId: "ia-workin",
  storageBucket: "ia-workin.firebasestorage.app",
  messagingSenderId: "866859050773",
  appId: "1:866859050773:web:91a93a78a867363539eb1c"
};

// ===================== API KEY GEMINI =====================
const GEMINI_API_KEY = "AQ.Ab8RN6KB7Su5Gwz5a3i6HAp_T7J-2AEOFyvbx-JUF9jG6q13eA";
const GEMINI_MODEL = "gemini-2.5-flash"; // modelo válido (3.8 não existe)
const GEMINI_TIMEOUT_MS = 240000; // 4 minutos

// ===================== CONFIG =====================
const ADMIN_EMAIL = "admin@workinstore.org";
const DEFAULT_LAYOUT = {
  title: "AI Site Builder", primary: "#7c5cff", bg: "#0d0f17", card: "#161927",
  text: "#e8e9f1", radius: 14, font: "'Space Grotesk', sans-serif"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();

const $ = (id) => document.getElementById(id);
let currentFiles = [];   // [{name, content}]
let activeIndex = 0;
let uploadedFiles = [];  // [{name, content}]
let currentProjectId = null;

// ===================== TELAS =====================
function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(id).classList.add("active");
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ===================== LAYOUT =====================
function applyLayout(l) {
  const L = { ...DEFAULT_LAYOUT, ...(l || {}) };
  const r = document.documentElement.style;
  r.setProperty("--primary", L.primary);
  r.setProperty("--bg", L.bg);
  r.setProperty("--card", L.card);
  r.setProperty("--text", L.text);
  r.setProperty("--radius", L.radius + "px");
  r.setProperty("--font", L.font);
  $("app-title").textContent = L.title;
  $("login-title").textContent = L.title;
  document.title = L.title;
  localStorage.setItem("layoutCache", JSON.stringify(L));
  $("l-title").value = L.title; $("l-primary").value = L.primary; $("l-bg").value = L.bg;
  $("l-card").value = L.card; $("l-text").value = L.text; $("l-radius").value = L.radius; $("l-font").value = L.font;
}
applyLayout(JSON.parse(localStorage.getItem("layoutCache") || "null"));

$("layout-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const l = {
    title: $("l-title").value || DEFAULT_LAYOUT.title, primary: $("l-primary").value, bg: $("l-bg").value,
    card: $("l-card").value, text: $("l-text").value, radius: Number($("l-radius").value), font: $("l-font").value
  };
  await db.ref("settings/layout").set(l);
  applyLayout(l);
  $("layout-status").textContent = "Layout salvo!";
});
$("layout-reset").addEventListener("click", async () => {
  await db.ref("settings/layout").set(DEFAULT_LAYOUT);
  applyLayout(DEFAULT_LAYOUT);
  $("layout-status").textContent = "Layout restaurado.";
});
["l-primary", "l-bg", "l-card", "l-text", "l-radius", "l-font"].forEach((id) =>
  $(id).addEventListener("input", () => {
    const map = { "l-primary": "--primary", "l-bg": "--bg", "l-card": "--card", "l-text": "--text", "l-font": "--font" };
    if (id === "l-radius") document.documentElement.style.setProperty("--radius", $(id).value + "px");
    else document.documentElement.style.setProperty(map[id], $(id).value);
  })
);

// ===================== AUTENTICAÇÃO =====================
$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("login-error").textContent = "";
  const email = $("login-email").value.trim().toLowerCase();
  if (email !== ADMIN_EMAIL) { $("login-error").textContent = "Acesso negado para este e-mail."; return; }
  showScreen("loading-screen");
  $("loading-text").textContent = "Entrando...";
  try {
    await auth.signInWithEmailAndPassword(email, $("login-password").value);
  } catch (err) {
    showScreen("login-screen");
    $("login-error").textContent = "E-mail ou senha inválidos.";
  }
});

$("logout-btn").addEventListener("click", () => auth.signOut());

auth.onAuthStateChanged(async (user) => {
  if (!user) { showScreen("login-screen"); return; }
  if ((user.email || "").toLowerCase() !== ADMIN_EMAIL) {
    await auth.signOut();
    $("login-error").textContent = "Acesso negado.";
    return;
  }
  showScreen("loading-screen");
  $("loading-text").textContent = "Preparando seu ambiente...";
  try {
    const snap = await db.ref("settings/layout").once("value");
    if (snap.exists()) applyLayout(snap.val());
  } catch (e) { console.warn(e); }
  loadProjects();
  await wait(900);
  showScreen("app-screen");
});

// ===================== ABAS =====================
document.querySelectorAll(".tab-btn").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((x) => x.classList.remove("active"));
    document.querySelectorAll(".tab").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    $("tab-" + b.dataset.tab).classList.add("active");
  })
);

// ===================== UPLOAD =====================
const TEXT_EXT = /\.(html?|css|js|mjs|json|txt|md|svg|xml|ts|jsx|tsx)$/i;
async function handleUpload(fileList) {
  for (const f of fileList) {
    const name = f.webkitRelativePath || f.name;
    if (!TEXT_EXT.test(name) || f.size > 500000) continue;
    const content = await f.text();
    uploadedFiles = uploadedFiles.filter((u) => u.name !== name);
    uploadedFiles.push({ name, content });
  }
  renderUploadList();
}
function renderUploadList() {
  $("upload-list").innerHTML = uploadedFiles.map((f) => `<li>📄 ${escapeHtml(f.name)}</li>`).join("");
}
$("upload-files").addEventListener("change", (e) => handleUpload(e.target.files));
$("upload-folder").addEventListener("change", (e) => handleUpload(e.target.files));
$("clear-upload").addEventListener("click", () => { uploadedFiles = []; renderUploadList(); });

// ===================== GEMINI =====================
const SYSTEM_PROMPT = `Você é um desenvolvedor web sênior. Gere sites completos e funcionais.
REGRAS OBRIGATÓRIAS:
- Sempre entregue no mínimo três arquivos: index.html, style.css e script.js.
- index.html deve referenciar style.css e script.js.
- Se o site usar Firebase Realtime Database, gere também database.rules.json com as regras.
- Gere outros arquivos apenas se forem realmente necessários.
- Código completo, sem reticências ou "resto do código aqui".
- Responda SOMENTE com JSON válido no formato:
{"notes":"resumo curto do que foi feito","files":[{"name":"index.html","content":"..."}]}`;

async function callGemini(userPrompt) {
  let text = userPrompt;
  if (uploadedFiles.length) {
    text += "\n\nARQUIVOS EXISTENTES DO SITE (analise e aplique as alterações pedidas, devolvendo todos os arquivos atualizados):\n";
    uploadedFiles.forEach((f) => (text += `\n----- ${f.name} -----\n${f.content}\n`));
  }
  // Chaves "AIza..." = Google AI Studio; chaves "AQ...." = Vertex AI (modo express)
  const KEY = GEMINI_API_KEY.trim();
  const url = KEY.startsWith("AQ.")
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(KEY)}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(KEY)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), GEMINI_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.7,
          maxOutputTokens: 65536,
          thinkingConfig: { thinkingBudget: 0 }
        }
      })
    });
  } catch (e) {
    if (e.name === "AbortError") throw new Error("O Gemini demorou demais para responder. Tente um pedido menor.");
    throw new Error("Não foi possível conectar ao Gemini (verifique internet/chave): " + e.message);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    let msg = await res.text();
    try { msg = JSON.parse(msg).error.message; } catch (_) {}
    throw new Error("Erro do Gemini (" + res.status + "): " + msg);
  }
  const data = await res.json();
  const cand = data?.candidates?.[0];
  if (!cand) throw new Error("O Gemini não retornou resposta" + (data?.promptFeedback?.blockReason ? " (bloqueado: " + data.promptFeedback.blockReason + ")" : "") + ".");
  const raw = cand.content?.parts?.map((p) => p.text || "").join("") || "";
  if (!raw) throw new Error("Resposta vazia do Gemini (motivo: " + (cand.finishReason || "desconhecido") + ").");
  let clean = raw.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  const a = clean.indexOf("{"), b = clean.lastIndexOf("}");
  if (a > -1 && b > a) clean = clean.slice(a, b + 1);
  let parsed;
  try { parsed = JSON.parse(clean); }
  catch (e) {
    throw new Error(cand.finishReason === "MAX_TOKENS"
      ? "A resposta ficou grande demais e foi cortada. Peça um site mais simples."
      : "A IA devolveu um formato inválido. Tente novamente.");
  }
  if (!Array.isArray(parsed.files) || !parsed.files.length) throw new Error("Resposta sem arquivos.");
  return parsed;
}

$("generate-btn").addEventListener("click", async () => {
  const prompt = $("prompt").value.trim();
  if (!prompt) { $("gen-status").textContent = "Descreva o que deseja."; return; }
  const btn = $("generate-btn");
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner" style="width:18px;height:18px;border-width:3px"></span>';
  const t0 = Date.now();
  const tick = setInterval(() => {
    $("gen-status").textContent = `A IA está gerando seu site... (${Math.round((Date.now() - t0) / 1000)}s)`;
  }, 1000);
  $("gen-status").textContent = "A IA está gerando seu site...";
  try {
    const result = await callGemini(prompt);
    currentFiles = result.files;
    activeIndex = 0;
    currentProjectId = null;
    $("ai-notes").textContent = result.notes || "";
    renderFiles();
    $("gen-status").textContent = `${currentFiles.length} arquivo(s) gerado(s).`;
  } catch (err) {
    console.error(err);
    $("gen-status").textContent = "Falha: " + err.message;
  } finally {
    clearInterval(tick);
    btn.disabled = false;
    btn.textContent = "Gerar com IA";
  }
});

// ===================== VISUALIZAÇÃO DOS ARQUIVOS =====================
function renderFiles() {
  $("file-tabs").innerHTML = currentFiles
    .map((f, i) => `<button class="file-tab ${i === activeIndex ? "active" : ""}" data-i="${i}">${escapeHtml(f.name)}</button>`)
    .join("");
  document.querySelectorAll(".file-tab").forEach((b) =>
    b.addEventListener("click", () => { activeIndex = Number(b.dataset.i); renderFiles(); })
  );
  const f = currentFiles[activeIndex];
  $("code-view").innerHTML = `<code>${f ? escapeHtml(f.content) : "Nenhum arquivo ainda."}</code>`;
  const has = currentFiles.length > 0;
  ["preview-btn", "save-btn", "zip-btn", "download-one", "copy-one"].forEach((id) => ($(id).disabled = !has));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

$("download-one").addEventListener("click", () => {
  const f = currentFiles[activeIndex];
  downloadBlob(new Blob([f.content], { type: "text/plain;charset=utf-8" }), f.name.split("/").pop());
});
$("copy-one").addEventListener("click", async () => {
  await navigator.clipboard.writeText(currentFiles[activeIndex].content);
  $("copy-one").textContent = "Copiado!";
  setTimeout(() => ($("copy-one").textContent = "Copiar"), 1500);
});
$("zip-btn").addEventListener("click", async () => {
  const zip = new JSZip();
  currentFiles.forEach((f) => zip.file(f.name, f.content));
  const blob = await zip.generateAsync({ type: "blob" });
  downloadBlob(blob, ($("project-name").value.trim() || "site") + ".zip");
});

// Pré-visualização: embute CSS e JS no HTML
$("preview-btn").addEventListener("click", () => {
  const get = (n) => currentFiles.find((f) => f.name.toLowerCase().endsWith(n))?.content || "";
  let html = get("index.html") || get(".html");
  const css = get(".css"), js = get(".js");
  html = html.replace(/<link[^>]+href=["'][^"']*\.css["'][^>]*>/gi, "")
             .replace(/<script[^>]+src=["'](?!http)[^"']*\.js["'][^>]*><\/script>/gi, "");
  html = html.includes("</head>") ? html.replace("</head>", `<style>${css}</style></head>`) : `<style>${css}</style>` + html;
  html = html.includes("</body>") ? html.replace("</body>", `<script>${js}<\/script></body>`) : html + `<script>${js}<\/script>`;
  $("preview-frame").srcdoc = html;
  $("preview-wrap").classList.remove("hidden");
  $("preview-wrap").scrollIntoView({ behavior: "smooth" });
});
$("close-preview").addEventListener("click", () => $("preview-wrap").classList.add("hidden"));

// ===================== PROJETOS (REALTIME DATABASE) =====================
// Nomes de arquivo podem ter "." e "/", que não são permitidos como chave; por isso salvamos como array.
$("save-btn").addEventListener("click", async () => {
  const uid = auth.currentUser.uid;
  const name = $("project-name").value.trim() || "Projeto sem nome";
  const data = { name, prompt: $("prompt").value, files: currentFiles, updatedAt: Date.now() };
  if (currentProjectId) await db.ref(`projects/${uid}/${currentProjectId}`).set(data);
  else currentProjectId = (await db.ref(`projects/${uid}`).push(data)).key;
  $("gen-status").textContent = "Projeto salvo!";
});

function loadProjects() {
  const uid = auth.currentUser.uid;
  db.ref(`projects/${uid}`).orderByChild("updatedAt").on("value", (snap) => {
    const items = [];
    snap.forEach((c) => { items.unshift({ id: c.key, ...c.val() }); });
    const list = $("project-list");
    if (!items.length) { list.innerHTML = '<li class="muted">Nenhum projeto.</li>'; return; }
    list.innerHTML = items.map((p) => `
      <li class="item">
        <div><strong>${escapeHtml(p.name)}</strong><br><span class="muted small-text">${new Date(p.updatedAt).toLocaleString("pt-BR")} · ${(p.files || []).length} arquivos</span></div>
        <div class="row">
          <button class="btn ghost" data-open="${p.id}">Abrir</button>
          <button class="btn ghost" data-edit="${p.id}">Editar com IA</button>
          <button class="btn ghost" data-del="${p.id}">Excluir</button>
        </div>
      </li>`).join("");
    const byId = Object.fromEntries(items.map((p) => [p.id, p]));
    list.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => openProject(byId[b.dataset.open], false)));
    list.querySelectorAll("[data-edit]").forEach((b) => b.addEventListener("click", () => openProject(byId[b.dataset.edit], true)));
    list.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
      if (confirm("Excluir este projeto?")) db.ref(`projects/${uid}/${b.dataset.del}`).remove();
    }));
  });
}

function openProject(p, forEdit) {
  currentProjectId = p.id;
  currentFiles = p.files || [];
  activeIndex = 0;
  $("project-name").value = p.name;
  $("prompt").value = forEdit ? "" : p.prompt || "";
  if (forEdit) { uploadedFiles = currentFiles.map((f) => ({ ...f })); renderUploadList(); $("prompt").placeholder = "Descreva as alterações..."; }
  renderFiles();
  document.querySelector('[data-tab="builder"]').click();
}
