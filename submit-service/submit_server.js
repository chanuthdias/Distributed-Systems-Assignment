require('dotenv').config({ path: '../.env' });

const express = require('express');
const app = express();
const amqp = require('amqplib');
const cors = require('cors');
const fetch = require('node-fetch');
const mysql = require('mysql2/promise');
const fs = require('fs');
const axios = require('axios');

const CACHE_PATH = '/cache/types.json';

app.use(express.json());
app.use(cors());

const PORT = process.env.PORT_SUBMIT || 3200;

// MySQL connection pool
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

let channel;
let isRabbitMQConnected = false;
let connection;

// ---------------- RabbitMQ Initialization ----------------
async function initializeRabbitMQ() {
    const maxRetries = 5;
    let retryCount = 0;

    while (retryCount < maxRetries) {
        try {
            console.log(`Attempting RabbitMQ connection (attempt ${retryCount + 1}/${maxRetries})...`);

            connection = await amqp.connect({
                hostname: process.env.RABBITMQ_HOST,
                port: process.env.RABBITMQ_PORT,
                username: process.env.RABBITMQ_USER,
                password: process.env.RABBITMQ_PASSWORD,
                heartbeat: 60
            });

            channel = await connection.createChannel();
            await channel.assertQueue(process.env.RABBITMQ_QUEUE, { durable: true });

            isRabbitMQConnected = true;
            console.log('Connected to RabbitMQ and queue asserted');

            connection.on('close', () => {
                console.log('RabbitMQ connection closed, attempting to reconnect...');
                isRabbitMQConnected = false;
                setTimeout(initializeRabbitMQ, 5000);
            });

            connection.on('error', (err) => {
                console.error('RabbitMQ connection error:', err.message);
                isRabbitMQConnected = false;
            });

            return;
        } catch (error) {
            retryCount++;
            console.error(`RabbitMQ connection failed (attempt ${retryCount}/${maxRetries}):`, error.message);
            if (retryCount < maxRetries) await new Promise(r => setTimeout(r, 5000));
            else {
                console.error('Max retries reached. Starting service without RabbitMQ connection.');
                isRabbitMQConnected = false;
            }
        }
    }
}

// ---------------- Health Check ----------------
app.get('/health', async (req, res) => {
    const health = {
        service: 'submit-service',
        status: 'running',
        port: PORT,
        timestamp: new Date().toISOString(),
        rabbitmq: isRabbitMQConnected ? 'connected' : 'disconnected',
        queue: process.env.RABBITMQ_QUEUE,
        uptime: process.uptime(),
        memoryUsage: process.memoryUsage().rss
    };
    res.json(health);
});

// ---------------- Submit Joke ----------------
app.post('/submit', async (req, res) => {
    try {
        const { setup, punchline, type } = req.body;
        const cleanedSetup = setup?.trim();
        const cleanedPunchline = punchline?.trim();
        const cleanedType = type?.trim();

        // Validate required fields
        if (!cleanedSetup || !cleanedPunchline || !cleanedType) {
            return res.status(400).json({
                error: 'Missing fields. All fields are required',
                required: ['setup', 'punchline', 'type'],
                received: { setup, punchline, type }
            });
        }

        // Length limits
        if (cleanedSetup.length > 300 || cleanedPunchline.length > 300) {
            return res.status(400).json({ error: 'Setup and punchline must be 300 characters or less' });
        }

        if (cleanedType.length < 3 || cleanedType.length > 50) {
            return res.status(400).json({ error: 'Type must be between 3-50 characters', received: { type } });
        }

        // Alphanumeric validation
        const alphaNumRegex = /^[a-zA-Z0-9 !?]+$/;
        if (!alphaNumRegex.test(cleanedSetup) || !alphaNumRegex.test(cleanedPunchline) || !alphaNumRegex.test(cleanedType)) {
            return res.status(400).json({ error: 'Setup, Punchline and Type must contain only letters, numbers, and spaces' });
        }

        // Check for duplicates in DB
        const [existing] = await pool.query(
            'SELECT id FROM jokes WHERE setup = ? AND punchline = ? AND type = ?',
            [cleanedSetup, cleanedPunchline, cleanedType]
        );

        if (existing.length > 0) {
            return res.status(409).json({ error: 'This joke already exists' });
        }

        // Check RabbitMQ connection
        if (!isRabbitMQConnected) {
            return res.status(503).json({
                error: 'Service temporarily unavailable',
                message: 'RabbitMQ connection not established',
                suggestion: 'Try again in a few moments'
            });
        }

        // Publish to RabbitMQ
        const jokeMessage = {
            setup: cleanedSetup,
            punchline: cleanedPunchline,
            type: cleanedType,
            submittedAt: new Date().toISOString(),
            messageId: Date.now().toString() + Math.random().toString(36).substr(2, 9)
        };

        const messageBuffer = Buffer.from(JSON.stringify(jokeMessage));
        const published = channel.sendToQueue(process.env.RABBITMQ_QUEUE, messageBuffer, { persistent: true });

        if (published) {
            console.log(`Published joke to queue: ${jokeMessage.setup.substring(0, 50)}...`);
            return res.status(202).json({
                message: 'Joke submitted for processing',
                status: 'queued',
                joke: jokeMessage,
                queue: process.env.RABBITMQ_QUEUE,
                submittedAt: jokeMessage.submittedAt
            });
        } else {
            return res.status(503).json({ error: 'Message could not be published', message: 'Queue might be full or channel closed' });
        }

    } catch (error) {
        console.error('Error in /submit:', error);
        res.status(500).json({ error: 'Server error', details: error.message });
    }
});

