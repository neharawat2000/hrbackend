const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipientIds: [
    {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'recipientType',
      required: true
    }
  ],
  type: {
    type: String,
    required: true
  },
  title: String,
  message: String,
  isReadBy: [{ type: mongoose.Schema.Types.ObjectId }],
}, {
  timestamps: true
});

const Notifications = mongoose.model('Notification', notificationSchema);
module.exports = Notifications;
