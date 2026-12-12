import pool from "./db.js";

async function main() {
    const result = await pool.query("SELECT version()");
    console.log(result.rows[0]);
    await pool.end();
}

main().catch(err => { console.error(err); process.exit(1); });