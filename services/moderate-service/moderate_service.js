require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const amqp = require("amqplib");
const { auth, requiresAuth } = require("express-openid-connect");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));
app.set("trust proxy", true);

const OIDC_ENABLED = (process.env.OIDC_ENABLED || "true").toLowerCase() === "true";
const OIDC_COOKIE_SECURE = (process.env.OIDC_COOKIE_SECURE || "false").toLowerCase() === "true";
const PUBLIC_BASE_URL = String(process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");

if (OIDC_ENABLED && !PUBLIC_BASE_URL) {
    throw new Error("PUBLIC_BASE_URL must be set when OIDC_ENABLED=true");
}

const OIDC_BASE_URL = `${PUBLIC_BASE_URL}/moderate`;

if (OIDC_ENABLED) {
    app.use(
        auth({
            authRequired: false,
            auth0Logout: false,
            secret: process.env.OIDC_SECRET,
            baseURL: OIDC_BASE_URL,
            issuerBaseURL: process.env.OIDC_ISSUER_BASE_URL,
            clientID: process.env.OIDC_CLIENT_ID,
            clientSecret: process.env.OIDC_CLIENT_SECRET,
            session: {
                rolling: false,
                absoluteDuration: 60,
                cookie: {
                    httpOnly: true,
                    sameSite: "Lax",
                    secure: OIDC_COOKIE_SECURE,
                },
            },
            authorizationParams: {
                response_type: "code",
                scope: "openid profile email",
            },
            getLoginState: (req, options) => {
                return { returnTo: `/moderate${options.returnTo || req.originalUrl}` };
            },
        })
    );
}

const guard = OIDC_ENABLED ? requiresAuth() : (req, res, next) => next();
const PORT = process.env.MODERATE_PORT || 3100;

const CACHE_DIR = process.env.CACHE_DIR || "/app/cache";
const TYPES_FILE = path.join(CACHE_DIR, "types.json");

fs.mkdirSync(CACHE_DIR, { recursive: true });
if (!fs.existsSync(TYPES_FILE)) {
    fs.writeFileSync(TYPES_FILE, JSON.stringify({ types: [] }, null, 2));
}

function normalizeTypes(types) {
    return Array.from(
        new Set((types || []).map((t) => String(t || "").trim()).filter(Boolean))
    ).sort();
}

function readTypesFromFile() {
    try {
        const json = JSON.parse(fs.readFileSync(TYPES_FILE, "utf-8"));
        return normalizeTypes(json.types);
    } catch {
        return [];
    }
}

function writeTypesToFile(types) {
    fs.writeFileSync(
        TYPES_FILE,
        JSON.stringify({ types: normalizeTypes(types) }, null, 2)
    );
}

function mergeTypes(newTypes) {
    writeTypesToFile([...readTypesFromFile(), ...(newTypes || [])]);
}

const RABBIT_HOST = process.env.RABBITMQ_HOST || "rabbitmq";
const RABBIT_PORT = Number(process.env.RABBITMQ_PORT || 5672);
const RABBIT_USER = process.env.RABBITMQ_USER || "guest";
const RABBIT_PASS = process.env.RABBITMQ_PASSWORD || "guest";

const SUBMIT_QUEUE = process.env.SUBMIT_QUEUE || "submit_queue";
const MODERATED_QUEUE = process.env.MODERATED_QUEUE || "moderated_queue";
const TYPE_UPDATE_EXCHANGE = process.env.TYPE_UPDATE_EXCHANGE || "type_update_exchange";
const MOD_TYPE_UPDATE_QUEUE = process.env.MOD_TYPE_UPDATE_QUEUE || "mod_type_update";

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

app.get("/", guard, (req, res) => {
    res.sendFile(path.join(__dirname, "public", "moderate_index.html"));
});

app.get("/health", (req, res) => {
    res.json({
        service: "moderate-service",
        status: "running",
        rabbitmq: isRabbitConnected ? "connected" : "disconnected",
        oidc_enabled: OIDC_ENABLED,
        oidc_base_url: OIDC_ENABLED ? OIDC_BASE_URL : null,
    });
});

app.get("/types", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ types: readTypesFromFile() });
});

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
            setup: String(payload.setup || "").trim(),
            punchline: String(payload.punchline || "").trim(),
            type: String(payload.type || "").trim(),
        };

        currentMsg = msg;
        currentJoke = joke;

        return res.json({
            available: true,
            receipt: String(msg.fields.deliveryTag),
            joke,
        });
    } catch (err) {
        return res.status(500).json({
            error: "Failed to read from submit queue",
            detail: err.message,
        });
    }
});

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

        const cleanSetup = String(setup || "").trim();
        const cleanPunchline = String(punchline || "").trim();
        const cleanType = String(type || "").trim();

        if (!cleanSetup || !cleanPunchline || !cleanType) {
            return res.status(400).json({
                error: "Missing fields",
                required: ["setup", "punchline", "type"],
            });
        }

        const moderatedPayload = {
            setup: cleanSetup,
            punchline: cleanPunchline,
            type: cleanType,
            moderatedAt: new Date().toISOString(),
        };

        channel.sendToQueue(
            MODERATED_QUEUE,
            Buffer.from(JSON.stringify(moderatedPayload)),
            { persistent: true }
        );

        channel.ack(currentMsg);
        mergeTypes([moderatedPayload.type]);

        currentMsg = null;
        currentJoke = null;

        return res.json({ status: "submitted", moderated: moderatedPayload });
    } catch (err) {
        return res.status(500).json({ error: "Moderation failed", detail: err.message });
    }
});

rabbitReconnectLoop();
app.listen(PORT, "0.0.0.0", () => {
    console.log(`✅ Moderate service running on port ${PORT}`);
});