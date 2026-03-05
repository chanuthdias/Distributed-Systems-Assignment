require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const amqp = require("amqplib");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// ✅ IMPORTANT when running behind Kong
app.set("trust proxy", true);

// ======================
// OpenID Connect (Google)
// ======================
const { auth, requiresAuth } = require("express-openid-connect");

const OIDC_ENABLED = (process.env.OIDC_ENABLED || "true").toLowerCase() === "true";

if (OIDC_ENABLED) {
    app.set("trust proxy", true);

    app.use(
        auth({
            authRequired: false,
            auth0Logout: false,
            secret: process.env.OIDC_SECRET,
            baseURL: process.env.OIDC_BASE_URL,              // http://localhost/moderate
            issuerBaseURL: process.env.OIDC_ISSUER_BASE_URL, // https://accounts.google.com
            clientID: process.env.OIDC_CLIENT_ID,
            clientSecret: process.env.OIDC_CLIENT_SECRET,
            authorizationParams: {
                response_type: "code",
                scope: "openid profile email",
            },
            getLoginState: (req, optionss) => {
                return { returnTo: `/moderate${optionss.returnTo || req.originalUrl}` };
            }
        })
    );
}

const guard = OIDC_ENABLED ? requiresAuth() : (req, res, next) => next();

const PORT = process.env.MODERATE_PORT || 3100;

// ==============================
// File cache for types (volume)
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
        return types.filter(Boolean).sort();
    } catch {
        return [];
    }
}

function writeTypesToFile(types) {
    const cleaned = Array.from(new Set((types || []).filter(Boolean))).sort();
    fs.writeFileSync(TYPES_FILE, JSON.stringify({ types: cleaned }, null, 2));
}

function mergeTypes(newTypes) {
    const current = readTypesFromFile();
    const merged = Array.from(new Set([...current, ...(newTypes || [])])).sort();
    writeTypesToFile(merged);
}

// ==============================
// RabbitMQ config (ECST)
// ==============================
const RABBIT_HOST = process.env.RABBITMQ_HOST || "rabbitmq";
const RABBIT_PORT = Number(process.env.RABBITMQ_PORT || 5672);
const RABBIT_USER = process.env.RABBITMQ_USER || "guest";
const RABBIT_PASS = process.env.RABBITMQ_PASSWORD || "guest";

const SUBMIT_QUEUE = process.env.SUBMIT_QUEUE || "submit_queue";
const MODERATED_QUEUE = process.env.MODERATED_QUEUE || "moderated_queue";

const TYPE_UPDATE_EXCHANGE = process.env.TYPE_UPDATE_EXCHANGE || "type_update_exchange";
const MOD_TYPE_UPDATE_QUEUE = process.env.MOD_TYPE_UPDATE_QUEUE || "mod_type_update";

// ==============================
// Rabbit state + reconnect
// ==============================
let connection = null;
let channel = null;
let isRabbitConnected = false;

let currentMsg = null;
let currentJoke = null;

async function connectRabbitOnce() {
    connection = await amqp.connect({
        hostname: RABBIT_HOST,
        port: RABBIT_PORT,
        username: RABBIT_USER,
        password: RABBIT_PASS,
        heartbeat: 60,
    });

    connection.on("error", () => {
        isRabbitConnected = false;
    });

    connection.on("close", () => {
        isRabbitConnected = false;
        channel = null;
        connection = null;
    });

    channel = await connection.createChannel();

    await channel.assertQueue(SUBMIT_QUEUE, { durable: true });
    await channel.assertQueue(MODERATED_QUEUE, { durable: true });

    await channel.assertExchange(TYPE_UPDATE_EXCHANGE, "fanout", { durable: true });
    const q = await channel.assertQueue(MOD_TYPE_UPDATE_QUEUE, { durable: true });
    await channel.bindQueue(q.queue, TYPE_UPDATE_EXCHANGE, "");

    await channel.consume(
        q.queue,
        (msg) => {
            if (!msg) return;
            try {
                const payload = JSON.parse(msg.content.toString());
                if (payload.type) mergeTypes([payload.type]);
                if (Array.isArray(payload.types)) mergeTypes(payload.types);
            } catch {
                // ignore malformed
            } finally {
                channel.ack(msg);
            }
        },
        { noAck: false }
    );

    isRabbitConnected = true;
    console.log("✅ RabbitMQ connected (moderate-service)");
}

