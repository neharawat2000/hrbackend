const express = require("express");
const router = express.Router();
const authenticateUser = require("../middleware/authMiddleware");
const { getAllEmployeesMonthlyStats } = require("../controllers/employeeController");

router.get("/monthly-metrics/:year/:month", authenticateUser, getAllEmployeesMonthlyStats);

module.exports = router;
