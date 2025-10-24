const express = require("express");
const router = express.Router();
const {
    createHoliday,
    getAllHolidays,
    getHolidayById,
    updateHoliday,
    deleteHoliday,
    getUpcomingEvents
} = require("../controllers/holidayController");
const authenticateUser = require("../middleware/authMiddleware");

router.post("/", authenticateUser, createHoliday);
router.get("/", getAllHolidays);
router.get("/upcoming", getUpcomingEvents);
// router.get("/:id", getHolidayById);
router.put("/:id", authenticateUser, updateHoliday);
router.delete("/:id", authenticateUser, deleteHoliday);

module.exports = router;
