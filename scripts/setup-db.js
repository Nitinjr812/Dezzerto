// One-time helper: asks for the MongoDB connection string, tests it and saves it to .env
import readline from "readline";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { MongoClient } from "mongodb";

const envFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env");
const rl = readline.createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();
const ask = async (q) => { process.stdout.write(q); const { value } = await lines.next(); return (value || "").trim(); };
const uri = await ask("Paste your MongoDB connection string: ");
const name = (await ask("Database name [dezerto_pos]: ")) || "dezerto_pos";
rl.close();

if (!/^mongodb(\+srv)?:\/\//.test(uri)) {
  console.error("That does not look like a MongoDB connection string (it should start with mongodb:// or mongodb+srv://).");
  process.exit(1);
}
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
try {
  await client.connect();
  await client.db(name).command({ ping: 1 });
} catch (e) {
  console.error("Could not connect: " + e.message);
  console.error("Check the password, and that this PC's IP is allowed in Atlas > Network Access.");
  process.exit(1);
} finally {
  await client.close();
}
fs.writeFileSync(envFile, `MONGODB_URI=${uri}\nMONGODB_DB=${name}\n`);
console.log(`Connected. Saved to .env (database: ${name}).`);
console.log("Now start the POS with start.bat. The database and its collections are created automatically on the first save.");
