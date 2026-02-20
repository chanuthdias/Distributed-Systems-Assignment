require('dotenv').config({ path: '../.env' });

const express = require('express');
const app = express();
const amqp = require('amqplib');

app.use(express.json());

const PORT = process.env.PORT_SUBMIT || 3200;



let channel;
let isRabbitMQConnected = false;
let connection;

// Initialize RabbitMQ connection with retry logic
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

            // Assert a durable queue
            await channel.assertQueue(process.env.RABBITMQ_QUEUE, {
                durable: true  // Queue survives RabbitMQ restart
            });

            isRabbitMQConnected = true;
            console.log('Connected to RabbitMQ and queue asserted');

            // Handle connection close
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

            if (retryCount < maxRetries) {
                console.log(`Retrying in 5 seconds...`);
                await new Promise(resolve => setTimeout(resolve, 5000));
            } else {
                console.error('Max retries reached. Starting service without RabbitMQ connection.');
                isRabbitMQConnected = false;
            }
        }
    }
}

// Health check endpoint
app.get('/health', (req, res) => {
    const health = {
        service: 'submit-service',
        status: 'running',
        port: PORT,
        timestamp: new Date().toISOString(),
        rabbitmq: isRabbitMQConnected ? 'connected' : 'disconnected',
        queue: process.env.RABBITMQ_QUEUE
    };
    res.json(health);
});

// Submit a joke (now publishes to RabbitMQ)
app.post('/submit', async (req, res) => {
    const { setup, punchline, type } = req.body;

    if (!setup || !punchline || !type) {
        return res.status(400).json({
            error: 'Missing fields',
            required: ['setup', 'punchline', 'type'],
            received: { setup, punchline, type }
        });
    }

    if (setup.length > 300 || punchline.length > 300) {
        return res.status(400).json({
            error: 'Setup and punchline must be 300 characters or less'
        });
    }

    if (!isRabbitMQConnected) {
        return res.status(503).json({
            error: 'Service temporarily unavailable',
            message: 'RabbitMQ connection not established',
            suggestion: 'Try again in a few moments'
        });
    }

    try {
        const jokeMessage = {
            setup: setup.trim(),
            punchline: punchline.trim(),
            type: type.trim(),
            submittedAt: new Date().toISOString(),
            messageId: Date.now().toString() + Math.random().toString(36).substr(2, 9)
        };

        // Publish to RabbitMQ with persistent flag
        const messageBuffer = Buffer.from(JSON.stringify(jokeMessage));
        const published = channel.sendToQueue(
            process.env.RABBITMQ_QUEUE,
            messageBuffer,
            { persistent: true }  // Message survives RabbitMQ restart
        );

        if (published) {
            console.log(`Published joke to queue: ${jokeMessage.setup.substring(0, 50)}...`);

            res.status(202).json({  // 202 Accepted (processing, not completed)
                message: 'Joke submitted for processing',
                status: 'queued',
                joke: {
                    setup: jokeMessage.setup,
                    punchline: jokeMessage.punchline,
                    type: jokeMessage.type
                },
                queue: process.env.RABBITMQ_QUEUE,
                submittedAt: jokeMessage.submittedAt
            });
        } else {
            res.status(503).json({
                error: 'Message could not be published',
                message: 'Queue might be full or channel closed'
            });
        }

    } catch (error) {
        console.error('Error publishing to RabbitMQ:', error);

        if (error.code === 'ECONNREFUSED' || error.message.includes('Connection')) {
            isRabbitMQConnected = false;
            return res.status(503).json({
                error: 'RabbitMQ connection lost',
                message: 'Service will attempt to reconnect'
            });
        }

        res.status(500).json({
            error: 'Message broker error',
            details: error.message
        });
    }
});

// Get types (now reads from local cache or returns error)
// Add at top with other variables
let cachedTypes = [];
let typesLastUpdated = null;

// Update /types endpoint in submit-service
app.get('/types', async (req, res) => {
    // Return cached types if available and recent (less than 5 minutes old)
    if (cachedTypes.length > 0 && typesLastUpdated &&
        (Date.now() - new Date(typesLastUpdated).getTime() < 300000)) {
        return res.json({
            types: cachedTypes,
            source: 'cache',
            cachedAt: typesLastUpdated,
            count: cachedTypes.length,
            message: 'From cache (joke-service might be unavailable)'
        });
    }

    // Try to get fresh types from joke-service
    try {
        const jokeServiceUrl = `http://joke-service:3000/types`;
        const response = await fetch(jokeServiceUrl, { timeout: 5000 });

        if (response.ok) {
            const data = await response.json();
            cachedTypes = data.types || [];
            typesLastUpdated = new Date().toISOString();

            return res.json({
                types: cachedTypes,
                source: 'joke-service',
                fetchedAt: typesLastUpdated,
                count: cachedTypes.length
            });
        }
    } catch (error) {
        console.log('Joke-service unavailable, using cache or empty:', error.message);
    }

    // Fallback to cache or empty array
    if (cachedTypes.length > 0) {
        res.json({
            types: cachedTypes,
            source: 'stale-cache',
            cachedAt: typesLastUpdated,
            count: cachedTypes.length,
            warning: 'Joke-service unavailable, showing stale cache'
        });
    } else {
        res.json({
            types: [],
            source: 'none',
            warning: 'No types available - joke-service is down and no cache exists'
        });
    }
});

// Add a manual cache update endpoint
app.post('/cache/update-types', async (req, res) => {
    try {
        const jokeServiceUrl = `http://joke-service:3000/types`;
        const response = await fetch(jokeServiceUrl, { timeout: 5000 });

        if (response.ok) {
            const data = await response.json();
            cachedTypes = data.types || [];
            typesLastUpdated = new Date().toISOString();

            res.json({
                success: true,
                message: 'Types cache updated',
                count: cachedTypes.length,
                updatedAt: typesLastUpdated
            });
        } else {
            res.status(503).json({
                success: false,
                message: 'Failed to fetch types from joke-service'
            });
        }
    } catch (error) {
        res.status(503).json({
            success: false,
            message: 'Joke-service unavailable',
            error: error.message
        });
    }
});

// Reconnection endpoint
app.post('/reconnect', async (req, res) => {
    console.log('Manual RabbitMQ reconnection attempt triggered');
    try {
        if (connection) {
            await connection.close();
        }
        await initializeRabbitMQ();
        res.json({
            success: isRabbitMQConnected,
            message: isRabbitMQConnected ? 'Reconnected successfully' : 'Reconnection failed'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Start the service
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