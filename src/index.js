import "dotenv/config";
import express from "express";
import listingsRouter from "./routes/listings.js";


const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get("/", (req, res) => {
    res.send("LocalLoop API is running");
});

app.use("/listings", listingsRouter);

app.use((req, res) => {
    res.status(404).json({ error: `Cannot ${req.method} ${req.originalUrl}` });
});

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
})
