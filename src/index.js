import "dotenv/config";
import express from "express";
import listingsRouter from "./routes/listings.js";
import authRouter from "./routes/auth.js";
import requestsRouter from "./routes/requests.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get("/", (req, res) => {
    res.send("LocalLoop API is running");
});

app.use("/listings", listingsRouter);
app.use("/auth", authRouter);
app.use("/requests", requestsRouter);

app.use((req, res) => {
    res.status(404).json({ error: `Cannot ${req.method} ${req.originalUrl}` });
});

app.use((err, req, res, next) => {
    console.error("Path:", req.method, req.originalUrl);
    console.error("Message:", err.message);
    console.error("Code:", err.code);
    console.error(err.stack);

    if (err.code === "23514") {
        return res.status(400).json({ error: "Invalid data" });
    }
    if (err.code === "22P02") {
        return res.status(400).json({ error: "Invalid data type/format" });
    }
    if (err.code === "23505") {
        return res.status(409).json({ error: "Duplicate entry" });
    }
    res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
})
