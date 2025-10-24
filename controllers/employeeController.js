const moment = require("moment-timezone");
const Attendance = require("../models/attendanceModel");
const User = require("../models/userModel");
const LeaveRequest = require("../models/leaveReqModel");
const Team = require("../models/teamModel");
const Holiday = require("../models/holidayModel");

// const getAllEmployeesMonthlyStats = async (req, res) => {
//   try {
//     const { year, month } = req.params;

//     if (!year || !month) {
//       return res.status(400).json({ success: false, message: "Year and month are required" });
//     }

//     const nowIST = moment.tz("Asia/Kolkata");
//     const isLateNight = nowIST.hour() < 6;
//     const today = isLateNight ? nowIST.clone().subtract(1, "day").endOf("day") : nowIST.endOf("day");

//     const startDate = moment.tz({ year: parseInt(year), month: parseInt(month) - 1, day: 1 }, "Asia/Kolkata").startOf("day").toDate();
//     const endDate = today.toDate();

//     const todayStart = today.clone().startOf("day").toDate();
//     const todayEnd = today.clone().endOf("day").toDate();

//     const todayAttendances = await Attendance.find({
//       date: {
//         $gte: todayStart,
//         $lte: todayEnd,
//       }
//     });

//     const totalLoginToday = todayAttendances.filter(att => att.status === "Present" && att.checkIn).length;

//     const todayLeaves = await LeaveRequest.find({
//       startDate: { $lte: today.toDate() },
//       endDate: { $gte: today.toDate() },
//       status: "Approved"
//     });
//     const totalOnLeaveToday = todayLeaves.length;

//     const users = await User.find({ role: { $ne: "admin" } }).populate("team");

//     const todayAbsentIds = new Set();
//     users.forEach(user => {
//       const isOnLeave = todayLeaves.some(leave => leave.employee.toString() === user._id.toString());
//       const hasCheckedIn = todayAttendances.some(att => att.employeeId.toString() === user._id.toString() && att.status === "Present" && att.checkIn);
//       if (!isOnLeave && !hasCheckedIn) {
//         todayAbsentIds.add(user._id.toString());
//       }
//     });

//     const totalAbsentToday = todayAbsentIds.size;

//     const allData = await Promise.all(
//       users.map(async (user) => {
//         const attendances = await Attendance.find({
//           employeeId: user._id,
//           date: { $gte: startDate, $lte: endDate },
//         });

//         // console.log("attendances", attendances)

//         const leaveCount = await LeaveRequest.countDocuments({
//           employee: user._id,
//           startDate: { $lte: endDate },
//           endDate: { $gte: startDate },
//           status: "Approved"
//         });

//         let totalWorkingHours = 0;
//         let checkInTimes = [];
//         let checkOutTimes = [];
//         let lateIn = 0;
//         let earlyOut = 0;
//         let totalPresent = 0;
//         let totalAbsent = 0;
//         let todayCheckIn = null;
//         let todayCheckOut = null;
//         let totalPresentExculdingToday = 0;

//         attendances.forEach((att) => {
//           const attDate = moment(att.date).tz("Asia/Kolkata").format("YYYY-MM-DD");
//           const todayFormatted = today.clone().tz("Asia/Kolkata").format("YYYY-MM-DD");

//           if (att.status === "Present") {
//             totalPresent++;

//             if (att.checkIn && att.checkOut) {
//               totalWorkingHours += att.totalHours || 0;
//               totalPresentExculdingToday++;
//             }

//             if (att.checkIn) {
//               checkInTimes.push(att.checkIn);
//               let lateThreshold = moment.tz("17:00", "HH:mm", "Asia/Kolkata");
//               if (user.designationLevel === "Part Time") {
//                 lateThreshold = moment.tz("19:30", "HH:mm", "Asia/Kolkata");
//               }
//               const checkInIST = moment.tz(att.checkIn, "HH:mm", "Asia/Kolkata");
//               const lateCheckIn = checkInIST.isAfter(lateThreshold);

//               if (lateCheckIn) lateIn++;
//             }

//             if (att.checkOut) {
//               checkOutTimes.push(att.checkOut);

//               const minimumHours = user.designationLevel === "Part Time" ? 4 : 8;

//               const isEarly = (att.totalHours || 0) < minimumHours;
//               if (isEarly) earlyOut++;
//             }

//           }

//           if (att.status === "Absent") {
//             totalAbsent++;
//           }

//           if (attDate === todayFormatted) {
//             todayCheckIn = att.checkIn || null;
//             todayCheckOut = att.checkOut || null;
//           }
//         });

//         // console.log(checkInTimes)

//         const avgWorkingHours = totalPresentExculdingToday > 0 ? (totalWorkingHours / totalPresentExculdingToday).toFixed(2) : 0;
//         const avgCheckIn = checkInTimes.length > 0 ? averageTime(checkInTimes) : null;
//         const avgCheckOut = checkOutTimes.length > 0 ? averageTime(checkOutTimes) : null;

