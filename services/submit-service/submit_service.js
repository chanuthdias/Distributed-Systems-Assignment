require("dotenv").config();
const express = require("express");
const amqp = require("amqplib");
const fs = require("fs");
const path = require("path");
const cors = require("cors");
const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("./swagger/swagger");
const db = require("./db");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static("public"));

const PORT = process.env.SUBMIT_PORT || 3200;

// ==============================
// Types cache file
// ==============================
const CACHE_DIR = process.env.CACHE_DIR || "/app/cache";
const TYPES_FILE = path.join(CACHE_DIR, "types.json");

fs.mkdirSync(CACHE_DIR, { recursive: true });

if (!fs.existsSync(TYPES_FILE)) {
    fs.writeFileSync(TYPES_FILE, JSON.stringify({ types: [] }, null, 2));
}

function readTypesFromFile() {
    try {
        const json = JSON.parse(fs.readFileSync(TYPES_FILE, "utf-8"));
        const types = Array.isArray(json.types) ? json.types : [];
        return Array.from(
            new Set(types.map((t) => String(t).trim()).filter(Boolean))
        ).sort();
    } catch {
        return [];
    }
}

function writeTypesToFile(types) {
    const cleaned = Array.from(
        new Set((types || []).map((t) => String(t).trim()).filter(Boolean))
    ).sort();
    fs.writeFileSync(TYPES_FILE, JSON.stringify({ types: cleaned }, null, 2));
}

function mergeTypes(newTypes) {
    const merged = Array.from(
        new Set([
            ...readTypesFromFile(),
            ...(newTypes || []),
        ].map((t) => String(t).trim()).filter(Boolean))
    ).sort();
    writeTypesToFile(merged);
}

// ==============================
// Fetch types from joke microservice via HTTP
// ==============================
const JOKE_SERVICE_URL = process.env.JOKE_SERVICE_URL || "http://joke-service:3000";

async function fetchTypesFromJokeService() {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);

        const res = await fetch(`${JOKE_SERVICE_URL}/types`, {
            signal: controller.signal,
            headers: { "Accept": "application/json" },
        });

        clearTimeout(timeout);
        if (!res.ok) throw new Error(`Joke service returned ${res.status}`);

        const data = await res.json();
        const types = Array.isArray(data.types) ? data.types : [];

        if (types.length > 0) {
            mergeTypes(types);
            console.log(`✅ Types synced from joke service (${types.length} types)`);
        }

        return types;
    } catch (err) {
        console.log(`⚠️ Could not reach joke service: ${err.message}. Using cache.`);
        return null;
    }
}

// ==============================
// Check duplicate via joke service HTTP
// ==============================
async function checkDuplicateViaJokeService(setup, punchline, type) {
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);

        const res = await fetch(`${JOKE_SERVICE_URL}/joke/any?count=20`, {
            signal: controller.signal,
            headers: { "Accept": "application/json" },
        });

        clearTimeout(timeout);
        if (!res.ok) return false;

        const data = await res.json();
        const jokes = Array.isArray(data.jokes) ? data.jokes : [];

        return jokes.some(
            (j) => j.setup === setup && j.punchline === punchline && j.type === type
        );
    } catch {
        return false;
    }
}

// ==============================
// RabbitMQ config
// ==============================
const RABBIT_HOST = process.env.RABBITMQ_HOST || "rabbitmq";
const RABBIT_PORT = Number(process.env.RABBITMQ_PORT || 5672);
const RABBIT_USER = process.env.RABBITMQ_USER || "guest";
const RABBIT_PASS = process.env.RABBITMQ_PASSWORD || "guest";

const SUBMIT_QUEUE = process.env.SUBMIT_QUEUE || "submit_queue";
const TYPE_UPDATE_EXCHANGE = process.env.TYPE_UPDATE_EXCHANGE || "type_update_exchange";
const SUB_TYPE_UPDATE_QUEUE = process.env.SUB_TYPE_UPDATE_QUEUE || "sub_type_update";

// ==============================
// State
// ==============================
let connection = null;
let channel = null;
let isRabbitConnected = false;
let isDbConnected = false;

async function initializeDatabase() {
    try {
        await db.initDB();
        isDbConnected = true;

        const dbTypes = await db.getTypes().catch(() => []);
        if (Array.isArray(dbTypes) && dbTypes.length) {
            mergeTypes(dbTypes);
        }

        console.log("✅ Submit service DB initialized");
    } catch (err) {
        isDbConnected = false;
        console.log("ℹ️ No local DB — duplicate check will use joke service HTTP");
    }
}

