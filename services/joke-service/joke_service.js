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

async function initializeDatabase() {
    try {
        await db.initDB();
        isDbConnected = true;
        console.log("✅ Database connected");
    } catch (error) {
        console.error("❌ Database connection failed:", error.message);
        isDbConnected = false;
    }
}

app.get("/health", (req, res) => {
    res.json({
        service: "joke-service",
        status: "running",
        database: isDbConnected ? "connected" : "disconnected",
    });
});

app.get("/types", async (req, res) => {
    if (!isDbConnected) {
        return res.status(503).json({ error: "Database unavailable" });
    }

    try {
        const types = await db.getTypes();
        return res.json({ types });
    } catch (err) {
        console.error("Error fetching types:", err.message);
        return res.status(500).json({ error: "Database error" });
    }
});

app.get("/joke/:type", async (req, res) => {
    if (!isDbConnected) {
        return res.status(503).json({ error: "Database unavailable" });
    }

    const type = String(req.params.type || "").trim();
    let count = parseInt(req.query.count || "1", 10);

    if (Number.isNaN(count) || count < 1) count = 1;
    if (count > 20) count = 20;

    if (!type) {
        return res.status(400).json({ error: "Type is required" });
    }

    try {
        const jokes = await db.getRandomJokes(type, count);
        return res.json({
            type,
            count: jokes.length,
            jokes,
        });
    } catch (err) {
        console.error("Error fetching jokes:", err.message);
        return res.status(500).json({ error: "Database error" });
    }
});

initializeDatabase();
app.listen(PORT, "0.0.0.0", () => {
    console.log(`✅ Joke service running on port ${PORT}`);
});