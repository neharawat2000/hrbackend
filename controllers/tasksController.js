const Task = require('../models/tasksModel');

const addTask = async (req, res) => {
  try {
    const { taskName, estimateTime, priority, description, status } = req.body;
    const employeeId = req.userId;

    const task = new Task({
      taskName,
      estimateTime,
      priority,
      description,
      status,
      employee: employeeId,
    });

    await task.save();
    res.status(201).json({ success: true, message: 'Task created', task });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// Get all tasks of the logged-in employee
const getTasksOfUser = async (req, res) => {
  try {
    const employeeId = req.params.userId;
    const tasks = await Task.find({ employee: employeeId }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, tasks });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

const updateTaskStatus = async (req, res) => {
  try {
      const { taskId } = req.params;
      const { status } = req.body;

      const userId = req.userId;

      if (!status) {
          return res.status(400).json({ success: false, message: "Status is required" });
      }

      const task = await Task.findOne({ _id: taskId, employee: userId });
      if (!task) {
          return res.status(404).json({ success: false, message: "Task not found or unauthorized" });
      }

      task.status = status;
      await task.save();

      return res.status(200).json({ success: true, message: "Task status updated successfully", task });
  } catch (error) {
      console.error("Error updating task status:", error);
      return res.status(500).json({ success: false, message: error.message });
  }
};


module.exports = {
    addTask,
    getTasksOfUser,
    updateTaskStatus
}