import express from "express";
import pool from "../db.js";
import { authMiddleware } from "../middleware/auth.js";
import { isUuid } from "../utils/validate.js";

const router = express.Router();

const editableFields = ["title", "type", "description", "ownerName"];
const columnMap = { ownerName: "owner_name" };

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

router.post("/", authMiddleware, async (req, res) => {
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
        `INSERT INTO listings (title, type, description, owner_name, owner_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, title, type, description, owner_name, owner_id, created_at`,
        [title, type, description, ownerName, req.user.userId]
    );

    res.status(201).json({
        message: "Listing created successfully",
        listing: result.rows[0],
    });
});

router.patch("/:id", authMiddleware, async (req, res) => {
    if (!isUuid(req.params.id)) {
        return res.status(400).json({ error: "Invalid listing id" });
    } 
    
    const existing = await pool.query(
        "SELECT id, owner_id FROM listings WHERE id = $1",
        [req.params.id]
    );
    if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Listing not found" });
    }
    if (existing.rows[0].owner_id !== req.user.userId) {
        return res.status(403).json({ error: "You can only modify your own listings" });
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

router.delete("/:id", authMiddleware, async (req, res) => {
    if (!isUuid(req.params.id)) {
        return res.status(400).json({ error: "Invalid listing id" });
    } 
    const existing = await pool.query(
        "SELECT id, owner_id FROM listings WHERE id = $1",
        [req.params.id]
    );
    
    if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Listing not found" });
    }
    if (existing.rows[0].owner_id !== req.user.userId) {
        return res.status(403).json({ error: "You can only modify your own listings" });
    }
    const result = await pool.query(
        "DELETE FROM listings WHERE id = $1 RETURNING id",
        [req.params.id]
    );

    console.log(`Deleted listing with id: ${result.rows[0].id}`);
    res.status(204).end();
});

router.post("/:id/requests", authMiddleware, async (req, res) => {
    if (!isUuid(req.params.id)) {
        return res.status(400).json({ error: "Invalid listing id" });
    }

    const listing = await pool.query(
        "SELECT id, owner_id FROM listings WHERE id = $1",
        [req.params.id]
    );
    if (listing.rows.length === 0) {
        return res.status(404).json({ error: "Listing not found" });
    }

    if (listing.rows[0].owner_id === req.user.userId) {
        return res.status(400).json({ error: "You cannot request your own listing" });
    }

    const { dueDate } = req.body;
    if (dueDate !== undefined && dueDate !== null) {
        if (typeof dueDate !== "string" || isNaN(Date.parse(dueDate))) {
            return res.status(400).json({ error: "Invalid dueDate format (use ISO 8601)" });
        }
    }

    const duplicate = await pool.query(
        "SELECT id FROM borrow_requests WHERE listing_id = $1 AND requester_id = $2 AND status IN ('pending', 'approved', 'active')",
        [req.params.id, req.user.userId]
    );
    if (duplicate.rows.length > 0) {
        return res.status(409).json({ error: "You already have an open request for this listing" });
    }

    const result = await pool.query(
        `INSERT INTO borrow_requests (listing_id, requester_id, owner_id, status, due_date)
         VALUES ($1, $2, $3, 'pending', $4)
         RETURNING id, listing_id, requester_id, owner_id, status, requested_at, due_date, resolved_at, created_at`,
        [req.params.id, req.user.userId, listing.rows[0].owner_id, dueDate || null]
    );

    res.status(201).json({
        message: "Borrow request created",
        request: result.rows[0],
    });
});
export default router;