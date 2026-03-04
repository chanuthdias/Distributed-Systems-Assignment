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
        console.log("✅ Joke Service MySQL connected");
    } else {
        const url = `mongodb://${process.env.MONGO_HOST}:${process.env.MONGO_PORT || 27017}`;
        mongoClient = new MongoClient(url);
        await mongoClient.connect();
        mongoDb = mongoClient.db(process.env.MONGO_DATABASE || "jokedb");
        console.log("✅ Joke Service MongoDB connected");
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

async function getRandomJokes(type, count = 1) {
    if (dbType === "mysql") {
        const [rows] = await mysqlPool.query(
            "SELECT setup, punchline, type FROM jokes WHERE type = ? ORDER BY RAND() LIMIT ?",
            [type, count]
        );
        return rows;
    } else {
        const docs = await mongoDb
            .collection("jokes")
            .aggregate([{ $match: { type } }, { $sample: { size: count } }])
            .toArray();
        return docs.map((d) => ({ setup: d.setup, punchline: d.punchline, type: d.type }));
    }
}

module.exports = { initDB, getTypes, getRandomJokes };