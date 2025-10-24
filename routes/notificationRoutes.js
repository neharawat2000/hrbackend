const express = require('express');
const { getNotifications, markAsRead, deleteNotification } = require('../controllers/notificationController');
const router = express.Router();

router.get('/:recipientType/:recipientId', getNotifications);
router.put('/read', markAsRead);
router.delete('/:id', deleteNotification);

module.exports = router;
