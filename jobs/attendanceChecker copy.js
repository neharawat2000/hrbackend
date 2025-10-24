const cron = require("node-cron");
const mongoose = require("mongoose");
const User = require("../models/userModel");
const Attendance = require("../models/attendanceModel");
const LeaveReq = require("../models/leaveReqModel");

const markAbsentForMissingCheckins = async () => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const dayOfWeek = today.getDay();

        const employees = await User.find({ role: { $ne: "admin" } }, "_id");

        // 1. Auto-checkout logic
        const checkinOnly = await Attendance.find({
            date: today,
            checkIn: { $exists: true, $ne: null },
            checkOut: { $in: [null, undefined] },
        });

        const now = new Date();
        const defaultCheckOut = now.toTimeString().slice(0, 5);

        for (const record of checkinOnly) {
            const [inHour, inMin] = record.checkIn.split(":").map(Number);
            const [outHour, outMin] = defaultCheckOut.split(":").map(Number);

            const checkInDate = new Date(today);
            checkInDate.setHours(inHour, inMin);

            const checkOutDate = new Date(today);
            checkOutDate.setHours(outHour, outMin);

            const totalHours = Math.max(
                (checkOutDate - checkInDate) / (1000 * 60 * 60), // in hours
                0
            );

            await Attendance.updateOne(
                { _id: record._id },
                {
                    $set: {
                        checkOut: defaultCheckOut,
                        totalHours: parseFloat(totalHours.toFixed(2)),
                    },
                }
            );
        }

        if (checkinOnly.length > 0) {
            console.log(`Auto-checked out ${checkinOnly.length} employees at ${defaultCheckOut}.`);
        }

        // 2. Check-ins
        const checkedInEmployees = await Attendance.distinct("employeeId", {
            date: today,
            checkIn: { $exists: true, $ne: null },
        });

        // 3. Already marked employees (any status)
        const alreadyMarked = await Attendance.distinct("employeeId", { date: today });

        // 4. Weekend logic
        if (dayOfWeek === 0 || dayOfWeek === 6) {
            const holidayEntries = employees
                .filter(emp =>
                    !checkedInEmployees.includes(emp._id.toString()) &&
                    !alreadyMarked.includes(emp._id.toString())
                )
                .map(emp => ({
                    employeeId: emp._id,
                    date: today,
                    status: "Holiday",
                }));

            if (holidayEntries.length > 0) {
                await Attendance.insertMany(holidayEntries);
                console.log(`Marked ${holidayEntries.length} employees as Holiday.`);
            } else {
                console.log("No employees marked as Holiday (some have checked in or already marked).");
            }
            return;
        }

        // 5. Leave logic
        const employeesOnLeave = await LeaveReq.distinct("employeeId", {
            startDate: { $lte: today },
            endDate: { $gte: today },
            status: "Approved",
        });

        const onLeaveEmployees = employeesOnLeave
            .filter(empId => !alreadyMarked.includes(empId.toString()))
            .map(empId => ({
                employeeId: empId,
                date: today,
                status: "On Leave",
            }));

        if (onLeaveEmployees.length > 0) {
            await Attendance.insertMany(onLeaveEmployees);
            console.log(`${onLeaveEmployees.length} employees marked as On Leave.`);
        }

        // 6. Absent logic
        const absentEmployees = employees
            .filter(emp =>
                !checkedInEmployees.includes(emp._id.toString()) &&
                !employeesOnLeave.includes(emp._id.toString()) &&
                !alreadyMarked.includes(emp._id.toString())
            )
            .map(emp => ({
                employeeId: emp._id,
                date: today,
                status: "Absent",
            }));

        if (absentEmployees.length > 0) {
            await Attendance.insertMany(absentEmployees);
            console.log(`${absentEmployees.length} employees marked as Absent.`);
        } else {
            console.log("No employees were absent today.");
        }

    } catch (error) {
        console.error("Error marking absentees:", error);
    }
};



const scheduleAttendanceCheck = () => {
    cron.schedule("45 19 * * *", async () => {
        console.log("Running daily attendance check...");
        await markAbsentForMissingCheckins();
    });
};


module.exports = scheduleAttendanceCheck;
