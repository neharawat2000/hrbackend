const express = require('express');
const authenticateUser = require('../middleware/authMiddleware');
const { addTask, getTasksOfUser, updateTaskStatus } = require('../controllers/tasksController');
const router = express.Router();

router.post('/', authenticateUser, addTask);
router.get('/:userId', authenticateUser, getTasksOfUser);
router.put("/:taskId/status", authenticateUser, updateTaskStatus);

module.exports = router;
