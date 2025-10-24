const cron = require("node-cron");
const mongoose = require("mongoose");
const User = require("../models/userModel");
const Attendance = require("../models/attendanceModel");
const LeaveReq = require("../models/leaveReqModel");
const moment = require("moment-timezone");

const markAbsentForMissingCheckins = async () => {
    try {
        const now = moment.tz("Asia/Kolkata");

        const today6am = now.clone().hour(6).minute(0).second(0).millisecond(0);

        const shiftDate = now.clone().subtract(1, 'day').startOf('day');
        const shiftDateEnd = now.clone().subtract(1, 'day').endOf('day');

        // console.log("now IST: ", now.format());
        // console.log("shiftDate IST: ", shiftDate.format());
        // console.log("shiftEnd IST: ", shiftDateEnd.format());
        // console.log("today6am IST: ", today6am.format());

        const dayOfWeek = shiftDate.day();

        const employees = await User.find({ role: { $ne: "admin" } }, "_id");

        // 1. Auto-checkout employees who checked in yesterday but not checked out
        const checkinOnly = await Attendance.find({
            date: {
                $gte: shiftDate.toDate(),
                $lte: today6am.toDate(),
            },
            checkIn: { $exists: true, $ne: null },
            checkOut: { $in: [null, undefined] },
        });

        for (const record of checkinOnly) {
            const employee = await User.findById(record.employeeId);

            const [inHour, inMin] = record.checkIn.split(":").map(Number);

            const checkInDate = shiftDate.clone().hour(inHour).minute(inMin);

            let checkOutDate;
            let totalHours;

            if (employee?.designationLevel === "Part Time") {
                totalHours = 5;
                checkOutDate = checkInDate.clone().add(5, 'hours');
            } else {
                totalHours = 8;
                checkOutDate = checkInDate.clone().add(8, 'hours');
            }

            const defaultCheckOut = checkOutDate.format("HH:mm:ss");

            await Attendance.updateOne(
                { _id: record._id },
                {
                    $set: {
                        checkOut: defaultCheckOut,
                        totalHours: totalHours,
                    },
                }
            );
        }


        if (checkinOnly.length > 0) {
            console.log(`Auto-checked out ${checkinOnly.length} employees at ${defaultCheckOut}.`);
        }

        // 2. Employees who checked in yesterday
        const checkedInEmployeesRaw = await Attendance.distinct("employeeId", {
            date: {
                $gte: shiftDate.toDate(),
                $lte: today6am.toDate(),
            },
            checkIn: { $exists: true, $ne: null },
        });

        const checkedInEmployees = checkedInEmployeesRaw.map(id => id.toString());

        console.log("checkedInEmployees", checkedInEmployees)

        // 3. Employees already marked (any status)
        const alreadyMarkedRaw = await Attendance.distinct("employeeId", {
            date: {
                $gte: shiftDate.toDate(),
                $lte: shiftDateEnd.toDate(),
            },
        });

        const alreadyMarked = alreadyMarkedRaw.map(id => id.toString());

        console.log("alreadyMarked", alreadyMarked)


        // 4. Weekend logic
        if (dayOfWeek === 0 || dayOfWeek === 6) {
            const holidayEntries = employees
                .filter(emp =>
                    !checkedInEmployees.includes(emp._id.toString()) &&
                    !alreadyMarked.includes(emp._id.toString())
                )
                .map(emp => ({
                    employeeId: emp._id,
                    date: shiftDate.clone().hour(16).minute(0).second(0).millisecond(0).toDate(),
                    status: "Holiday",
                }));

            if (holidayEntries.length > 0) {
                await Attendance.insertMany(holidayEntries);
                console.log(`Marked ${holidayEntries.length} employees as Holiday.`);
            } else {
                console.log("No employees marked as Holiday.");
            }
            return;
        }

        // 5. Approved leaves for that shiftDate
        const employeesOnLeaveRaw = await LeaveReq.distinct("employee", {
            startDate: { $lte: shiftDate.toDate() },
            endDate: { $gte: shiftDate.toDate() },
            leaveStatus: "Approved",
        });

        // console.log(shiftDate.toDate())

        const employeesOnLeave = employeesOnLeaveRaw.map(id => id.toString());
        console.log("employeesOnLeave", employeesOnLeave)

        const onLeaveEmployees = employeesOnLeave
            .filter(empId => !alreadyMarked.includes(empId.toString()))
            .map(empId => ({
                employeeId: empId,
                date: shiftDate.clone().hour(16).minute(0).second(0).millisecond(0).toDate(),
                status: "On Leave",
            }));

        if (onLeaveEmployees.length > 0) {
            await Attendance.insertMany(onLeaveEmployees);
            console.log(`${onLeaveEmployees.length} employees marked as On Leave.`);
        }

        // 6. Mark remaining employees as Absent
        const absentEmployees = employees
            .filter(emp =>
                !checkedInEmployees.includes(emp._id.toString()) &&
                !employeesOnLeave.includes(emp._id.toString()) &&
                !alreadyMarked.includes(emp._id.toString())
            )
            .map(emp => ({
                employeeId: emp._id,
                date: shiftDate.clone().hour(16).minute(0).second(0).millisecond(0).toDate(),
                status: "Absent",
            }));
        // console.log(absentEmployees)

        if (absentEmployees.length > 0) {
            await Attendance.insertMany(absentEmployees);
            console.log(`${absentEmployees.length} employees marked as Absent.`);
        } else {
            console.log("No employees were absent.");
        }

    } catch (error) {
        console.error("Error marking absentees:", error);
    }
};

// Schedule to run every day at 6:00 AM
const scheduleAttendanceCheck = async () => {
    cron.schedule("0 6 * * *", async () => {
        console.log("Running daily attendance check (night shift mode)...");
        await markAbsentForMissingCheckins();
    }, {
        timezone: "Asia/Kolkata"
    });
};

module.exports = scheduleAttendanceCheck;
