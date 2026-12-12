const STORAGE_KEY = "yoru-memo-items-v1";
const SCHEDULE_TIME_KEY = "yoru-memo-schedule-time";

const elements = {
  composer: document.querySelector("#composer"),
  scheduleTime: document.querySelector("#scheduleTime"),
  composerText: document.querySelector("#composerText"),
  composerCount: document.querySelector("#composerCount"),
  memoList: document.querySelector("#memoList"),
  scheduleStatus: document.querySelector("#scheduleStatus"),
  previewDialog: document.querySelector("#previewDialog"),
  previewText: document.querySelector("#previewText"),
};

let memos = [];
let draftSaveTimer;

async function syncFromServer() {
  try {
    const response = await fetch("/api/state");
    if (!response.ok) throw new Error("共有データを取得できません");
    const state = await response.json();
    memos = Array.isArray(state.memos) ? state.memos : [];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(memos));
    if (state.scheduleTime) {
      elements.scheduleTime.value = state.scheduleTime;
      localStorage.setItem(SCHEDULE_TIME_KEY, state.scheduleTime);
    }
    if (
      typeof state.draft === "string" &&
      document.activeElement !== elements.composerText
    ) {
      elements.composerText.value = state.draft;
      elements.composerCount.textContent =
        `${elements.composerText.value.length} / 240`;
    }
    renderMemos();
  } catch {
    try {
      const backup = JSON.parse(localStorage.getItem(STORAGE_KEY));
      memos = Array.isArray(backup) ? backup : [];
    } catch {
      memos = [];
    }
    const backupSchedule = localStorage.getItem(SCHEDULE_TIME_KEY);
    if (backupSchedule) elements.scheduleTime.value = backupSchedule;
    renderMemos();
  }
}

async function saveMemos() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(memos));
  try {
    await fetch("/api/memos", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(memos),
    });
  } catch {
    // Keep the local backup when the shared server is temporarily unavailable.
  }
}

function loadScheduleTime() {
  return elements.scheduleTime.value || "23:00";
}

async function saveScheduleTime() {
  elements.scheduleStatus.textContent = "";
  if (!elements.scheduleTime.value) {
    elements.scheduleStatus.textContent = "時間を指定してください";
    return;
  }

  elements.scheduleStatus.textContent = "設定しました";
  localStorage.setItem(SCHEDULE_TIME_KEY, elements.scheduleTime.value);
  try {
    const response = await fetch("/api/schedule", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scheduleTime: elements.scheduleTime.value }),
    });
    if (!response.ok) throw new Error("サーバーへの保存に失敗しました");
  } catch {
    elements.scheduleStatus.textContent = "設定しました";
  }
}

async function saveDraft() {
  localStorage.setItem("yoru-memo-draft", elements.composerText.value);
  await fetch("/api/draft", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ draft: elements.composerText.value }),
  });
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
const autoDisplayedToday = new Set();

function isScheduledNow(scheduleTime, now) {
  const currentTime =
    `${String(now.getHours()).padStart(2, "0")}:` +
    `${String(now.getMinutes()).padStart(2, "0")}`;
  return scheduleTime === currentTime;
}

function checkScheduledMemos() {
  const now = new Date();
  const today = dateKey(now);

  for (const memo of memos) {
    const scheduledTime = memo.scheduleTime || "23:00";
    const displayKey = `${today}-${memo.id}-${scheduledTime}`;
    if (isScheduledNow(scheduledTime, now) && !autoDisplayedToday.has(displayKey)) {
      autoDisplayedToday.add(displayKey);
      openPreview(memo.text);
      return;
    }
  }
}

function checkScheduledNotifications() {
  const now = new Date();
  const today = dateKey(now);

  memos.forEach((memo) => {
    const scheduledTime = memo.scheduleTime || "23:00";
    const notificationKey = `${today}-${memo.id}-${scheduledTime}`;
    if (
      isScheduledNow(scheduledTime, now) &&
      !notifiedToday.has(notificationKey)
    ) {
      notifiedToday.add(notificationKey);
      if ("Notification" in window && Notification.permission === "granted") {
        const notification = new Notification("メモ リマインダー", {
          body: memo.text,
          tag: `memo-${memo.id}`,
        });
        notification.onclick = () => {
          window.focus();
          notification.close();
        };
      }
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

document
  .querySelector("#scheduleSaveButton")
  .addEventListener("click", saveScheduleTime);

function renderMemos(now = new Date()) {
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
  clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(saveDraft, 400);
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
  saveDraft();
  renderMemos();
  elements.composerText.focus();
});

elements.previewDialog.addEventListener("click", (event) => {
  if (event.target === elements.previewDialog) elements.previewDialog.close();
});

syncFromServer();
updateClock();
checkScheduledMemos();
checkScheduledNotifications();
setInterval(() => {
  syncFromServer();
  checkScheduledMemos();
  checkScheduledNotifications();
}, 5000);

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    checkScheduledMemos();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
