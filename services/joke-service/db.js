const mysql = require("mysql2/promise");
const { MongoClient } = require("mongodb");

let dbType;
let mysqlPool;
let mongoClient;
let mongoDb;

async function initDB() {
    dbType = process.env.DB_TYPE || "mysql";

    if (dbType === "mysql") {
        mysqlPool = mysql.createPool({
            host: process.env.DB_HOST,
            port: process.env.DB_PORT || 3306,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            connectionLimit: 10,
            waitForConnections: true,
        });

        await mysqlPool.query("SELECT 1");

        // Ensure types table exists
        await mysqlPool.query(`
            CREATE TABLE IF NOT EXISTS types (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(50) NOT NULL UNIQUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        console.log("✅ Joke Service MySQL connected");
    } else {
        const url = `mongodb://${process.env.MONGO_HOST}:${process.env.MONGO_PORT || 27017}`;
        mongoClient = new MongoClient(url);
        await mongoClient.connect();
        mongoDb = mongoClient.db(process.env.MONGO_DATABASE || "jokedb");

        await mongoDb.collection("types").createIndex({ name: 1 }, { unique: true });

        console.log("✅ Joke Service MongoDB connected");
    }
}

async function getTypes() {
    if (dbType === "mysql") {
        const [rows] = await mysqlPool.query(
            "SELECT name FROM types WHERE name IS NOT NULL AND name != '' ORDER BY name"
        );
        return rows.map((r) => r.name);
    } else {
        const types = await mongoDb.collection("types").distinct("name");
        return (types || []).filter(Boolean).sort();
    }
}

async function getRandomJokes(type, count = 1) {
    const cleanType = String(type || "").trim();
    const safeCount = Number.isInteger(count) ? count : parseInt(count || "1", 10);
    const limit = Math.max(1, Math.min(20, safeCount || 1));

    /* FIX: Support "any" type - select random jokes from ALL types */
    const isAny = cleanType.toLowerCase() === "any";

    if (dbType === "mysql") {
        if (isAny) {
            const [rows] = await mysqlPool.query(
                "SELECT setup, punchline, type FROM jokes ORDER BY RAND() LIMIT ?",
                [limit]
            );
            return rows;
        } else {
            const [rows] = await mysqlPool.query(
                "SELECT setup, punchline, type FROM jokes WHERE type = ? ORDER BY RAND() LIMIT ?",
                [cleanType, limit]
            );
            return rows;
        }
    } else {
        const pipeline = [];

        if (!isAny) {
            pipeline.push({ $match: { type: cleanType } });
        }

        pipeline.push({ $sample: { size: limit } });

        const docs = await mongoDb
            .collection("jokes")
            .aggregate(pipeline)
            .toArray();

        return docs.map((d) => ({
            setup: d.setup,
            punchline: d.punchline,
            type: d.type,
        }));
    }
}

module.exports = {
    initDB,
    getTypes,
    getRandomJokes,
};