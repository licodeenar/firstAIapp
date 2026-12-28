const STORAGE_KEY = "firstAIapp.notes.v1";

const workspace = document.querySelector("#workspace");
const notesElement = document.querySelector("#notes");
const emptyElement = document.querySelector("#empty");
const countElement = document.querySelector("#count");
const searchInput = document.querySelector("#search");
const form = document.querySelector("#form");
const titleInput = document.querySelector("#title");
const contentInput = document.querySelector("#content");
const placeholder = document.querySelector("#placeholder");
const deleteButton = document.querySelector("#delete");
const saveButton = document.querySelector("#save");
const statusElement = document.querySelector("#status");
const themeToggle = document.querySelector("#themeToggle");
const themeIcon = document.querySelector("#themeIcon");
const themeColorMeta = document.querySelector('meta[name="theme-color"]');

let notes = [];
let activeNoteId = null;
let savedFields = { title: "", content: "" };
let storageReady = true;
const THEME_STORAGE_KEY = "firstAIapp.theme";

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isDark = theme === "dark";
  themeIcon.textContent = isDark ? "☀" : "☾";
  themeToggle.setAttribute(
    "aria-label",
    isDark ? "ライトモードに切り替え" : "ダークモードに切り替え"
  );
  themeToggle.setAttribute("title", isDark ? "ライトモードに切り替え" : "ダークモードに切り替え");
  themeColorMeta.setAttribute("content", isDark ? "#171915" : "#f8f7f4");
}

applyTheme(document.documentElement.dataset.theme);

themeToggle.addEventListener("click", () => {
  const nextTheme =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch (error) {
    console.error("テーマ設定を保存できませんでした", error);
  }
});

function setStatus(message, kind = "info") {
  statusElement.textContent = message;
  statusElement.dataset.kind = kind;
}

function loadNotes() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) return [];

    const parsed = JSON.parse(stored);
    if (
      !Array.isArray(parsed) ||
      !parsed.every(
        (note) =>
          note &&
          typeof note.id === "string" &&
          typeof note.title === "string" &&
          typeof note.content === "string" &&
          Number.isFinite(note.updatedAt)
      )
    ) {
      throw new TypeError("保存データの形式が正しくありません");
    }
    return parsed;
  } catch (error) {
    console.error("メモを読み込めませんでした", error);
    storageReady = false;
    saveButton.disabled = true;
    setStatus("メモを読み込めません。ブラウザーの保存領域を確認してください。", "error");
    return [];
  }
}

function storeNotes(updatedNotes) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedNotes));
    notes = updatedNotes;
    return true;
  } catch (error) {
    console.error("メモを保存できませんでした", error);
    setStatus("保存できません。端末の空き容量やブラウザー設定を確認してください。", "error");
    return false;
  }
}

function makeId() {
  return globalThis.crypto?.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatDate(timestamp) {
  return new Intl.DateTimeFormat("ja-JP", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

function renderNotes() {
  const query = searchInput.value.trim().toLocaleLowerCase("ja");
  const visibleNotes = [...notes]
    .sort((first, second) => second.updatedAt - first.updatedAt)
    .filter((note) =>
      `${note.title}\n${note.content}`.toLocaleLowerCase("ja").includes(query)
    );

  notesElement.replaceChildren();
  countElement.textContent = `${notes.length}件`;
  emptyElement.hidden = visibleNotes.length > 0;
  emptyElement.textContent = query
    ? "一致するメモがありません。"
    : "まだメモはありません。「新しいメモ」から作成できます。";

  for (const note of visibleNotes) {
    const item = document.createElement("div");
    item.setAttribute("role", "listitem");

    const button = document.createElement("button");
    button.className = "note";
    button.type = "button";
    button.setAttribute("aria-current", String(note.id === activeNoteId));

    const title = document.createElement("span");
    title.className = "note-title";
    title.textContent = note.title;

    const excerpt = document.createElement("span");
    excerpt.className = "note-excerpt";
    excerpt.textContent = note.content || "本文なし";

    const date = document.createElement("span");
    date.className = "note-date";
    date.textContent = formatDate(note.updatedAt);

    button.append(title, excerpt, date);
    button.addEventListener("click", () => selectNote(note.id));
    item.append(button);
    notesElement.append(item);
  }
}

function currentFields() {
  return { title: titleInput.value, content: contentInput.value };
}

function hasUnsavedChanges() {
  const current = currentFields();
  return current.title !== savedFields.title || current.content !== savedFields.content;
}

function canLeaveEditor() {
  return !hasUnsavedChanges() || window.confirm("保存していない変更を破棄しますか？");
}

function openEditor(note = null) {
  activeNoteId = note?.id ?? null;
  const fields = { title: note?.title ?? "", content: note?.content ?? "" };
  titleInput.value = fields.title;
  contentInput.value = fields.content;
  savedFields = fields;
  deleteButton.hidden = !note;
  placeholder.hidden = true;
  form.hidden = false;
  workspace.classList.add("editing");
  renderNotes();
  titleInput.focus();
}

function selectNote(id) {
  if (id === activeNoteId || !canLeaveEditor()) return;
  const selected = notes.find((note) => note.id === id);
  if (selected) openEditor(selected);
}

function startNewNote() {
  if (!canLeaveEditor()) return;
  setStatus("");
  openEditor();
}

function closeEditor() {
  if (!canLeaveEditor()) return;
  activeNoteId = null;
  form.hidden = true;
  placeholder.hidden = false;
  workspace.classList.remove("editing");
  renderNotes();
}

function saveNote(event) {
  event.preventDefault();
  if (!storageReady) return;

  const content = contentInput.value;
  const trimmedContent = content.trim();
  const enteredTitle = titleInput.value.trim();
  if (!enteredTitle && !trimmedContent) {
    setStatus("タイトルか本文を入力してください。", "error");
    titleInput.focus();
    return;
  }

  const title =
    enteredTitle ||
    trimmedContent.split(/\r?\n/, 1)[0].slice(0, 100) ||
    "無題のメモ";
  const id = activeNoteId ?? makeId();
  const updatedNote = { id, title, content, updatedAt: Date.now() };
  const updatedNotes = activeNoteId
    ? notes.map((note) => (note.id === activeNoteId ? updatedNote : note))
    : [updatedNote, ...notes];

  if (!storeNotes(updatedNotes)) return;

  activeNoteId = id;
  titleInput.value = title;
  savedFields = currentFields();
  deleteButton.hidden = false;
  renderNotes();
  setStatus("メモを保存しました。");
}

function deleteNote() {
  if (!activeNoteId || !window.confirm("このメモを削除しますか？")) return;
  const updatedNotes = notes.filter((note) => note.id !== activeNoteId);
  if (!storeNotes(updatedNotes)) return;

  activeNoteId = null;
  form.hidden = true;
  placeholder.hidden = false;
  workspace.classList.remove("editing");
  renderNotes();
  setStatus("メモを削除しました。");
}

document.querySelector("#newNote").addEventListener("click", startNewNote);
document.querySelector("#back").addEventListener("click", closeEditor);
deleteButton.addEventListener("click", deleteNote);
form.addEventListener("submit", saveNote);
searchInput.addEventListener("input", renderNotes);

notes = loadNotes();
renderNotes();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("オフライン利用の設定に失敗しました", error);
      setStatus("オフライン利用の設定に失敗しました。", "error");
    });
  });
}
