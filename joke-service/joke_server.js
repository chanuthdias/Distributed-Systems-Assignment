require('dotenv').config({ path: '../.env' });

const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');

const app = express();
app.use(cors());
const PORT = process.env.PORT_JOKE || 3000;

let pool;
let isDbConnected = false;

// Health check endpoint
app.get('/health', async (req, res) => {
    const serviceHealth = {
        service: 'joke-service',
        status: 'running',
        port: PORT,
        timestamp: new Date().toISOString(),
        database: isDbConnected ? 'connected' : 'disconnected'
    };

    if (isDbConnected) {
        try {
            const [result] = await pool.query('SELECT 1 as alive');
            serviceHealth.database = result[0].alive === 1 ? 'healthy' : 'unhealthy';
        } catch (error) {
            serviceHealth.database = 'error';
            serviceHealth.dbError = error.message;
        }
    }

    res.json(serviceHealth);
});

// Initialize database connection with retry logic
async function initializeDatabase() {
    const maxRetries = 5;
    let retryCount = 0;

    while (retryCount < maxRetries) {
        try {
            pool = mysql.createPool({
                host: process.env.DB_HOST,
                port: process.env.DB_PORT,
                user: process.env.DB_USER,
                password: process.env.DB_PASSWORD,
                database: process.env.DB_NAME,
                connectionLimit: 10,
                waitForConnections: true,
                queueLimit: 0,
                enableKeepAlive: true,
                keepAliveInitialDelay: 10000
            });

            // Test connection
            await pool.query('SELECT 1');
            isDbConnected = true;
            console.log('Database connection established');
            return;

        } catch (error) {
            retryCount++;
            console.error(`Database connection failed (attempt ${retryCount}/${maxRetries}):`, error.message);

            if (retryCount < maxRetries) {
                console.log(`Retrying in 5 seconds...`);
                await new Promise(resolve => setTimeout(resolve, 5000));
            } else {
                console.error('Max retries reached. Starting service without database connection.');
                isDbConnected = false;
            }
        }
    }
}

app.get('/joke/:type', async (req, res) => {
    const { type } = req.params;
    let { count } = req.query;

    if (!isDbConnected) {
        return res.status(503).json({
            error: 'Service temporarily unavailable',
            message: 'Database connection not established'
        });
    }

    try {
        // Default count = 1
        count = parseInt(count) || 1;

        // Prevent abuse
        if (count < 1) count = 1;
        if (count > 20) count = 20; // limit to 20 max

        let query;
        let params = [];

        if (type.toLowerCase() === 'any') {
            query = `
                SELECT setup, punchline, type 
                FROM jokes 
                ORDER BY RAND() 
                LIMIT ?
            `;
            params = [count];
        } else {
            query = `
                SELECT setup, punchline, type 
                FROM jokes 
                WHERE type = ? 
                ORDER BY RAND() 
                LIMIT ?
            `;
            params = [type, count];
        }

        const [rows] = await pool.query(query, params);

        if (!rows.length) {
            return res.status(404).json({
                error: 'No jokes found',
                type: type,
                suggestion: 'Try GET /types to see available joke types'
            });
        }

        res.json({
            countRequested: count,
            countReturned: rows.length,
            jokes: rows.map(row => ({
                setup: row.setup,
                punchline: row.punchline,
                type: row.type
            })),
            fetchedAt: new Date().toISOString()
        });

    } catch (error) {
        console.error('Error fetching jokes:', error);

        if (error.code === 'ECONNREFUSED' || error.code === 'PROTOCOL_CONNECTION_LOST') {
            isDbConnected = false;
            return res.status(503).json({
                error: 'Database connection lost',
                message: 'Service will attempt to reconnect'
            });
        }

        res.status(500).json({
            error: 'Database error',
            code: error.code || 'UNKNOWN_ERROR'
        });
    }
});

app.get('/types', async (req, res) => {
    if (!isDbConnected) {
        return res.status(503).json({
            error: 'Service temporarily unavailable',
            message: 'Database connection not established',
            suggestion: 'Try again in a few moments'
        });
    }

    try {
        const [rows] = await pool.query('SELECT DISTINCT type FROM jokes');
        res.json({
            types: rows.map(row => row.type),
            count: rows.length,
            fetchedAt: new Date().toISOString()
        });
    } catch (error) {
        console.error('Error fetching types:', error.message);

        if (error.code === 'ECONNREFUSED' || error.code === 'PROTOCOL_CONNECTION_LOST') {
            isDbConnected = false;
        }

        res.status(500).json({
            error: 'Database error',
            code: error.code || 'UNKNOWN_ERROR'
        });
    }
});

// Reconnection attempt endpoint
app.post('/reconnect', async (req, res) => {
    console.log('Manual reconnection attempt triggered');
    try {
        await initializeDatabase();
        res.json({
            success: isDbConnected,
            message: isDbConnected ? 'Reconnected successfully' : 'Reconnection failed'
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
    await initializeDatabase();

    app.listen(PORT, () => {
        console.log(`Joke service running on port ${PORT}`);
        console.log(`Database connection: ${isDbConnected ? 'Connected' : 'Disconnected'}`);
        console.log(`Health check: http://localhost:${PORT}/health`);
    });
}

startService().catch(error => {
    console.error('Failed to start service:', error);
    process.exit(1);
});