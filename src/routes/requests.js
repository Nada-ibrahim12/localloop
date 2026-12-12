import express from "express";
import pool from "../db.js";
import { authMiddleware } from "../middleware/auth.js";

const router = express.Router();

const LEGAL_TRANSITIONS = {
    pending: ["approved", "declined", "cancelled"],
    approved: ["active", "cancelled"],
    active: ["returned"],
    declined: [],
    cancelled: [],
    returned: [],
};

const ROLE_FOR_TARGET = {
    approved: "owner",
    declined: "owner",
    active: "requester", 
    returned: "owner",
    cancelled: "requester",
};

const TERMINAL_STATUSES = ["declined", "cancelled", "returned"];

router.patch("/:id/status", authMiddleware, async (req, res) => {
    const { id } = req.params;
    const { status: newStatus } = req.body;

    if (!ROLE_FOR_TARGET[newStatus]) {
        return res.status(400).json({ error: `Invalid target status: ${newStatus}` });
    }

    const requestResult = await pool.query(
        "SELECT id, status, requester_id, owner_id FROM borrow_requests WHERE id = $1",
        [id]
    );
    if (requestResult.rows.length === 0) {
        return res.status(404).json({ error: "Request not found" });
    }

    const request = requestResult.rows[0];

    const allowed = LEGAL_TRANSITIONS[request.status] || [];
    if (!allowed.includes(newStatus)) {
        return res.status(400).json({
            error: `Cannot transition from '${request.status}' to '${newStatus}'`,
        });
    }

    const requiredRole = ROLE_FOR_TARGET[newStatus];
    const authorizedUserId = requiredRole === "owner" ? request.owner_id : request.requester_id;
    if (authorizedUserId !== req.user.userId) {
        return res.status(403).json({
            error: `Only the ${requiredRole} can ${newStatus} this request`,
        });
    }

    const resolvedAt = TERMINAL_STATUSES.includes(newStatus) ? new Date().toISOString() : null;
    const result = await pool.query(
        `UPDATE borrow_requests
         SET status = $1,
             resolved_at = COALESCE($2, resolved_at)
         WHERE id = $3
         RETURNING id, listing_id, requester_id, owner_id, status, requested_at, due_date, resolved_at, created_at`,
        [newStatus, resolvedAt, id]
    );

    res.json({
        message: `Request ${newStatus} successfully`,
        request: result.rows[0],
    });
});

export default router;