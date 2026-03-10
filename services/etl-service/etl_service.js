require("dotenv").config();
const express = require("express");
const amqp = require("amqplib");
const db = require("./db");

const app = express();
const PORT = process.env.ETL_PORT || 3300;

const RABBITMQ_HOST = process.env.RABBITMQ_HOST || "rabbitmq";
const RABBITMQ_PORT = process.env.RABBITMQ_PORT || 5672;
const RABBITMQ_USER = process.env.RABBITMQ_USER || "guest";
const RABBITMQ_PASSWORD = process.env.RABBITMQ_PASSWORD || "guest";
const MODERATED_QUEUE = process.env.MODERATED_QUEUE || "moderated_queue";
const TYPE_UPDATE_EXCHANGE = process.env.TYPE_UPDATE_EXCHANGE || "type_update_exchange";

const RABBIT_URL = `amqp://${RABBITMQ_USER}:${RABBITMQ_PASSWORD}@${RABBITMQ_HOST}:${RABBITMQ_PORT}`;

let channel;
let connection;
let isRabbitMQConnected = false;
let isDbConnected = false;
let totalProcessed = 0;

// Initialize database
async function initDB() {
    try {
        await db.initDB();
        isDbConnected = true;
        console.log("✅ ETL database connected");
    } catch (err) {
        console.error("❌ ETL database connection failed:", err.message);
        process.exit(1);
    }
}

// Initialize RabbitMQ
async function initRabbitMQ() {
    try {
        connection = await amqp.connect(RABBIT_URL);
        channel = await connection.createChannel();

        await channel.assertQueue(MODERATED_QUEUE, { durable: true });
        await channel.assertExchange(TYPE_UPDATE_EXCHANGE, "fanout", { durable: true });
        channel.prefetch(1);

        console.log(`👂 ETL consuming from queue: ${MODERATED_QUEUE}`);

        channel.consume(
            MODERATED_QUEUE,
            async (msg) => {
                if (!msg) return;

                try {
                    const joke = JSON.parse(msg.content.toString());
                    console.log(`📥 Received: ${String(joke.setup || "").substring(0, 50)}...`);

                    if (!isDbConnected) {
                        throw new Error("Database not connected");
                    }

                    const exists = await db.checkDuplicate(joke.setup, joke.punchline);
                    if (exists) {
                        console.log("⚠️ Duplicate joke, skipping");
                        channel.ack(msg);
                        return;
                    }

                    await db.insertJoke(joke.setup, joke.punchline, joke.type);

                    const types = await db.getTypes();
                    channel.publish(
                        TYPE_UPDATE_EXCHANGE,
                        "",
                        Buffer.from(JSON.stringify({ types })),
                        { persistent: true }
                    );

                    console.log(`📢 Published type update (${types.length} types)`);

                    channel.ack(msg);
                    totalProcessed++;
                    console.log(`✅ Processed joke #${totalProcessed}`);
                } catch (err) {
                    console.error("❌ Processing error:", err.message);
                    channel.nack(msg, false, true);
                }
            },
            { noAck: false }
        );

        isRabbitMQConnected = true;

        connection.on("close", () => {
            isRabbitMQConnected = false;
            setTimeout(initRabbitMQ, 5000);
        });
    } catch (err) {
        console.error("❌ RabbitMQ connection failed:", err.message);
        setTimeout(initRabbitMQ, 5000);
    }
}

// Health check
app.get("/health", (req, res) => {
    res.json({
        service: "etl-service",
        status: "running",
        rabbitmq: isRabbitMQConnected ? "connected" : "disconnected",
        database: isDbConnected ? "connected" : "disconnected",
        processed: totalProcessed,
    });
});

// Start
async function start() {
    await initDB();
    await initRabbitMQ();

    app.listen(PORT, "0.0.0.0", () => {
        console.log(`⚙️ ETL service running on port ${PORT}`);
    });
}

start().catch(console.error);