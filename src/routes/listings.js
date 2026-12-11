import express from "express";
import crypto from "crypto";

const router = express.Router();
const listings = [
    {
        id: crypto.randomUUID(),
        title: "Lawn Mowing Service",
        type: "skill",
        description: "Professional lawn mowing for your home.",
        ownerName: "Nada",
        createdAt: new Date().toISOString(),
    },
    {
        id: crypto.randomUUID(),
        title: "Cordless Drill",
        type: "tool",
        description: "18V drill, with bits. Available most weekends.",
        ownerName: "Omar",
        createdAt: new Date().toISOString(),
    },
    {
        id: crypto.randomUUID(),
        title: "Guitar Lessons",
        type: "skill",
        description: "Beginner acoustic guitar, one hour per week.",
        ownerName: "Layla",
        createdAt: new Date().toISOString(),
    },
];

router.get("/", (req, res) => {
    res.json(listings);
});
router.post("/", (req, res) => {
    const { title, type, description, ownerName } = req.body;

    if (!title || !type || !description || !ownerName) {
        return res.status(400).json({ error: "Missing required fields" });
    }
    // some validations for each field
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

    const listing = {
        id: crypto.randomUUID(),
        title,
        type,
        description,
        ownerName,
        createdAt: new Date().toISOString(),
    };
    listings.push(listing);

    res.status(201).json({ message: "Listing created successfully" , listing: listing });
});

router.get("/:id", (req, res) => {
    const listing = listings.find(list => list.id === req.params.id);
    if (!listing) {
        return res.status(404).json({ error: "Listing not found" });
    }
    res.json(listing);
});


router.patch("/:id", (req, res) => {
    const listing = listings.find(list => list.id === req.params.id);

    if (!listing) {
        return res.status(404).json({ error: "Listing not found" });
    }
    if ("id" in req.body || "createdAt" in req.body) {
        return res.status(400).json({ error: "Cannot update id or createdAt fields" });
    }

    const editableFields = ["title", "type", "description", "ownerName"];

    for (const field of editableFields) {
        if (!(field in req.body)) continue; 

        const value = req.body[field];
        if (typeof value !== "string" || value.trim() === "") {
            return res.status(400).json({ error: `${field} must be a non-empty string` });
        }
        if (field === "type" && !["skill", "tool"].includes(value)) {
            return res.status(400).json({ error: "Type must be either 'skill' or 'tool'" });
        }
        listing[field] = value;
    }

    res.json({ message: "Listing updated successfully", listing });
});


router.delete("/:id", (req, res) => {
    const listingIndex = listings.findIndex(list => list.id === req.params.id);
    if (listingIndex === -1) {
        return res.status(404).json({ error: "Listing not found" });
    } else {
        listings.splice(listingIndex, 1);
        res.status(204).end();
    }
});

export default router;

