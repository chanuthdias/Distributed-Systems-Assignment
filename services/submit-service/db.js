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

        await mysqlPool.query(`
            CREATE TABLE IF NOT EXISTS types (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(50) NOT NULL UNIQUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        console.log("✅ Submit Service MySQL connected");
    } else {
        const url = `mongodb://${process.env.MONGO_HOST}:${process.env.MONGO_PORT || 27017}`;
        mongoClient = new MongoClient(url);
        await mongoClient.connect();
        mongoDb = mongoClient.db(process.env.MONGO_DATABASE || "jokedb");

        await mongoDb.collection("types").createIndex({ name: 1 }, { unique: true });
        await mongoDb.collection("jokes").createIndex({ setup: 1, punchline: 1 });

        console.log("✅ Submit Service MongoDB connected");
    }
}

async function ensureTypeExists(type) {
    const cleanedType = String(type || "").trim();
    if (!cleanedType) return;

    if (dbType === "mysql") {
        await mysqlPool.query(
            "INSERT IGNORE INTO types (name) VALUES (?)",
            [cleanedType]
        );
    } else {
        await mongoDb.collection("types").updateOne(
            { name: cleanedType },
            { $setOnInsert: { name: cleanedType, createdAt: new Date() } },
            { upsert: true }
        );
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

async function jokeExists(setup, punchline, type) {
    const cleanSetup = String(setup || "").trim();
    const cleanPunchline = String(punchline || "").trim();
    const cleanType = String(type || "").trim();

    if (!cleanSetup || !cleanPunchline || !cleanType) {
        return false;
    }

    if (dbType === "mysql") {
        const [rows] = await mysqlPool.query(
            "SELECT id FROM jokes WHERE setup = ? AND punchline = ? AND type = ? LIMIT 1",
            [cleanSetup, cleanPunchline, cleanType]
        );
        return rows.length > 0;
    } else {
        const joke = await mongoDb.collection("jokes").findOne({
            setup: cleanSetup,
            punchline: cleanPunchline,
            type: cleanType,
        });
        return !!joke;
    }
}

module.exports = {
    initDB,
    ensureTypeExists,
    getTypes,
    jokeExists,
};