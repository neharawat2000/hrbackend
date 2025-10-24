const express = require("express");
const { requestPayslip, getRequestStatus, downloadPayslip, adminAction } = require("../controllers/paySlipController");
const authenticateUser = require("../middleware/authMiddleware");
const router = express.Router();

router.post("/", authenticateUser, requestPayslip);
router.get("/", authenticateUser, getRequestStatus);
router.post("/admin/action", authenticateUser, adminAction);

module.exports = router;
