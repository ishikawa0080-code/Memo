const STORAGE_KEY = "yoru-memo-items-v1";
const SCHEDULE_TIME_KEY = "yoru-memo-schedule-time";

const elements = {
  composer: document.querySelector("#composer"),
  scheduleTime: document.querySelector("#scheduleTime"),
  composerText: document.querySelector("#composerText"),
  composerCount: document.querySelector("#composerCount"),
  memoList: document.querySelector("#memoList"),
  emptyState: document.querySelector("#emptyState"),
  previewDialog: document.querySelector("#previewDialog"),
  previewText: document.querySelector("#previewText"),
};

let memos = loadMemos();

function loadMemos() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function saveMemos() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(memos));
}

function loadScheduleTime() {
  return localStorage.getItem(SCHEDULE_TIME_KEY) || "23:00";
}

function saveScheduleTime() {
  localStorage.setItem(SCHEDULE_TIME_KEY, elements.scheduleTime.value);
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function updateClock() {
  renderMemos();
}

const notifiedToday = new Set();

function checkScheduledNotifications() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;

  const now = new Date();
  const today = dateKey(now);
  const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  memos.forEach((memo) => {
    const scheduledTime = memo.scheduleTime || "23:00";
    const notificationKey = `${today}-${memo.id}-${scheduledTime}`;
    if (scheduledTime === currentTime && !notifiedToday.has(notificationKey)) {
      notifiedToday.add(notificationKey);
      const notification = new Notification("メモ リマインダー", {
        body: memo.text,
        tag: `memo-${memo.id}`,
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    }
  });
}

async function enableNotifications() {
  if (!("Notification" in window)) {
    alert("このブラウザは通知に対応していません");
    return;
  }

  const permission = await Notification.requestPermission();
  if (permission === "granted") {
    alert("指定時刻の通知を有効にしました");
  }
}

document.querySelector("#settingsButton").addEventListener("click", enableNotifications);

elements.scheduleTime.value = loadScheduleTime();
elements.scheduleTime.addEventListener("change", saveScheduleTime);

function renderMemos(now = new Date()) {
  elements.emptyState.classList.toggle("is-hidden", memos.length > 0);
  elements.memoList.replaceChildren();

  memos
    .slice()
    .reverse()
    .forEach((memo) => {
      const card = document.createElement("article");
      card.className = "memo-card";
      card.tabIndex = 0;

      const text = document.createElement("p");
      text.className = "memo-card-text";
      text.textContent = memo.text;

      card.append(text);

      card.addEventListener("click", () => openPreview(memo.text));
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openPreview(memo.text);
        }
      });

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "memo-card-delete";
      deleteButton.setAttribute("aria-label", "メモを削除");
      deleteButton.textContent = "×";
      deleteButton.addEventListener("click", (event) => {
        event.stopPropagation();
        memos = memos.filter((item) => item.id !== memo.id);
        saveMemos();
        renderMemos();
      });
      card.append(deleteButton);

      elements.memoList.append(card);
    });
}

function openPreview(text) {
  elements.previewText.textContent = text;
  elements.previewDialog.showModal();
}

document.querySelector("#previewClose").addEventListener("click", () => {
  elements.previewDialog.close();
});

elements.composerText.addEventListener("input", () => {
  elements.composerCount.textContent = `${elements.composerText.value.length} / 240`;
  elements.composerText.style.height = "36px";
  elements.composerText.style.height =
    `${Math.min(elements.composerText.scrollHeight, 160)}px`;
});

elements.composer.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = elements.composerText.value.trim();
  if (!text) return;

  memos.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    text,
    date: dateKey(new Date()),
    createdAt: new Date().toISOString(),
    scheduleTime: elements.scheduleTime.value,
  });

  saveMemos();
  elements.composerText.value = "";
  elements.composerCount.textContent = "0 / 240";
  elements.composerText.style.height = "36px";
  elements.scheduleTime.value = loadScheduleTime();
  renderMemos();
  elements.composerText.focus();
});

elements.previewDialog.addEventListener("click", (event) => {
  if (event.target === elements.previewDialog) elements.previewDialog.close();
});

updateClock();
checkScheduledNotifications();
setInterval(() => {
  checkScheduledNotifications();
}, 1000);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
