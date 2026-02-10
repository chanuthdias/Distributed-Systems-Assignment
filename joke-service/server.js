require('dotenv').config({ path: '../.env' });
const express = require('express');
const mysql = require('mysql2/promise');

const app = express();
const PORT = process.env.PORT_JOKE || 3000;

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionLimit: 10,
});

app.get('/joke/:type', async (req, res) => {
    const { type } = req.params;
    try {
        const [rows] = await pool.query(
            'SELECT setup, punchline FROM jokes WHERE type = ? ORDER BY RAND() LIMIT 1',
            [type]
        );
        if (!rows.length) return res.status(404).json({ error: 'No jokes found' });
        res.json(rows[0]);
    } catch (error) {
        console.error('Error fetching joke:', error);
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