//         const totalDays = moment(endDate).diff(moment(startDate), "days") + 1;

//         const holidays = await Holiday.find({
//           date: { $gte: startDate, $lte: today },
//         });
//         const totalHolidays = holidays.length;

//         let totalWeekends = 0;
//         let d = moment(startDate).tz("Asia/Kolkata");
//         const end = moment(today).tz("Asia/Kolkata");
//         while (d.isSameOrBefore(end)) {
//           const day = d.day();
//           if (day === 0 || day === 6) {
//             totalWeekends++;
//           }
//           d.add(1, 'day');
//         }


//         const totalWorkingDays = totalDays - (totalHolidays + totalWeekends);

//         return {
//           employeeId: user._id,
//           name: `${user.firstName} ${user.lastName}`,
//           email: user.email,
//           designation: user.designation,
//           designationLevel: user.designationLevel,
//           profilePicture: user.profilePicture,
//           team: user.team?.name || null,
//           totalWorkingDays,
//           totalPresent,
//           totalAbsent,
//           leaveTaken: leaveCount,
//           lateIn,
//           earlyOut,
//           avgWorkingHours,
//           avgCheckIn,
//           avgCheckOut,
//           todayCheckIn,
//           todayCheckOut,
//         };
//       })
//     );

//     const teamwiseData = {};

//     users.forEach(user => {
//       const teamName = user.team?.name || "No Team";

//       if (!teamwiseData[teamName]) {
//         teamwiseData[teamName] = {
//           present: 0,
//           absent: 0,
//           leave: 0
//         };
//       }

//       const userIdStr = user._id.toString();

//       const isOnLeave = todayLeaves.some(leave => leave.employee.toString() === userIdStr);
//       const hasCheckedIn = todayAttendances.some(att => att.employeeId.toString() === userIdStr && att.status === "Present" && att.checkIn);

//       if (isOnLeave) {
//         teamwiseData[teamName].leave += 1;
//       } else if (hasCheckedIn) {
//         teamwiseData[teamName].present += 1;
//       } else {
//         teamwiseData[teamName].absent += 1;
//       }
//     });


//     res.status(200).json({
//       success: true,
//       message: "Monthly stats fetched successfully",
//       employees: allData,
//       totalLoginToday,
//       totalOnLeaveToday,
//       totalAbsentToday,
//       teamwiseData
//     });
//   } catch (err) {
//     console.error("Error in getAllEmployeesMonthlyStats:", err);
//     res.status(500).json({ success: false, message: "Internal server error", error: err.message });
//   }
// };