async function rabbitReconnectLoop() {
    for (; ;) {
        if (!isRabbitConnected) {
            try {
                console.log("🔁 Trying RabbitMQ connection (moderate-service)...");
                await connectRabbitOnce();
            } catch (err) {
                isRabbitConnected = false;
                console.log("❌ RabbitMQ connect failed (moderate-service):", err.message);
            }
        }
        await new Promise((r) => setTimeout(r, 5000));
    }
}

// ==============================
// Routes
// ==============================

// ✅ UI (protected)
app.get("/", guard, (req, res) => {
    res.sendFile(path.join(__dirname, "public", "moderate_index.html"));
});
// Health
app.get("/health", (req, res) => {
    res.json({
        service: "moderate-service",
        status: "running",
        rabbitmq: isRabbitConnected ? "connected" : "disconnected",
    });
});

// Types from file cache
app.get("/types", (req, res) => {
    res.json({ types: readTypesFromFile() });
});

// GET /moderate (protected)
app.get("/moderate", guard, async (req, res) => {
    if (!isRabbitConnected || !channel) {
        return res.status(503).json({ error: "RabbitMQ unavailable" });
    }

    if (currentMsg && currentJoke) {
        return res.json({
            available: true,
            receipt: String(currentMsg.fields.deliveryTag),
            joke: currentJoke,
        });
    }

    try {
        const msg = await channel.get(SUBMIT_QUEUE, { noAck: false });

        if (!msg) {
            return res.json({ available: false, message: "No jokes waiting. Polling..." });
        }

        const payload = JSON.parse(msg.content.toString());
        const joke = {
            setup: payload.setup || "",
            punchline: payload.punchline || "",
            type: payload.type || "",
        };

        currentMsg = msg;
        currentJoke = joke;

        return res.json({
            available: true,
            receipt: String(msg.fields.deliveryTag),
            joke,
        });
    } catch (err) {
        return res.status(500).json({ error: "Failed to read from submit queue", detail: err.message });
    }
});

// POST /moderated (protected)
app.post("/moderated", guard, async (req, res) => {
    if (!isRabbitConnected || !channel) {
        return res.status(503).json({ error: "RabbitMQ unavailable" });
    }

    const { action, receipt, setup, punchline, type } = req.body || {};

    if (!currentMsg || !currentJoke) {
        return res.status(400).json({ error: "No current joke to moderate. Refresh." });
    }

    if (!receipt || String(currentMsg.fields.deliveryTag) !== String(receipt)) {
        return res.status(400).json({ error: "Invalid receipt. Refresh and try again." });
    }

    try {
        if (action === "reject") {
            channel.ack(currentMsg);
            currentMsg = null;
            currentJoke = null;
            return res.json({ status: "rejected" });
        }

        if (!setup || !punchline || !type) {
            return res.status(400).json({
                error: "Missing fields",
                required: ["setup", "punchline", "type"],
            });
        }

        const moderatedPayload = {
            setup: String(setup).trim(),
            punchline: String(punchline).trim(),
            type: String(type).trim(),
            moderatedAt: new Date().toISOString(),
        };

        channel.sendToQueue(MODERATED_QUEUE, Buffer.from(JSON.stringify(moderatedPayload)), {
            persistent: true,
        });

        channel.ack(currentMsg);
        mergeTypes([moderatedPayload.type]);

        currentMsg = null;
        currentJoke = null;

        return res.json({ status: "submitted", moderated: moderatedPayload });
    } catch (err) {
        return res.status(500).json({ error: "Moderation failed", detail: err.message });
    }
});

// Logout: clear app session & return to /moderate
app.get("/logout", (req, res) => {
    res.oidc.logout({ returnTo: process.env.OIDC_BASE_URL });
});

// Start
rabbitReconnectLoop();
app.listen(PORT, () => console.log(`✅ Moderate service running on port ${PORT}`));