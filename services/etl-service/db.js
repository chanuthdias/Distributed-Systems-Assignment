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
            waitForConnections: true,
            connectionLimit: 10,
        });

        await mysqlPool.query("SELECT 1");
        console.log("✅ ETL MySQL connected");
    } else {
        const url = `mongodb://${process.env.MONGO_HOST}:${process.env.MONGO_PORT || 27017}`;
        mongoClient = new MongoClient(url);
        await mongoClient.connect();
        mongoDb = mongoClient.db(process.env.MONGO_DATABASE || "jokedb");
        console.log("✅ ETL MongoDB connected");
    }
}

async function checkDuplicate(setup, punchline) {
    if (dbType === "mysql") {
        const [rows] = await mysqlPool.query(
            "SELECT id FROM jokes WHERE setup = ? AND punchline = ?",
            [setup.trim(), punchline.trim()]
        );
        return rows.length > 0;
    } else {
        const doc = await mongoDb.collection("jokes").findOne({
            setup: setup.trim(),
            punchline: punchline.trim(),
        });
        return !!doc;
    }
}

async function insertJoke(setup, punchline, type) {
    if (dbType === "mysql") {
        const [result] = await mysqlPool.query(
            "INSERT INTO jokes (setup, punchline, type) VALUES (?, ?, ?)",
            [setup.trim(), punchline.trim(), type.trim()]
        );
        return result.insertId;
    } else {
        const result = await mongoDb.collection("jokes").insertOne({
            setup: setup.trim(),
            punchline: punchline.trim(),
            type: type.trim(),
            createdAt: new Date(),
        });
        return result.insertedId;
    }
}

async function getTypes() {
    if (dbType === "mysql") {
        const [rows] = await mysqlPool.query(
            'SELECT DISTINCT type FROM jokes WHERE type IS NOT NULL AND type != "" ORDER BY type'
        );
        return rows.map((r) => r.type);
    } else {
        const types = await mongoDb.collection("jokes").distinct("type");
        return (types || []).filter(Boolean).sort();
    }
}

async function closeConnections() {
    try {
        if (mysqlPool) await mysqlPool.end();
    } catch { }
    try {
        if (mongoClient) await mongoClient.close();
    } catch { }
}

module.exports = {
    initDB,
    checkDuplicate,
    insertJoke,
    getTypes,
    closeConnections,
};