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
        console.log("✅ Submit Service MySQL connected");
    } else {
        const url = `mongodb://${process.env.MONGO_HOST}:${process.env.MONGO_PORT || 27017}`;
        mongoClient = new MongoClient(url);
        await mongoClient.connect();
        mongoDb = mongoClient.db(process.env.MONGO_DATABASE || "jokedb");
        console.log("✅ Submit Service MongoDB connected");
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

module.exports = { initDB, getTypes };