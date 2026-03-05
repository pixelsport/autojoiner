// ============================================================
//  ROBLOX RELAY SERVER  —  server.js  (v2)
//  Host this on Railway (free tier works fine)
//  Receives pings from sender.lua → serves them to receiver.lua
//  Now stores: jobId, placeId, username
// ============================================================

const express = require("express");
const app = express();
app.use(express.json());

// ─── CONFIG ──────────────────────────────────────────────────
// Set SECRET_KEY in Railway environment variables.
// Both Lua scripts must use the same key.
const SECRET_KEY = process.env.SECRET_KEY || "CHANGE_THIS_KEY";
// ─────────────────────────────────────────────────────────────

/** In-memory ping store — keeps last 200 entries */
let pings = [];

// ─── AUTH MIDDLEWARE ─────────────────────────────────────────
function auth(req, res, next) {
  const key = req.headers["x-secret-key"];
  if (!key || key !== SECRET_KEY) {
    return res.status(401).json({ error: "Unauthorized — wrong or missing secret key." });
  }
  next();
}

// ─── ROUTES ──────────────────────────────────────────────────

/** Health check — no auth needed */
app.get("/", (req, res) => {
  res.json({
    status: "online",
    pingsStored: pings.length,
    serverTime: Date.now(),
  });
});

/**
 * GET /time
 * Receiver calls this first to sync "start time".
 * Returns the server's current Unix timestamp in milliseconds.
 */
app.get("/time", auth, (req, res) => {
  res.json({ timestamp: Date.now() });
});

/**
 * POST /ping
 * Sender posts here with { jobId, placeId, username }.
 * Server stamps each ping with a server-side timestamp.
 */
app.post("/ping", auth, (req, res) => {
  const { jobId, placeId, username } = req.body;

  if (!jobId || !placeId || !username) {
    return res.status(400).json({ error: "Missing jobId, placeId, or username in body." });
  }

  const entry = {
    jobId:     String(jobId),
    placeId:   Number(placeId),
    username:  String(username),
    timestamp: Date.now(),
  };

  pings.push(entry);

  // Trim to last 200 pings so memory doesn't grow forever
  if (pings.length > 200) {
    pings = pings.slice(-200);
  }

  console.log(
    `[PING] User: ${entry.username} | JobID: ${entry.jobId} | PlaceID: ${entry.placeId} | @ ${new Date(entry.timestamp).toISOString()}`
  );

  res.json({ success: true, timestamp: entry.timestamp });
});

/**
 * GET /latest?after=<timestamp>
 * Receiver polls here. Only returns pings with timestamp > after.
 * Returns the LATEST such ping (or { found: false } if none).
 */
app.get("/latest", auth, (req, res) => {
  const after = parseInt(req.query.after, 10);

  if (isNaN(after)) {
    return res.status(400).json({ error: "Query param ?after=<ms_timestamp> is required." });
  }

  // Filter to only pings that arrived AFTER the receiver started
  const fresh = pings.filter((p) => p.timestamp > after);

  if (fresh.length === 0) {
    return res.json({ found: false });
  }

  // Return only the most recent one
  const latest = fresh[fresh.length - 1];
  res.json({
    found:     true,
    jobId:     latest.jobId,
    placeId:   latest.placeId,
    username:  latest.username,
    timestamp: latest.timestamp,
  });
});

// ─── START ───────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`[RELAY SERVER] Running on port ${PORT}`);
  console.log(`[RELAY SERVER] Secret key protection: ENABLED`);
});