async function connectRabbitOnce() {
    connection = await amqp.connect({
        hostname: RABBIT_HOST,
        port: RABBIT_PORT,
        username: RABBIT_USER,
        password: RABBIT_PASS,
        heartbeat: 60,
    });

    connection.on("error", () => { isRabbitConnected = false; });
    connection.on("close", () => { isRabbitConnected = false; channel = null; connection = null; });

    channel = await connection.createChannel();

    await channel.assertQueue(SUBMIT_QUEUE, { durable: true });
    await channel.assertExchange(TYPE_UPDATE_EXCHANGE, "fanout", { durable: true });

    const q = await channel.assertQueue(SUB_TYPE_UPDATE_QUEUE, { durable: true });
    await channel.bindQueue(q.queue, TYPE_UPDATE_EXCHANGE, "");

    await channel.consume(
        q.queue,
        (msg) => {
            if (!msg) return;
            try {
                const payload = JSON.parse(msg.content.toString());
                if (payload?.type) mergeTypes([payload.type]);
                if (Array.isArray(payload?.types)) mergeTypes(payload.types);
            } catch (err) {
                console.error("❌ Failed to process type update:", err.message);
            } finally {
                channel.ack(msg);
            }
        },
        { noAck: false }
    );

    isRabbitConnected = true;
    console.log("✅ RabbitMQ connected (submit-service)");
}

async function rabbitReconnectLoop() {
    for (; ;) {
        if (!isRabbitConnected) {
            try {
                await connectRabbitOnce();
            } catch (err) {
                isRabbitConnected = false;
                console.log("❌ RabbitMQ connect failed:", err.message);
            }
        }
        await new Promise((r) => setTimeout(r, 5000));
    }
}

// ==============================
// Routes
// ==============================
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "submit_index.html"));
});

app.get("/health", (req, res) => {
    res.json({
        service: "submit-service",
        status: "running",
        rabbitmq: isRabbitConnected ? "connected" : "disconnected",
        database: isDbConnected ? "connected" : "disconnected",
    });
});

app.get("/types", async (req, res) => {
    try {
        // In Option 4, types are kept in sync via ECST type_update events.
        // Only fall back to joke service HTTP if cache is empty (initial boot).
        let types = readTypesFromFile();

        if (types.length === 0) {
            // Cache is empty — try to seed from joke service
            const jokeTypes = await fetchTypesFromJokeService();
            if (jokeTypes !== null) {
                types = readTypesFromFile();
            } else if (isDbConnected) {
                const dbTypes = await db.getTypes().catch(() => []);
                if (Array.isArray(dbTypes) && dbTypes.length) {
                    mergeTypes(dbTypes);
                    types = readTypesFromFile();
                }
            }
        }

        return res.json({ types, source: types.length ? "cache" : "empty" });
    } catch (err) {
        return res.status(500).json({ error: "Failed to load joke types", details: err.message });
    }
});

app.post("/submit", async (req, res) => {
    const setup = String(req.body?.setup || "").trim();
    const punchline = String(req.body?.punchline || "").trim();
    const type = String(req.body?.type || "").trim();

    if (!setup || !punchline || !type) {
        return res.status(400).json({
            error: "Missing fields. All fields are required",
            required: ["setup", "punchline", "type"],
            received: req.body || {},
        });
    }

    if (!isRabbitConnected || !channel) {
        return res.status(503).json({ error: "RabbitMQ unavailable" });
    }

    try {
        // Duplicate check: all three fields must match (setup + punchline + type)
        if (isDbConnected) {
            const exists = await db.jokeExists(setup, punchline, type);
            if (exists) {
                return res.status(409).json({
                    error: "Joke already exists",
                    message: "A joke with the same setup, punchline and type already exists.",
                    joke: { setup, punchline, type },
                });
            }
            await db.ensureTypeExists(type);
        } else {
            const exists = await checkDuplicateViaJokeService(setup, punchline, type);
            if (exists) {
                return res.status(409).json({
                    error: "Joke already exists",
                    message: "A joke with the same setup, punchline and type already exists.",
                    joke: { setup, punchline, type },
                });
            }
        }

        const payload = {
            setup,
            punchline,
            type,
            submittedAt: new Date().toISOString(),
        };

        channel.sendToQueue(
            SUBMIT_QUEUE,
            Buffer.from(JSON.stringify(payload)),
            { persistent: true }
        );

        return res.status(201).json({
            message: "Joke submitted successfully",
            status: "queued",
            joke: payload,
        });
    } catch (err) {
        console.error("❌ Submit failed:", err.message);
        return res.status(500).json({ error: "Failed to submit joke", details: err.message });
    }
});

// Swagger route
app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Start app
(async () => {
    await initializeDatabase();
    rabbitReconnectLoop();
    app.listen(PORT, "0.0.0.0", () => {
        console.log(`✅ Submit service running on port ${PORT}`);
    });
})();