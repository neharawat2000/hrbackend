const express = require("express");
const authenticateUser = require("../middleware/authMiddleware");
const { handleSupportRequest } = require("../controllers/supportRequestController");
const router = express.Router();

router.post("/", authenticateUser, handleSupportRequest);

module.exports = router;