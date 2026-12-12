import express from "express";
import pool from "../db.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

const router = express.Router();

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/; 

router.post("/register", async (req, res) => {
    const {email, password, displayName, neighborhood} = req.body;
    if (!email || !password || !displayName) {
        return res.status(400).json({error: "Missing required fields"});
    }
    if (!emailRegex.test(email)) {
        return res.status(400).json({error: "Invalid email format"});
    }
    if (!passwordRegex.test(password)) {
        return res.status(400).json({error: "Password must be at least 8 characters long and contain both letters and numbers"});
    }
    if (typeof displayName !== "string" || displayName.trim() === "") {
        return res.status(400).json({error: "Name must be a non-empty string"});
    }

    let existingUser = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
    if (existingUser.rows.length > 0) {
        return res.status(409).json({error: "Email already registered"});
    }
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = await pool.query(
        `INSERT INTO users (email, password_hash, display_name, neighborhood)
     VALUES ($1, $2, $3, $4)
     RETURNING id, email, display_name, neighborhood, created_at`,
        [email, hashedPassword, displayName, neighborhood || null]
    );    
    if (!newUser.rows[0]) {
        return res.status(500).json({error: "Failed to create user"});
    }
    res.status(201).json({message: "User registered successfully", user: newUser.rows[0]});
})

router.post("/login", async (req, res) => {
    const {email, password} = req.body;
    if (!email || !password) {
        return res.status(400).json({error: "Missing email or password"});
    }
    const userResult = await pool.query("SELECT id, password_hash FROM users WHERE email = $1", [email]);
    if (userResult.rows.length === 0) {
        return res.status(401).json({error: "Invalid email or password"});
    }
    const isMatch = await bcrypt.compare(password, userResult.rows[0].password_hash);
    if (!isMatch) {
        return res.status(401).json({error: "Invalid email or password"});
    }
    const token = jwt.sign({userId: userResult.rows[0].id}, process.env.JWT_SECRET, {expiresIn: process.env.JWT_EXPIRES_IN});
    res.json({message: "Login successful", token});
});

export default router;