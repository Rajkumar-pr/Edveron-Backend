const express = require("express");
const axios = require("axios");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();
const router2 = require("./routes/userRoute");
const router = require("./routes/payment");

const app = express();
app.use(express.json());
app.use(cors());

const API_KEY = process.env.API_KEY;
const PG_SECRET_KEY = process.env.PG_SECRET;

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch((err) => console.error("❌ MongoDB Connection Error:", err));

app.use("/api/user", router2);

app.use("/api/order", router);

app.use((err, req, res, next) => {
  console.error("Unexpected Error:", err.stack);
  res.status(500).json({ error: "Something went wrong" });
});

app.listen(8080, () => {
  console.log("🚀 Server running on http://localhost:8080");
});