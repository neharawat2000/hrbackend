const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  empId: {
    type: String,
    required: true,
  },
  firstName: {
    type: String,
    required: true,
  },
  lastName: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
    required: true,
  },
  isPasswordMadeByAdmin: {
    type: Boolean,
    default: true
  },
  resetToken: {
    type: String,
    default: null
  },
  resetTokenExpiry: {
    type: Date,
    default: null
  },
  role: {
    type: String,
    default: 'employee'
  },
  gender: {
    type: String,
    default: 'Male'
  },
  dob: {
    type: Date,
  },
  phone: {
    type: Number,
  },
  address: {
    type: String,
  },
  salary: {
    type: Number,
  },
  joiningDate: {
    type: Date,
    default: Date.now,
  },
  location: {
    type: String,
  },
  profilePicture: {
    type: String,
  },
  mobile: {
    type: String,
  },
  designation: {
    type: String,
  },
  designationLevel: {
    type: String,
    default: 'Middle'
  },
  department: {
    type: String,
  },
  employeeStatus: {
    type: String,
    enum: ["Active", "Inactive", "Resigned", "Terminated"],
    default: "Active"
  },
  currentProjects: {
    projectName: {
      type: String,
    },
    responsiblity: {
      type: String,
    },
    status: {
      type: String,
    },
  },
  leavesInfo: {
    totalVacationLeaves: {
      type: Number,
      default: 0,
    },
    remainingVacationLeaves: {
      type: Number,
      default: 6,
    },
    totalSickLeaves: {
      type: Number,
      default: 0,
    },
    remainingSickLeaves: {
      type: Number,
      default: 6,
    },
    leaveRequests: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "LeaveRequest",
      },
    ],
  },
  team: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Team",
  },
  documents: [
    {
      url: { type: String },
      public_id: { type: String },
      originalName: { type: String },
      format: { type: String }
    }
  ]
}, { timestamps: true });

const User = mongoose.model("User", userSchema);
module.exports = User;