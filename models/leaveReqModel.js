const mongoose = require("mongoose");

const leaveReqSchema = new mongoose.Schema({
  leaveType: {
    type: String,
    required: true,
  },
  startDate: {
    type: Date,
    required: true,
  },
  totalDays: {
    type: Number,
    required: true,
  },
  endDate: {
    type: Date,
    // required: true,
  },
  leaveReason: {
    type: String,
  },
  leaveStatus: {
    type: String,
    enum: ["Pending", "Approved", "Rejected"],
    default: "Pending",
  },
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  assignedForApprovalTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  approvedOn: {
    type: Date,
  }
}, { timestamps: true });

const LeaveReq = mongoose.model("LeaveRequest", leaveReqSchema);
module.exports = LeaveReq;
