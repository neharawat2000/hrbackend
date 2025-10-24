const express = require("express");
const { createTeam, getAllTeams, getTeamById, updateTeam, deleteTeam, addMembersToTeam, removeMembersFromTeam, changeTeamLead } = require("../controllers/teamsController");
const authenticateUser = require("../middleware/authMiddleware");
const router = express.Router();

router.post("/", authenticateUser, createTeam);
router.get("/", authenticateUser, getAllTeams);
router.get("/:id", authenticateUser,getTeamById);
router.put("/:id", authenticateUser, updateTeam);
router.delete("/:id", authenticateUser, deleteTeam);
router.post("/members/add/:teamId", authenticateUser, addMembersToTeam);
router.post("/members/remove/:teamId", authenticateUser, removeMembersFromTeam);
router.post("/change-lead", authenticateUser, changeTeamLead);

module.exports = router;