// ---------------- Types & Cache ----------------
let cachedTypes = [];
let typesLastUpdated = null;

app.get('/types', async (req, res) => {
    console.log('GET /types requested');

    try {
        // Attempt fetch from joke-service (network first)
        const response = await axios.get('http://joke-service:3000/types', {
            timeout: 3000
        });

        const typesData = response.data.types || [];

        // Save to persistent cache file
        fs.writeFileSync(CACHE_PATH, JSON.stringify(typesData, null, 2));

        console.log(`Types cache refreshed at ${new Date().toISOString()}`);

        return res.json({
            types: typesData,
            source: 'joke-service',
            refreshedAt: new Date().toISOString(),
            count: typesData.length
        });

    } catch (error) {

        console.log('Joke-service unreachable. Attempting cache fallback...');

        // Fallback to cache
        if (fs.existsSync(CACHE_PATH)) {
            const cachedTypes = JSON.parse(
                fs.readFileSync(CACHE_PATH, 'utf8')
            );

            console.log('Using cached types – joke-service unreachable');

            return res.json({
                types: cachedTypes,
                source: 'cache',
                cachedAt: new Date().toISOString(),
                count: cachedTypes.length
            });
        }

        console.log('No cache file found – returning empty list');

        return res.json({
            types: [],
            source: 'none',
            warning: 'No cache and joke-service unavailable',
            count: 0
        });
    }
});

app.post('/cache/update-types', async (req, res) => {
    try {
        const response = await fetch(`http://joke-service:3000/types`);
        if (response.ok) {
            const data = await response.json();
            cachedTypes = data.types || [];
            typesLastUpdated = new Date().toISOString();
            return res.json({ success: true, message: 'Types cache updated', count: cachedTypes.length, updatedAt: typesLastUpdated });
        }
        res.status(503).json({ success: false, message: 'Failed to fetch types from joke-service' });
    } catch (error) {
        res.status(503).json({ success: false, message: 'Joke-service unavailable', error: error.message });
    }
});

// ---------------- Manual RabbitMQ Reconnect ----------------
app.post('/reconnect', async (req, res) => {
    console.log('Manual RabbitMQ reconnection attempt triggered');
    try {
        if (connection) await connection.close();
        await initializeRabbitMQ();
        res.json({ success: isRabbitMQConnected, message: isRabbitMQConnected ? 'Reconnected successfully' : 'Reconnection failed' });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ---------------- Start Server ----------------
async function startService() {
    await initializeRabbitMQ();
    app.listen(PORT, () => {
        console.log(`Submit service running on port ${PORT}`);
        console.log(`RabbitMQ: ${isRabbitMQConnected ? 'Connected' : 'Disconnected'}`);
        console.log(`Queue: ${process.env.RABBITMQ_QUEUE}`);
        console.log(`Health check: http://localhost:${PORT}/health`);
        console.log(`Management UI: http://localhost:15672 (guest/guest)`);
    });
}

startService().catch(error => {
    console.error('Failed to start service:', error);
    process.exit(1);
});