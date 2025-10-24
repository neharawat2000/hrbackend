const Attendance = require("../models/attendanceModel");
const moment = require("moment-timezone"); // timezone aware
const User = require("../models/userModel");
const Holidays = require("../models/holidayModel");
const mongoose = require("mongoose");

// -------------------- CHECK-IN --------------------
const checkIn = async (req, res) => {
  try {
    const employeeId = req.userId;
    if (!employeeId) {
      return res.status(400).json({ success: false, message: "Employee ID is required" });
    }

    const user = await User.findById(employeeId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const now = moment.tz("Asia/Kolkata");
    const today = moment.tz("Asia/Kolkata").startOf("day");

    // Shift handling
    const isFinance = user.designation === "Financial Analyst" || user.team === "Finance";
    let shiftStart, shiftEnd;

    if (isFinance) {
      shiftStart = today.clone().hour(19).minute(0).second(0); // 7 PM
      shiftEnd = shiftStart.clone().add(8, "hours"); // till 3 AM next day
    } else {
      shiftStart = today.clone().hour(16).minute(0).second(0); // 4 PM
      shiftEnd = shiftStart.clone().add(8, "hours"); // till 12 AM
    }

    // Attendance date logic
    let attendanceDate = now.clone();
    if (now.isBefore(shiftStart)) {
      attendanceDate.subtract(1, "day"); // early morning = previous day
    }

    const dayStart = attendanceDate.clone().startOf("day").toDate();
    const dayEnd = attendanceDate.clone().endOf("day").toDate();

    const existingAttendance = await Attendance.findOne({
      employeeId,
      date: { $gte: dayStart, $lte: dayEnd },
    });

    if (existingAttendance && existingAttendance.checkIn) {
      return res.status(400).json({ success: false, message: "Already checked in for this shift" });
    }

    // Determine status
    const lateCutoff = shiftStart.clone().add(isFinance ? 2 : 1, "hours");
    const halfDayCutoff = shiftStart.clone().add(4, "hours");

    let status = "Present";
    if (now.isAfter(halfDayCutoff)) status = "Half Day";
    else if (now.isAfter(lateCutoff)) status = "LCI";

    const checkInTime = now.format("HH:mm:ss");

    if (existingAttendance) {
      existingAttendance.checkIn = checkInTime;
      existingAttendance.status = status;
      await existingAttendance.save();
    } else {
      await Attendance.create({
        employeeId,
        date: attendanceDate.toDate(),
        checkIn: checkInTime,
        status,
      });
    }

    return res.status(200).json({
      success: true,
      message: `Check-in successful (${status})`,
      checkInTime,
    });
  } catch (error) {
    console.error("Error in check-in:", error);
    return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
  }
};

// -------------------- CHECK-OUT --------------------
const checkOut = async (req, res) => {
  try {
    const employeeId = req.userId;
    const now = moment.tz("Asia/Kolkata");

    const currentHour = now.hour();
    const shiftDate = currentHour >= 0 && currentHour < 6
      ? now.clone().subtract(1, "day").startOf("day")
      : now.clone().startOf("day");

    if (!employeeId) {
      return res.status(400).json({ success: false, message: "Employee ID is required" });
    }

    const attendance = await Attendance.findOne({
      employeeId,
      date: { $gte: shiftDate.toDate(), $lte: now.toDate() },
    });

    if (!attendance) {
      return res.status(404).json({
        success: false,
        message: "Check-in not found. Please check-in first.",
      });
    }

    if (attendance.checkOut) {
      return res.status(400).json({ success: false, message: "Already checked out today" });
    }

    const checkOutTime = now.format("HH:mm:ss");

    const checkInMoment = moment.tz(attendance.checkIn, "HH:mm:ss", "Asia/Kolkata");
    let checkOutMoment = moment.tz(checkOutTime, "HH:mm:ss", "Asia/Kolkata");

    if (checkOutMoment.isBefore(checkInMoment)) {
      checkOutMoment.add(1, "day");
    }

    const duration = moment.duration(checkOutMoment.diff(checkInMoment));
    const totalHours = parseFloat(duration.asHours().toFixed(2));

    attendance.checkOut = checkOutTime;
    attendance.totalHours = totalHours;

    const user = await User.findById(employeeId);
    const isFinance = user?.designation === "Financial Analyst" || user?.team === "Finance";

    if (totalHours < 4) {
      attendance.status = "Half Day";
    } else {
      let ecoThreshold;
      if (isFinance) {
        ecoThreshold = moment.tz("02:00:00", "HH:mm:ss", "Asia/Kolkata");
        if (now.hour() < 12) ecoThreshold.add(1, "day");
      } else {
        ecoThreshold = moment.tz("23:00:00", "HH:mm:ss", "Asia/Kolkata");
      }

      if (now.isBefore(ecoThreshold)) attendance.status = "ECO";
      else if (attendance.status !== "LCI") attendance.status = "Present";
    }

    await attendance.save();

    return res.status(200).json({
      success: true,
      message: "Check-out successful",
      checkOutTime,
      totalHours,
      status: attendance.status,
    });
  } catch (error) {
    console.error("Error in check-out:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// -------------------- GET ATTENDANCE BY DATE --------------------
const getAttendanceByDate = async (req, res) => {
  try {
    const { employeeId, date } = req.params;
    if (!employeeId || !date) {
      return res.status(400).json({ success: false, message: "Employee ID and date are required" });
    }

    const targetDate = moment.tz(date, "YYYY-MM-DD", "Asia/Kolkata");
    const startOfDay = targetDate.clone().startOf("day").toDate();
    const endOfDay = targetDate.clone().endOf("day").toDate();

    const attendance = await Attendance.findOne({
      employeeId,
      date: { $gte: startOfDay, $lte: endOfDay },
    });

    if (!attendance) {
      return res.status(404).json({ success: false, message: "No attendance record found" });
    }

    return res.status(200).json({ success: true, data: attendance });
  } catch (error) {
    console.error("Error fetching attendance:", error);
    return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
  }
};

// -------------------- MONTHLY ATTENDANCE --------------------
const getMonthlyAttendanceDetails = async (req, res) => {
  try {
    const { employeeId, year, month } = req.params;
    if (!employeeId || !year || !month) {
      return res.status(400).json({ success: false, message: "Employee ID, year, and month are required" });
    }

    const currentDate = moment.tz("Asia/Kolkata");
    const requestYear = parseInt(year);
    const requestMonth = parseInt(month);

    // Financial year start
    const fyStartYear = requestMonth >= 4 ? requestYear : requestYear - 1;
    const startDate21stApril = moment.tz([fyStartYear, 3, 21], "Asia/Kolkata");

    // Month start/end
    let startDate = moment.tz([requestYear, requestMonth - 1, 1], "Asia/Kolkata");
    let endDate = moment.tz([requestYear, requestMonth - 1, startDate.daysInMonth()], "Asia/Kolkata");

    if (requestYear === currentDate.year() && requestMonth === currentDate.month() + 1) {
      endDate = currentDate.clone();
    }

    const totalDaysUptoCurrentDate = endDate.date();

    const holidays = await Holidays.find({
      date: { $gte: startDate.toDate(), $lte: endDate.toDate() },
    });

    const holidayCount = holidays.length;

    let weekendCount = 0;
    for (let d = 1; d <= totalDaysUptoCurrentDate; d++) {
      const dayOfWeek = moment.tz([requestYear, requestMonth - 1, d], "Asia/Kolkata").day();
      if (dayOfWeek === 0 || dayOfWeek === 6) weekendCount++;
    }

    const totalWorkingDays = totalDaysUptoCurrentDate - (weekendCount + holidayCount);

    const detailedAttendanceData = await Attendance.find({
      employeeId,
      date: { $gte: startDate21stApril.toDate(), $lte: currentDate.toDate() },
    });

    const attendanceData = await Attendance.aggregate([
      { $match: { employeeId: new mongoose.Types.ObjectId(employeeId), date: { $gte: startDate.toDate(), $lte: endDate.toDate() } } },
      { $group: {
        _id: null,
        totalPresent: { $sum: { $cond: [{ $eq: ["$status", "Present"] }, 1, 0] } },
        totalAbsent: { $sum: { $cond: [{ $eq: ["$status", "Absent"] }, 1, 0] } },
        totalOnLeave: { $sum: { $cond: [{ $eq: ["$status", "On Leave"] }, 1, 0] } },
      }}
    ]);

    const attendance = attendanceData[0] || { totalPresent: 0, totalAbsent: 0, totalOnLeave: 0 };

    const totalPresentPercentage = totalWorkingDays > 0
      ? ((attendance.totalPresent / totalWorkingDays) * 100).toFixed(2)
      : "0.00";

    const dayWiseAttendanceData = Array.from({ length: totalDaysUptoCurrentDate }, (_, i) => {
      const day = i + 1;
      const dayDate = moment.tz([requestYear, requestMonth - 1, day], "Asia/Kolkata");
      const isWeekend = dayDate.day() === 0 || dayDate.day() === 6;
      const isHoliday = holidays.some(holiday => moment.tz(holiday.date, "Asia/Kolkata").isSame(dayDate, "day"));
      const record = detailedAttendanceData.find(rec => moment.tz(rec.date, "Asia/Kolkata").isSame(dayDate, "day"));

      let status = "";
      if (record && record.checkIn) {
        status = isHoliday ? "Present" : record.status || "Present";
      } else if (isHoliday || isWeekend) {
        status = "Holiday";
      } else if (dayDate.isBefore(currentDate, "day")) {
        status = "Absent";
      }

      return { date: dayDate.toDate(), status };
    });

    return res.status(200).json({
      success: true,
      message: "Monthly attendance with holidays retrieved successfully",
      data: {
        year: requestYear,
        month: requestMonth,
        totalDaysUptoCurrentDate,
        totalHolidays: holidayCount,
        totalWeekends: weekendCount,
        totalWorkingDays,
        totalPresent: attendance.totalPresent,
        totalAbsent: attendance.totalAbsent,
        totalOnLeave: attendance.totalOnLeave,
        dayWiseAttendanceData,
        totalPresentPercentage,
      },
    });

  } catch (error) {
    console.error("Error fetching monthly attendance with holidays:", error);
    return res.status(500).json({
      success: false,
      message: "An error occurred while processing your request",
      error: error.message,
    });
  }
};

// -------------------- UPDATE ATTENDANCE --------------------
const updateAttendance = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, checkIn, checkOut } = req.body;

    if (!req.isAdmin) {
      return res.status(403).json({ success: false, message: "You do not have permission to perform this action" });
    }

    const attendance = await Attendance.findByIdAndUpdate(id, { status, checkIn, checkOut }, { new: true });
    if (!attendance) return res.status(404).json({ success: false, message: "Attendance not found" });

    return res.status(200).json({ success: true, message: "Attendance updated successfully", data: attendance });
  } catch (error) {
    console.error("Error updating attendance:", error);
    return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
  }
};

// -------------------- EMPLOYEE TOTAL ATTENDANCE SUMMARY --------------------
const getEmployeeTotalAttendanceSummary = async (req, res) => {
  try {
    const { employeeId } = req.params;
    if (!employeeId) return res.status(400).json({ success: false, message: "Employee ID is required" });

    const employee = await User.findById(employeeId);
    if (!employee) return res.status(404).json({ success: false, message: "Employee not found" });

    const joiningDate = moment.tz(employee.joiningDate, "Asia/Kolkata").startOf("day");
    const today = moment.tz("Asia/Kolkata").subtract(1, "day").startOf("day");
    const totalDaysSinceJoining = today.diff(joiningDate, "days") + 1;

    const holidays = await Holidays.find({ date: { $gte: joiningDate.toDate(), $lte: today.toDate() } });
    const totalHolidays = holidays.length;

    let totalWeekends = 0;
    for (let d = joiningDate.clone(); d.isSameOrBefore(today); d.add(1, "day")) {
      const day = d.day();
      if (day === 0 || day === 6) totalWeekends++;
    }

    const totalWorkingDays = totalDaysSinceJoining - (totalHolidays + totalWeekends);

    const attendanceSummary = await Attendance.aggregate([
      { $match: { employeeId: new mongoose.Types.ObjectId(employeeId), date: { $gte: joiningDate.toDate(), $lte: today.toDate() } } },
      { $group: {
        _id: null,
        totalPresent: { $sum: { $cond: [{ $eq: ["$status", "Present"] }, 1, 0] } },
        totalAbsent: { $sum: { $cond: [{ $eq: ["$status", "Absent"] }, 1, 0] } },
        totalOnLeave: { $sum: { $cond: [{ $eq: ["$status", "On Leave"] }, 1, 0] } },
      }}
    ]);

    const summary = attendanceSummary[0] || { totalPresent: 0, totalAbsent: 0, totalOnLeave: 0 };
    const totalPresentPercentage = totalWorkingDays > 0 ? ((summary.totalPresent / totalWorkingDays) * 100).toFixed(2) : 0;

    return res.status(200).json({
      success: true,
      message: "Employee attendance summary retrieved successfully",
      data: {
        employeeId,
        joiningDate: employee.joiningDate,
        totalDaysSinceJoining,
        totalHolidays,
        totalWeekends,
        totalWorkingDays,
        totalPresent: summary.totalPresent,
        totalAbsent: summary.totalAbsent,
        totalOnLeave: summary.totalOnLeave,
        totalPresentPercentage: `${totalPresentPercentage}%`
      },
    });

  } catch (error) {
    console.error("Error fetching employee attendance summary:", error);
    return res.status(500).json({ success: false, message: "An error occurred while processing your request", error: error.message });
  }
};

module.exports = {
  checkIn,
  checkOut,
  getAttendanceByDate,
  getMonthlyAttendanceDetails,
  updateAttendance,
  getEmployeeTotalAttendanceSummary
};
