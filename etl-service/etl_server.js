require('dotenv').config({ path: '../.env' });

const express = require('express');
const amqp = require('amqplib');
const mysql = require('mysql2/promise');

const app = express();
const PORT = process.env.PORT_ETL || 3300;

let dbPool;
let channel;
let isRabbitMQConnected = false;
let isDbConnected = false;
let connection;
let totalProcessed = 0;
let lastProcessedAt = null;

// Initialize database connection
async function initializeDatabase() {
    try {
        dbPool = mysql.createPool({
            host: process.env.DB_HOST,
            port: process.env.DB_PORT,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            connectionLimit: 10,
            waitForConnections: true,
            queueLimit: 0
        });

        await dbPool.query('SELECT 1');
        isDbConnected = true;
        console.log('Database connection established');

    } catch (error) {
        console.error('Database connection failed:', error.message);
        isDbConnected = false;
    }
}

// Initialize RabbitMQ connection
async function initializeRabbitMQ() {
    const maxRetries = 10; // More retries for consumer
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

            // Assert the same durable queue
            await channel.assertQueue(process.env.RABBITMQ_QUEUE, {
                durable: true
            });

            // Set prefetch to 1 for fair dispatch
            await channel.prefetch(1);

            isRabbitMQConnected = true;
            console.log('Connected to RabbitMQ, ready to consume');

            // Start consuming messages
            await startConsuming();

            // Handle connection events
            connection.on('close', () => {
                console.log('RabbitMQ connection closed, attempting to reconnect...');
                isRabbitMQConnected = false;
                channel = null;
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
                console.log(`Retrying in 10 seconds...`);
                await new Promise(resolve => setTimeout(resolve, 10000));
            } else {
                console.error('Max retries reached. Consumer will keep trying...');
                isRabbitMQConnected = false;
                setTimeout(initializeRabbitMQ, 30000); // Try again in 30 seconds
            }
        }
    }
}

// Start consuming messages from queue
async function startConsuming() {
    try {
        await channel.consume(process.env.RABBITMQ_QUEUE, async (message) => {
            if (message) {
                try {
                    const jokeMessage = JSON.parse(message.content.toString());
                    console.log(`Received joke: ${jokeMessage.setup.substring(0, 50)}...`);

                    // Process the message (insert into DB)
                    await processJokeMessage(jokeMessage);

                    // Acknowledge successful processing
                    channel.ack(message);
                    totalProcessed++;
                    lastProcessedAt = new Date().toISOString();

                    console.log(`Processed joke ${totalProcessed}: ${jokeMessage.type}`);

                } catch (error) {
                    console.error('Error processing message:', error.message);

                    // Negative acknowledgment - requeue the message
                    channel.nack(message, false, true); // requeue = true
                    console.log('Message requeued for retry');
                }
            }
        }, {
            noAck: false // Manual acknowledgment
        });

        console.log(`👂 Started consuming from queue: ${process.env.RABBITMQ_QUEUE}`);

    } catch (error) {
        console.error('Error starting consumer:', error);
    }
}

// Process a joke message (insert into database)
async function processJokeMessage(joke) {
    if (!isDbConnected) {
        throw new Error('Database not connected');
    }

    try {
        // Check if joke already exists (idempotency check)
        const [existing] = await dbPool.query(
            'SELECT id FROM jokes WHERE setup = ? AND punchline = ? AND type = ?',
            [joke.setup, joke.punchline, joke.type]
        );

        if (existing.length > 0) {
            console.log(`Skipping duplicate joke: ${joke.setup.substring(0, 30)}...`);
            return { skipped: true, reason: 'duplicate' };
        }

        // Insert new joke
        const [result] = await dbPool.query(
            'INSERT INTO jokes (setup, punchline, type) VALUES (?, ?, ?)',
            [joke.setup, joke.punchline, joke.type]
        );
        
        return {
            inserted: true,
            id: result.insertId,
            setup: joke.setup,
            type: joke.type
        };

    } catch (error) {
        console.error('Database insert error:', error.message);
        throw error;
    }
}

// Health check endpoint
app.get('/health', (req, res) => {
    const health = {
        service: 'etl-service',
        status: 'running',
        port: PORT,
        timestamp: new Date().toISOString(),
        rabbitmq: isRabbitMQConnected ? 'connected' : 'disconnected',
        database: isDbConnected ? 'connected' : 'disconnected',
        queue: process.env.RABBITMQ_QUEUE,
        metrics: {
            totalProcessed,
            lastProcessedAt,
            processingRate: lastProcessedAt ? 'active' : 'idle'
        }
    };
    res.json(health);
});

// Manual process endpoint (for testing)
app.post('/process-one', async (req, res) => {
    if (!isRabbitMQConnected || !channel) {
        return res.status(503).json({ error: 'RabbitMQ not connected' });
    }

    try {
        const message = await channel.get(process.env.RABBITMQ_QUEUE, { noAck: false });

        if (message) {
            const jokeMessage = JSON.parse(message.content.toString());
            const result = await processJokeMessage(jokeMessage);
            channel.ack(message);

            res.json({
                message: 'Processed one message',
                joke: jokeMessage,
                result,
                queueLength: 'decremented'
            });
        } else {
            res.json({
                message: 'No messages in queue',
                queueLength: 'empty'
            });
        }

    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Start the service
async function startService() {
    await initializeDatabase();
    await initializeRabbitMQ();

    app.listen(PORT, () => {
        console.log(`ETL service running on port ${PORT}`);
        console.log(`RabbitMQ: ${isRabbitMQConnected ? 'Connected' : 'Disconnected'}`);
        console.log(`Database: ${isDbConnected ? 'Connected' : 'Disconnected'}`);
        console.log(`Queue: ${process.env.RABBITMQ_QUEUE}`);
        console.log(`Health check: http://localhost:${PORT}/health`);
    });
}

startService().catch(error => {
    console.error('Failed to start service:', error);
    process.exit(1);
});