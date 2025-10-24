const mongoose = require("mongoose");

const AttendanceSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    date: { type: Date, required: true },
    status: {
      type: String,
      enum: [
        "Present",
        "Absent",
        "On Leave",
        "Half Day",
        "Holiday",
        "LCI", // Late Check-In
        "ECO"
      ],
      default:""
    },
    checkIn: { type: String },
    checkOut: { type: String },
    totalHours: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const Attendance = mongoose.model("Attendance", AttendanceSchema);
module.exports = Attendance;