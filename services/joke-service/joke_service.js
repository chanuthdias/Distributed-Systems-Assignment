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
    if (!isDbConnected) return res.status(503).json({ error: "Database unavailable" });
    try {
        const types = await db.getTypes();
        res.json({ types });
    } catch (err) {
        console.error("Error fetching types:", err);
        res.status(500).json({ error: "Database error" });
    }
});

app.get("/joke/:type", async (req, res) => {
    if (!isDbConnected) return res.status(503).json({ error: "Database unavailable" });

    const { type } = req.params;
    let count = parseInt(req.query.count || "1", 10);
    if (Number.isNaN(count) || count < 1) count = 1;
    if (count > 20) count = 20;

    try {
        const jokes = await db.getRandomJokes(type, count);
        res.json({ jokes });
    } catch (err) {
        console.error("Error fetching jokes:", err);
        res.status(500).json({ error: "Database error" });
    }
});

initializeDatabase();
app.listen(PORT, () => console.log(`✅ Joke service running on port ${PORT}`));