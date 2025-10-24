const { default: mongoose } = require('mongoose');
const Notification = require('../models/notificationModel');

const sendNotification = async ({  recipientIds, type, title, message, io = null }) => {
    const notification = new Notification({
        recipientIds,
        type,
        title,
        message,
    });

    await notification.save();

    if (io) {
        console.log("sendnig", notification)
        recipientIds.forEach(id => {
            io.to(id.toString()).emit('notification', {
                _id: notification._id,
                type,
                title,
                message,
                recipientId: id,
                createdAt: notification.createdAt
            });
        });
    }

    return notification;
};


const getNotifications = async (req, res) => {
    try {
        const { recipientId } = req.params;
        const recipientObjectId = new mongoose.Types.ObjectId(recipientId);

        const allNotifications = await Notification.find({
            recipientIds: { $in: [recipientObjectId] }
        }).sort({ createdAt: -1 });

        const unread = allNotifications.filter(n => !n.isReadBy.includes(recipientId));
        const read = allNotifications.filter(n => n.isReadBy.includes(recipientId));

        let resultNotifications = [];

        if (unread.length >= 5) {
            resultNotifications = unread;
        } else if (unread.length > 0) {
            const fillCount = 5 - unread.length;
            resultNotifications = [...unread, ...read.slice(0, fillCount)];
        } else {
            resultNotifications = allNotifications.slice(0, 5);
        }

        res.json({ success: true, notifications: resultNotifications });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};


const markAsRead = async (req, res) => {
    try {
        const { ids, userId } = req.body;

        console.log(req.body)

        if (!Array.isArray(ids) || !userId) {
            return res.status(400).json({ success: false, message: 'Invalid input' });
        }

        await Notification.updateMany(
            { _id: { $in: ids } },
            { $addToSet: { isReadBy: userId } }
        );

        console.log("Notifications marked as read")
        res.json({ success: true, message: 'Notifications marked as read' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to mark notifications as read', error });
    }
};

const deleteNotification = async (req, res) => {
    try {
        const { id } = req.params;
        await Notification.findByIdAndDelete(id);
        res.json({ success: true, message: 'Notification deleted' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Failed to delete notification', error });
    }
};


module.exports = {
    sendNotification,
    getNotifications,
    markAsRead,
    deleteNotification
}