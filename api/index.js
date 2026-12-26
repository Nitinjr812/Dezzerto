import { MongoClient } from "mongodb";
import { createApp } from "../server/cloud.js";

let client;
async function getDb() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set in Vercel");
  client ||= new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 }).connect();
  try {
    return (await client).db(process.env.MONGODB_DB || "dezerto_pos");
  } catch (e) {
    client = null;
    throw e;
  }
}

export default createApp(getDb);