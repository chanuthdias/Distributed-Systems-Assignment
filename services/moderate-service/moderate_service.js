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

// Type update pub/sub exchange + this service’s unique queue
const TYPE_UPDATE_EXCHANGE = process.env.TYPE_UPDATE_EXCHANGE || "type_update_exchange";
const MOD_TYPE_UPDATE_QUEUE = process.env.MOD_TYPE_UPDATE_QUEUE || "mod_type_update";

// ==============================
// Rabbit state + reconnect
// ==============================
let connection = null;
let channel = null;
let isRabbitConnected = false;

// IMPORTANT: store the *actual* message object so ack works reliably
let currentMsg = null;
let currentJoke = null;

async function connectRabbitOnce() {
    connection = await amqp.connect({
        hostname: RABBIT_HOST,
        port: RABBIT_PORT,
        username: RABBIT_USER,
        password: RABBIT_PASS,
        heartbeat: 60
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

    // queues for ECST flow
    await channel.assertQueue(SUBMIT_QUEUE, { durable: true });
    await channel.assertQueue(MODERATED_QUEUE, { durable: true });

    // pub/sub for type updates
    await channel.assertExchange(TYPE_UPDATE_EXCHANGE, "fanout", { durable: true });
    const q = await channel.assertQueue(MOD_TYPE_UPDATE_QUEUE, { durable: true });
    await channel.bindQueue(q.queue, TYPE_UPDATE_EXCHANGE, "");

    // consume type_update events and update file cache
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
// Routes (Option 4 requirements)
// ==============================

// UI
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "moderate_index.html"));
});

// Health (useful for demo)
app.get("/health", (req, res) => {
    res.json({
        service: "moderate-service",
        status: "running",
        rabbitmq: isRabbitConnected ? "connected" : "disconnected"
    });
});

// 5c) GET /types: returns types from file cache
app.get("/types", (req, res) => {
    res.json({ types: readTypesFromFile() });
});

// 5a) GET /moderate: gets one joke from submit queue if available, else none
app.get("/moderate", async (req, res) => {
    if (!isRabbitConnected || !channel) {
        return res.status(503).json({ error: "RabbitMQ unavailable" });
    }

    // If we already have one pending moderation, return it again
    if (currentMsg && currentJoke) {
        return res.json({
            available: true,
            receipt: String(currentMsg.fields.deliveryTag),
            joke: currentJoke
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
            type: payload.type || ""
        };

        currentMsg = msg;
        currentJoke = joke;

        return res.json({
            available: true,
            receipt: String(msg.fields.deliveryTag),
            joke
        });
    } catch (err) {
        return res.status(500).json({ error: "Failed to read from submit queue", detail: err.message });
    }
});

// 5b) POST /moderated: submit or reject
app.post("/moderated", async (req, res) => {
    if (!isRabbitConnected || !channel) {
        return res.status(503).json({ error: "RabbitMQ unavailable" });
    }

    const { action, receipt, setup, punchline, type } = req.body || {};

    if (!currentMsg || !currentJoke) {
        return res.status(400).json({ error: "No current joke to moderate. Refresh /moderate." });
    }

    if (!receipt || String(currentMsg.fields.deliveryTag) !== String(receipt)) {
        return res.status(400).json({ error: "Invalid receipt. Refresh and try again." });
    }

    try {
        if (action === "reject") {
            // deletion = ack without publishing moderated event
            channel.ack(currentMsg);
            currentMsg = null;
            currentJoke = null;
            return res.json({ status: "rejected" });
        }

        // submit
        if (!setup || !punchline || !type) {
            return res.status(400).json({
                error: "Missing fields",
                required: ["setup", "punchline", "type"]
            });
        }

        const moderatedPayload = {
            setup: String(setup).trim(),
            punchline: String(punchline).trim(),
            type: String(type).trim(),
            moderatedAt: new Date().toISOString()
        };

        channel.sendToQueue(MODERATED_QUEUE, Buffer.from(JSON.stringify(moderatedPayload)), {
            persistent: true
        });

        // ack original submit message after publish
        channel.ack(currentMsg);

        // optimistic type cache update
        mergeTypes([moderatedPayload.type]);

        currentMsg = null;
        currentJoke = null;

        return res.json({ status: "submitted", moderated: moderatedPayload });
    } catch (err) {
        return res.status(500).json({ error: "Moderation failed", detail: err.message });
    }
});

// Start reconnect loop + server
rabbitReconnectLoop();
app.listen(PORT, () => console.log(`✅ Moderate service running on port ${PORT}`));

/*
===========================================================
OIDC AUTH (UNCOMMENT LATER)
===========================================================

1) npm install express-openid-connect
2) Add these env vars:
   OIDC_ENABLED=true
   OIDC_SECRET=LONG_RANDOM_SECRET
   OIDC_BASE_URL=http://localhost   (or your kong public URL)
   OIDC_ISSUER_BASE_URL=https://YOUR_PROVIDER_DOMAIN
   OIDC_CLIENT_ID=...
   OIDC_CLIENT_SECRET=...

3) Then UNCOMMENT the block below and wrap routes with guard.

const { auth, requiresAuth } = require("express-openid-connect");

const OIDC_ENABLED = (process.env.OIDC_ENABLED || "true").toLowerCase() === "true";
if (OIDC_ENABLED) {
  app.use(
    auth({
      authRequired: false,
      auth0Logout: true,
      secret: process.env.OIDC_SECRET,
      baseURL: process.env.OIDC_BASE_URL,
      issuerBaseURL: process.env.OIDC_ISSUER_BASE_URL,
      clientID: process.env.OIDC_CLIENT_ID,
      clientSecret: process.env.OIDC_CLIENT_SECRET,
      authorizationParams: { response_type: "code", scope: "openid profile email" }
    })
  );
}

const guard = OIDC_ENABLED ? requiresAuth() : (req, res, next) => next();

Then change:
app.get("/", ...) -> app.get("/", guard, ...)
app.get("/types", ...) -> app.get("/types", guard, ...)
app.get("/moderate", ...) -> app.get("/moderate", guard, ...)
app.post("/moderated", ...) -> app.post("/moderated", guard, ...)

===========================================================
*/