const mongoose = require('mongoose');

const TaskSchema = new mongoose.Schema({
    employee: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    taskName: {
        type: String,
        required: true
    },
    estimateTime: { // In hours
        type: Number,
        default: null
    }, 
    priority: {
        type: String,
        enum: ['low', 'medium', 'high'], 
        default: 'medium'
    },
    description: {
        type: String,
        required: true,
    },
    status: {
        type: String,
        default: 'pending'
    },
}, {
    timestamps: true
});

const Tasks = mongoose.model('Task', TaskSchema);
module.exports = Tasks
