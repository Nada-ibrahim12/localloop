import express from "express";
import pool from "../db.js";

const router = express.Router();

const editableFields = ["title", "type", "description", "ownerName"];
const columnMap = { ownerName: "owner_name" };


const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value) {
    return typeof value === "string" && UUID_REGEX.test(value);
}


router.get("/", async (req, res) => {
    const result = await pool.query(
        "SELECT id, title, type, description, owner_name, created_at FROM listings ORDER BY created_at DESC"
    );
    res.json(result.rows);
});

router.get("/:id", async (req, res) => {
    if (!isUuid(req.params.id)) {
        return res.status(400).json({ error: "Invalid listing id" });
    }

    const result = await pool.query(
        "SELECT id, title, type, description, owner_name, created_at FROM listings WHERE id = $1",
        [req.params.id]
    );
    if (result.rows.length === 0) {
        return res.status(404).json({ error: "Listing not found" });
    }
    res.json(result.rows[0]);
});

router.post("/", async (req, res) => {
    const { title, type, description, ownerName } = req.body;

    if (!title || !type || !description || !ownerName) {
        return res.status(400).json({ error: "Missing required fields" });
    }
    if (typeof title !== "string" || title.trim() === "") {
        return res.status(400).json({ error: "Title must be a non-empty string" });
    }
    if (typeof type !== "string" || !["skill", "tool"].includes(type)) {
        return res.status(400).json({ error: "Type must be either 'skill' or 'tool'" });
    }
    if (typeof description !== "string" || description.trim() === "") {
        return res.status(400).json({ error: "Description must be a non-empty string" });
    }
    if (typeof ownerName !== "string" || ownerName.trim() === "") {
        return res.status(400).json({ error: "Owner name must be a non-empty string" });
    }

    const result = await pool.query(
        `INSERT INTO listings (title, type, description, owner_name)
         VALUES ($1, $2, $3, $4)
         RETURNING id, title, type, description, owner_name, created_at`,
        [title, type, description, ownerName]
    );

    res.status(201).json({
        message: "Listing created successfully",
        listing: result.rows[0],
    });
});

router.patch("/:id", async (req, res) => {
    if (!isUuid(req.params.id)) {
        return res.status(400).json({ error: "Invalid listing id" });
    } 
    
    const existing = await pool.query(
        "SELECT id FROM listings WHERE id = $1",
        [req.params.id]
    );
    if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Listing not found" });
    }

    if ("id" in req.body || "createdAt" in req.body || "created_at" in req.body) {
        return res.status(400).json({ error: "Cannot update id or createdAt fields" });
    }

    const updates = [];
    const values = [];
    let paramIndex = 1;

    for (const field of editableFields) {
        if (!(field in req.body)) continue;

        const value = req.body[field];

        if (typeof value !== "string" || value.trim() === "") {
            return res.status(400).json({ error: `${field} must be a non-empty string` });
        }
        if (field === "type" && !["skill", "tool"].includes(value)) {
            return res.status(400).json({ error: "Type must be either 'skill' or 'tool'" });
        }

        const column = columnMap[field] || field;
        updates.push(`${column} = $${paramIndex}`);
        values.push(value);
        paramIndex++;
    }

    if (updates.length === 0) {
        return res.status(400).json({ error: "No editable fields provided" });
    }

    values.push(req.params.id);
    const result = await pool.query(
        `UPDATE listings SET ${updates.join(", ")}
         WHERE id = $${paramIndex}
         RETURNING id, title, type, description, owner_name, created_at`,
        values
    );

    res.json({
        message: "Listing updated successfully",
        listing: result.rows[0],
    });
});

router.delete("/:id", async (req, res) => {
    if (!isUuid(req.params.id)) {
        return res.status(400).json({ error: "Invalid listing id" });
    } 
    
    const result = await pool.query(
        "DELETE FROM listings WHERE id = $1 RETURNING id",
        [req.params.id]
    );
    if (result.rowCount === 0) {
        return res.status(404).json({ error: "Listing not found" });
    }
    res.status(204).end();
});

export default router;