const getAllEmployeesMonthlyStats = async (req, res) => {
  try {
    const { year, month } = req.params;

    if (!year || !month) {
      return res.status(400).json({ success: false, message: "Year and month are required" });
    }

    const nowIST = moment.tz("Asia/Kolkata");
    const isLateNight = nowIST.hour() < 6;
    const today = isLateNight ? nowIST.clone().subtract(1, "day").endOf("day") : nowIST.endOf("day");

    const startDate = moment.tz({ year: parseInt(year), month: parseInt(month) - 1, day: 1 }, "Asia/Kolkata").startOf("day").toDate();
    const endDate = today.toDate();

    const todayStart = today.clone().startOf("day").toDate();
    const todayEnd = today.clone().endOf("day").toDate();

    const todayAttendances = await Attendance.find({
      date: { $gte: todayStart, $lte: todayEnd }
    });

    const totalLoginToday = todayAttendances.filter(att => att.status === "Present" && att.checkIn).length;

    const todayLeaves = await LeaveRequest.find({
      startDate: { $lte: today.toDate() },
      endDate: { $gte: today.toDate() },
      status: "Approved"
    });
    const totalOnLeaveToday = todayLeaves.length;

    const users = await User.find({ role: { $ne: "admin" } }).populate("team");

    const todayAbsentIds = new Set();
    users.forEach(user => {
      const isOnLeave = todayLeaves.some(leave => leave.employee.toString() === user._id.toString());
      const hasCheckedIn = todayAttendances.some(att => att.employeeId.toString() === user._id.toString() && ["Present", "LCI", "Half Day"].includes(att.status));
      if (!isOnLeave && !hasCheckedIn) {
        todayAbsentIds.add(user._id.toString());
      }
    });

    const totalAbsentToday = todayAbsentIds.size;

    const allData = await Promise.all(
      users.map(async (user) => {
        const attendances = await Attendance.find({
          employeeId: user._id,
          date: { $gte: startDate, $lte: endDate },
        });

        const leaveCount = await LeaveRequest.countDocuments({
          employee: user._id,
          startDate: { $lte: endDate },
          endDate: { $gte: startDate },
          status: "Approved"
        });

        let totalWorkingHours = 0;
        let checkInTimes = [];
        let checkOutTimes = [];
        let lateIn = 0;
        let earlyOut = 0;
        let totalPresent = 0;
        let totalAbsent = 0;
        let totalHalfDay = 0;
        let totalLateCheckIn = 0;
        let todayCheckIn = null;
        let todayCheckOut = null;
        let totalPresentExcludingToday = 0;

        attendances.forEach((att) => {
          const attDate = moment(att.date).tz("Asia/Kolkata").format("YYYY-MM-DD");
          const todayFormatted = today.clone().tz("Asia/Kolkata").format("YYYY-MM-DD");

          if (["Present", "LCI", "Half Day"].includes(att.status)) {
            totalPresent++;

            if (att.checkIn && att.checkOut) {
              totalWorkingHours += att.totalHours || 0;
              totalPresentExcludingToday++;
            }

            if (att.status === "LCI") lateIn++;
            if (att.status === "Half Day") earlyOut++;

            if (att.checkIn) checkInTimes.push(att.checkIn);
            if (att.checkOut) checkOutTimes.push(att.checkOut);
          }

          if (att.status === "Absent") totalAbsent++;

          if (att.status === "Half Day") totalHalfDay++;
          if (att.status === "LCI") totalLateCheckIn++;

          if (attDate === todayFormatted) {
            todayCheckIn = att.checkIn || null;
            todayCheckOut = att.checkOut || null;
          }
        });

        const avgWorkingHours = totalPresentExcludingToday > 0 ? (totalWorkingHours / totalPresentExcludingToday).toFixed(2) : 0;
        const avgCheckIn = checkInTimes.length > 0 ? averageTime(checkInTimes) : null;
        const avgCheckOut = checkOutTimes.length > 0 ? averageTime(checkOutTimes) : null;

        const totalDays = moment(endDate).diff(moment(startDate), "days") + 1;

        const holidays = await Holiday.find({ date: { $gte: startDate, $lte: today } });
        const totalHolidays = holidays.length;

        let totalWeekends = 0;
        let d = moment(startDate).tz("Asia/Kolkata");
        const end = moment(today).tz("Asia/Kolkata");
        while (d.isSameOrBefore(end)) {
          const day = d.day();
          if (day === 0 || day === 6) totalWeekends++;
          d.add(1, 'day');
        }

        const totalWorkingDays = totalDays - (totalHolidays + totalWeekends);

        return {
          employeeId: user._id,
          name: `${user.firstName} ${user.lastName}`,
          email: user.email,
          designation: user.designation,
          designationLevel: user.designationLevel,
          profilePicture: user.profilePicture,
          team: user.team?.name || null,
          totalWorkingDays,
          totalPresent,
          totalAbsent,
          leaveTaken: leaveCount,
          lateIn: totalLateCheckIn,
          earlyOut: totalHalfDay,
          avgWorkingHours,
          avgCheckIn,
          avgCheckOut,
          todayCheckIn,
          todayCheckOut,
        };
      })
    );

    const teamwiseData = {};

    users.forEach(user => {
      const teamName = user.team?.name || "No Team";
      if (!teamwiseData[teamName]) teamwiseData[teamName] = { present: 0, absent: 0, leave: 0, lateIn: 0, halfDay: 0 };

      const userIdStr = user._id.toString();
      const attendanceToday = todayAttendances.find(att => att.employeeId.toString() === userIdStr);

      const isOnLeave = todayLeaves.some(leave => leave.employee.toString() === userIdStr);
      if (isOnLeave) {
        teamwiseData[teamName].leave += 1;
      } else if (attendanceToday) {
        teamwiseData[teamName].present += 1;
        if (attendanceToday.status === "LCI") teamwiseData[teamName].lateIn += 1;
        if (attendanceToday.status === "Half Day") teamwiseData[teamName].halfDay += 1;
      } else {
        teamwiseData[teamName].absent += 1;
      }
    });

    res.status(200).json({
      success: true,
      message: "Monthly stats fetched successfully",
      employees: allData,
      totalLoginToday,
      totalOnLeaveToday,
      totalAbsentToday,
      teamwiseData
    });

  } catch (err) {
    console.error("Error in getAllEmployeesMonthlyStats:", err);
    res.status(500).json({ success: false, message: "Internal server error", error: err.message });
  }
};


function averageTime(timeStrings) {
  const totalMinutes = timeStrings.reduce((acc, time) => {
    const [hour, minute] = time.split(":").map(Number);
    return acc + hour * 60 + minute;
  }, 0);

  const avg = totalMinutes / timeStrings.length;
  const hours = Math.floor(avg / 60);
  const minutes = Math.round(avg % 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

module.exports = {
  getAllEmployeesMonthlyStats,
};
