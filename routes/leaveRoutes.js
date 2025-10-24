const express = require("express");
const router = express.Router();
const {
    applyLeave,
    getAllLeaveRequests,
    getEmployeeLeaveRequests,
    updateLeaveStatus,
    deleteLeaveRequest,
    getLeaveCalendarData,
    getAssignedLeaveRequests
} = require("../controllers/leaveController");
const authenticateUser = require("../middleware/authMiddleware");

router.post("/apply", authenticateUser, applyLeave);
router.get("/", authenticateUser, getAllLeaveRequests);
router.get("/lead/all", authenticateUser, getAssignedLeaveRequests);
router.get("/:employeeId", authenticateUser, getEmployeeLeaveRequests);
router.put("/:leaveId/status", authenticateUser, updateLeaveStatus);
router.delete("/:leaveId", authenticateUser, deleteLeaveRequest);
router.get("/calendar/data", authenticateUser, getLeaveCalendarData);

module.exports = router;
