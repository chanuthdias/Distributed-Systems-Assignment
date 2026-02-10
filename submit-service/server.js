require('dotenv').config({ path: '../.env' });
const express = require('express');
const mysql = require('mysql2/promise');

const app = express();
const PORT = process.env.PORT_SUBMIT || 3200;

app.use(express.json());

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionLimit: 10,
});

app.post('/submit', async (req, res) => {
    const { setup, punchline, type } = req.body;

    if (!setup || !punchline || !type) {
        return res.status(400).json({ error: 'Missing fields' });
    }

    try {
        await pool.query(
            'INSERT INTO jokes (setup, punchline, type) VALUES (?, ?, ?)',
            [setup.trim(), punchline.trim(), type.trim()]
        );
        res.status(201).json({ message: 'Joke submitted successfully' });
    } catch (error) {
        console.error('Error submitting joke:', error);
        res.status(500).json({ error: 'DB error' });
    }
});

app.get('/types', async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT DISTINCT type FROM jokes');
        res.json(rows.map(row => row.type));
    } catch (error) {
        console.error('Error fetching types:', error);
        res.status(500).json({ error: 'DB error' });
    }
});

app.listen(PORT, () => {
    console.log(`Joke service running on port ${PORT}`);
});