const express = require("express");
const router2 = express.Router();
const Student = require("../model/Student");
const bcrypt = require("bcrypt"); // Require bcrypt for password hashing
const jwt = require("jsonwebtoken"); // You'll need this for login

// Correct route path and function signature
router2.post("/signup", async (req, res) => {
  try {
    const { email, name, password } = req.body;

    // Fix 1: Use 400 Bad Request for missing fields
    if (!email || !name || !password) {
      return res.status(400).json({ message: "Some information is missing" });
    }

    // Fix 2: Check for existing user to prevent duplicates
    const existingUser = await Student.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: "User with this email already exists" });
    }

    // Fix 3: Hash the password before saving it
 
    const hashedPassword = await bcrypt.hash(password,9);

    // Create the new user with the hashed password
    const newUser = new Student({ 
      email, 
      name, 
      password: hashedPassword 
    });

    await newUser.save();
    
    // Create and sign a JWT for the new user (optional but good practice)
    const token = jwt.sign({ id: newUser._id, email: newUser.email }, process.env.SECRET_KEY, { expiresIn: '1h' });

    // Fix 4: Correct the variable name in the response
    return res.status(201).json({ 
      message: "User Signed Up Successfully", 
      user: newUser,
      token // Return the token
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server side error" });
  }
});
router2.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // 1. Validate incoming data
    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    // 2. Find the user by email
    const user = await Student.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // 3. Compare the provided password with the hashed password in the database
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // 4. If credentials are correct, create a JWT
    const token = jwt.sign(
      { id: user._id, email: user.email },
      process.env.SECRET_KEY, // Use a secure key from your environment variables
      { expiresIn: "1h" }
    );

    // 5. Send a success response with the token
    return res.status(200).json({ 
      message: "Login successful", 
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
      }
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Server side error" });
  }
});
module.exports = router2;