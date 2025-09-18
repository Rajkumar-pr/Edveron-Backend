const jwt = require("jsonwebtoken");
const dotenv = require("dotenv");

dotenv.config();

const auth = async (req, res, next) => {
  try {
    const tokenhead = req.headers["authorization"];

    if (!tokenhead || !tokenhead.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Authentication failed: Missing or invalid token format" });
    }

    const token = tokenhead.split(" ")[1];

    const user = jwt.verify(token, process.env.SECRET_KEY);

    req.user = user;
    
    next();

  } catch (err) {
    if (err instanceof jwt.JsonWebTokenError) {
      return res.status(401).json({ message: "Authentication failed: Invalid token" });
    }
    
    console.error("Authentication Error:", err.message);
    return res.status(500).json({ message: "Internal server error" });
  }
};

module.exports = auth;