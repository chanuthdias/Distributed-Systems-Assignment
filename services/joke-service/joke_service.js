require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const db = require("./db");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const PORT = process.env.JOKE_PORT || 3000;
let isDbConnected = false;

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "joke_index.html"));
});

/* Retry DB connection until it succeeds */
async function initializeDatabase() {
    const MAX_RETRIES = 30;
    const RETRY_INTERVAL = 3000;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            await db.initDB();
            isDbConnected = true;
            console.log(`✅ Database connected (attempt ${attempt})`);
            return;
        } catch (error) {
            console.error(`❌ Database connection attempt ${attempt}/${MAX_RETRIES} failed: ${error.message}`);
            isDbConnected = false;
            if (attempt < MAX_RETRIES) {
                await new Promise(r => setTimeout(r, RETRY_INTERVAL));
            }
        }
    }
    console.error("❌ All database connection attempts exhausted. /types and /joke will return 503 until DB is available.");
}

app.get("/health", (req, res) => {
    res.json({
        service: "joke-service",
        status: "running",
        database: isDbConnected ? "connected" : "disconnected",
    });
});

/* Helper: try to reconnect if DB is down, then run the handler */
async function withDb(res, handler) {
    if (!isDbConnected) {
        // One quick reconnect attempt before giving up
        try {
            await db.initDB();
            isDbConnected = true;
            console.log("✅ Database reconnected on request");
        } catch {
            return res.status(503).json({ error: "Database unavailable" });
        }
    }

    try {
        return await handler();
    } catch (err) {
        // If the query itself failed, the connection may have dropped
        console.error("Database query error:", err.message);
        isDbConnected = false;
        return res.status(500).json({ error: "Database error" });
    }
}

app.get("/types", async (req, res) => {
    return withDb(res, async () => {
        const types = await db.getTypes();
        return res.json({ types });
    });
});

app.get("/joke/:type", async (req, res) => {
    const type = String(req.params.type || "").trim();
    let count = parseInt(req.query.count || "1", 10);

    if (Number.isNaN(count) || count < 1) count = 1;
    if (count > 20) count = 20;

    if (!type) {
        return res.status(400).json({ error: "Type is required" });
    }

    return withDb(res, async () => {
        const jokes = await db.getRandomJokes(type, count);
        return res.json({
            type,
            count: jokes.length,
            jokes,
        });
    });
});

initializeDatabase();
app.listen(PORT, "0.0.0.0", () => {
    console.log(`✅ Joke service running on port ${PORT}`);
});