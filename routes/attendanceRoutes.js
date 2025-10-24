const express = require("express");
const router = express.Router();
const {
    checkIn,
    checkOut,
    getAttendanceByDate,
    getMonthlyAttendanceDetails,
    updateAttendance,
    getEmployeeTotalAttendanceSummary
} = require("../controllers/attendanceController");
const authenticateUser = require("../middleware/authMiddleware");

router.post("/check-in", authenticateUser, checkIn);
router.post("/check-out", authenticateUser, checkOut);
router.get("/:employeeId/date/:date", authenticateUser, getAttendanceByDate);
router.get("/:employeeId/monthly/:year/:month", authenticateUser, getMonthlyAttendanceDetails);
router.put("/:id", authenticateUser, updateAttendance);
router.get("/:employeeId/summary", authenticateUser, getEmployeeTotalAttendanceSummary);

module.exports = router;
