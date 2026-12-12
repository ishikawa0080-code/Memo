const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, "data", "state.json");

fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });

function readState() {
  try {
    const state = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return {
      memos: Array.isArray(state.memos) ? state.memos : [],
      scheduleTime: state.scheduleTime || "23:00",
      draft: typeof state.draft === "string" ? state.draft : "",
    };
  } catch {
    return { memos: [], scheduleTime: "23:00", draft: "" };
  }
}

function writeState(state) {
  const temporaryFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(temporaryFile, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(temporaryFile, DATA_FILE);
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(value));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  return body ? JSON.parse(body) : {};
}

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (request.method === "GET" && url.pathname === "/api/state") {
      return sendJson(response, 200, readState());
    }

    if (request.method === "PUT" && url.pathname === "/api/memos") {
      const memos = await readJson(request);
      if (!Array.isArray(memos)) return sendJson(response, 400, { error: "invalid memos" });
      const state = readState();
      writeState({ ...state, memos });
      return sendJson(response, 200, { ok: true });
    }

    if (request.method === "PUT" && url.pathname === "/api/schedule") {
      const body = await readJson(request);
      if (!/^\d{2}:\d{2}$/.test(body.scheduleTime || "")) {
        return sendJson(response, 400, { error: "invalid scheduleTime" });
      }
      const state = readState();
      writeState({ ...state, scheduleTime: body.scheduleTime });
      return sendJson(response, 200, { ok: true });
    }

    if (request.method === "PUT" && url.pathname === "/api/draft") {
      const body = await readJson(request);
      if (typeof body.draft !== "string") {
        return sendJson(response, 400, { error: "invalid draft" });
      }
      const state = readState();
      writeState({ ...state, draft: body.draft });
      return sendJson(response, 200, { ok: true });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return sendJson(response, 405, { error: "method not allowed" });
    }

    const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
    const filePath = path.resolve(ROOT, `.${pathname}`);
    if (!filePath.startsWith(ROOT + path.sep)) {
      response.writeHead(403);
      return response.end("Forbidden");
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      response.writeHead(404);
      return response.end("Not found");
    }

    response.writeHead(200, {
      "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    if (request.method === "HEAD") return response.end();
    fs.createReadStream(filePath).pipe(response);
  } catch (error) {
    sendJson(response, 500, { error: "server error" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Memo running at http://localhost:${PORT}`);
});
