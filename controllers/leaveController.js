const LeaveReq = require("../models/leaveReqModel");
const User = require("../models/userModel");
const Holiday = require("../models/holidayModel");
const Team = require("../models/teamModel");
const dayjs = require('dayjs');
const moment = require("moment-timezone");
const { sendNotification } = require("./notificationController");
const sgMail = require('@sendgrid/mail');
sgMail.setApiKey(process.env.SENDGRID_API_KEY);


const applyLeave = async (req, res) => {
  try {
    const employee = req.userId;
    const { leaveType, startDate, endDate } = req.body;

    if (!leaveType || !startDate || !endDate || !employee) {
      return res.status(400).json({ success: false, message: "All fields are required" });
    }

    const start = moment.tz(startDate, "Asia/Kolkata").startOf('day');
    const end = endDate ? moment.tz(endDate, "Asia/Kolkata").endOf('day') : start.clone().endOf('day');

    if (!start.isValid() || !end.isValid() || end.isBefore(start)) {
      return res.status(400).json({ success: false, message: "Invalid date range" });
    }

    const holidays = await Holiday.find({
      date: { $gte: start.toDate(), $lte: end.toDate() }
    }).select('date -_id');

    const holidayDates = holidays.map(h => moment(h.date).format("YYYY-MM-DD"));

    const existingLeaves = await LeaveReq.find({
      employee,
      leaveStatus: { $in: ['Approved', 'Pending'] },
      $or: [
        { startDate: { $lte: end.toDate() }, endDate: { $gte: start.toDate() } }
      ]
    });

    const alreadyOnLeave = new Set();
    for (let leave of existingLeaves) {
      let curr = moment(leave.startDate).startOf('day');
      const leaveEnd = moment(leave.endDate).endOf('day');
      while (curr.isSameOrBefore(leaveEnd)) {
        alreadyOnLeave.add(curr.format("YYYY-MM-DD"));
        curr.add(1, 'day');
      }
    }

    let workingDays = 0;
    let current = moment(start);
    while (current.isSameOrBefore(end)) {
      const dayOfWeek = current.day();
      const isWeekend = (dayOfWeek === 0 || dayOfWeek === 6);
      const isHoliday = holidayDates.includes(current.format("YYYY-MM-DD"));
      const isAlreadyOnLeave = alreadyOnLeave.has(current.format("YYYY-MM-DD"));

      if (!isWeekend && !isHoliday && !isAlreadyOnLeave) {
        workingDays++;
      }
      current.add(1, 'day');
    }

    if (workingDays <= 0) {
      return res.status(400).json({
        success: false,
        message: "No valid working days found or overlapping leave detected."
      });
    }

    const totalDays = workingDays;
    const user = await User.findById(employee);
    if (!user) return res.status(404).json({ success: false, message: "Employee not found" });

    if (leaveType === 'Sick' && totalDays > user.leavesInfo.remainingSickLeaves) {
      return res.status(400).json({ success: false, message: `Not enough remaining sick leaves (${user.leavesInfo.remainingSickLeaves})` });
    }
    if (leaveType === 'Vacation' && totalDays > user.leavesInfo.remainingVacationLeaves) {
      return res.status(400).json({ success: false, message: `Not enough remaining vacation leaves (${user.leavesInfo.remainingVacationLeaves})` });
    }

    let recipients = [];
    let assignedForApprovalTo;

    if (user.role === 'lead') {
        const adminUser = await User.findOne({ role: 'admin' });
        if (!adminUser) {
            return res.status(404).json({ success: false, message: "Admin user not found" });
        }
        assignedForApprovalTo = adminUser._id;
        recipients.push(adminUser._id);

    } else {
        const team = await Team.findById(user.team);

        if (team && team.teamLead) {
            assignedForApprovalTo = team.teamLead;
            recipients.push(team.teamLead);
        } else {
            const adminUser = await User.findOne({ role: 'admin' });
            if (!adminUser) {
                return res.status(404).json({ success: false, message: "Admin user not found" });
            }
            assignedForApprovalTo = adminUser._id;
            recipients.push(adminUser._id);
        }
    }

    if (recipients.length > 0) {
        await sendNotification({
            recipientIds: recipients,
            type: 'leave_request',
            title: 'Leave Request',
            message: `${user.firstName} has applied for leave request.`,
            io: req.app.get('io')
        });
    }
    const leaveRequest = new LeaveReq({
      totalDays,
      leaveType,
      startDate: start.toDate(),
      endDate: end.toDate(),
      employee,
      leaveStatus: "Pending",
      assignedForApprovalTo
    });

    await leaveRequest.save();

    user.leavesInfo.leaveRequests.push(leaveRequest._id);
    await user.save();

    const approverUser = await User.findById(assignedForApprovalTo);
    if (process.env.SENDGRID_FROM_EMAIL && approverUser?.email) {
      await sgMail.send({
        to: approverUser.email,
        from: {
          email: process.env.SENDGRID_FROM_EMAIL,
          name: "Fusiontecz HR Team",
        },
        subject: "New Leave Request Submitted",
        html: `
            <p>Dear ${approverUser.firstName},</p>
            <p>${user.firstName} ${user.lastName} has applied for leave ${start.isSame(end, 'day')? `on <strong>${start.format('DD MMM YYYY')}</strong>`
            : `from <strong>${start.format('DD MMM YYYY')}</strong> to <strong>${end.format('DD MMM YYYY')}</strong>`}. </p>
            <p>Please review and approve or reject the leave request in the employee portal.</p>
            <p>Best regards,</p>
            <p><strong>Fusiontecz HR Team</strong></p>
        `,
      });
    }

    return res.status(201).json({
      success: true,
      message: "Leave request submitted successfully",
      leaveRequest,
    });

  } catch (error) {
    console.error("Error applying for leave:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};


const getAssignedLeaveRequests = async (req, res) => {
    try {
        const teamLeadId = req.userId;

        if (!req.isLead && !req.isAdmin) {
            return res.status(403).json({
                success: false,
                message: "Forbidden",
            })
        }

        const leaveRequests = await LeaveReq.find({ assignedForApprovalTo: teamLeadId })
            .populate("employee", "firstName lastName leavesInfo designation profilePicture email")
            .sort({ createdAt: -1 });
        // console.log("-----------request-------", leaveRequests)
        return res.status(200).json({
            success: true,
            count: leaveRequests.length,
            leaveRequests,
        });
    } catch (error) {
        console.error("Error fetching assigned leave requests:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while fetching assigned leave requests.",
        });
    }
};

const getAllLeaveRequests = async (req, res) => {
    try {
        const leaveRequests = await LeaveReq.find()
        return res.status(200).json({ success: true, data: leaveRequests });
    } catch (error) {
        console.error("Error fetching leave requests:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};

const getEmployeeLeaveRequests = async (req, res) => {
    try {
        const { employeeId } = req.params;

        if (employeeId !== req.userId && !req.isAdmin) {
            return res.status(403).json({ success: false, message: "Forbidden" });
        }

        const leaveRequests = await LeaveReq.find({ employee: employeeId });

        return res.status(200).json({ success: true, data: leaveRequests });

    } catch (error) {
        console.error("Error fetching employee leave requests:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};

const updateLeaveStatus = async (req, res) => {
    try {
        const { leaveId } = req.params;
        const { leaveStatus } = req.body;

        if (!req.isLead && !req.isAdmin) {
            return res.status(403).json({ success: false, message: "Forbidden" });
        }

        if (!["Approved", "Rejected"].includes(leaveStatus)) {
            return res.status(400).json({ success: false, message: "Invalid leave status" });
        }

        const leaveRequest = await LeaveReq.findById(leaveId);
        if (!leaveRequest) {
            return res.status(404).json({ success: false, message: "Leave request not found" });
        }

        if (leaveRequest.assignedForApprovalTo.toString() !== req.userId) {
            return res.status(403).json({ success: false, message: "You can only approve or reject the leaves of your team memebers." });
        }

        const user = await User.findById(leaveRequest.employee);
        if (!user) {
            return res.status(404).json({ success: false, message: "Employee not found" });
        }

        leaveRequest.leaveStatus = leaveStatus;
        leaveRequest.approvedOn = new Date();
        await leaveRequest.save();

        await sendNotification({
            recipientIds: [user._id],
            type: `leave_request_${leaveStatus.toLowerCase()}`,
            title: `Leave ${leaveStatus}`,
            message: `Your leave has been ${leaveStatus}`,
            io: req.app.get('io')
        });

        if (user.email) {
            try {
                const emailResponse = await sgMail.send({
                    to: user.email,
                    from: {
                        email: process.env.SENDGRID_FROM_EMAIL,
                        name: "Fusiontecz HR Team"
                    },
                    subject: `Your leave has been ${leaveStatus}`,
                    html: `
                        <p>Dear ${user.firstName},</p>
                        <p>Your leave ${moment(leaveRequest.startDate).isSame(moment(leaveRequest.endDate), 'day') 
                        ? `on <strong>${moment(leaveRequest.startDate).format('DD MMM YYYY')}</strong>` 
                        : `from <strong>${moment(leaveRequest.startDate).format('DD MMM YYYY')}</strong> to <strong>${moment(leaveRequest.endDate).format('DD MMM YYYY')}</strong>`} has been <strong>${leaveStatus}</strong>.</p>
                        <p>Please contact your lead or HR if you have any questions.</p>
                        <p>Best regards,</p>
                        <p><strong>Fusiontecz HR Team</strong></p>
                    `
                });

                // console.log("------------ SendGrid Response:", emailResponse);

            } catch (emailError) {
                console.error("Error sending email:", emailError);
            }
        }


        if (leaveStatus === "Approved") {
            const { leaveType, totalDays } = leaveRequest;

            if (leaveType === "Vacation") {
                user.leavesInfo.totalVacationLeaves += totalDays;
                user.leavesInfo.remainingVacationLeaves = Math.max(0, user.leavesInfo.remainingVacationLeaves - totalDays);
            } else if (leaveType === "Sick") {
                user.leavesInfo.totalSickLeaves += totalDays;
                user.leavesInfo.remainingSickLeaves = Math.max(0, user.leavesInfo.remainingSickLeaves - totalDays);
            }
            await user.save();
        }

        return res.status(200).json({ success: true, message: `Leave request ${leaveStatus}`, leaveRequest });
    } catch (error) {
        console.error("Error updating leave status:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};

const deleteLeaveRequest = async (req, res) => {
    try {
        const { leaveId } = req.params;

        const leaveRequest = await LeaveReq.findById(leaveId);
        if (!leaveRequest) {
            return res.status(404).json({ success: false, message: "Leave request not found" });
        }

        const user = await User.findById(leaveRequest.employee);
        if (leaveRequest.leaveStatus === "Approved") {
            const { leaveType, totalDays } = leaveRequest;

            if (leaveType === "Vacation") {
                user.leavesInfo.totalVacationLeaves = Math.max(0, user.leavesInfo.totalVacationLeaves - totalDays);
                user.leavesInfo.remainingVacationLeaves += totalDays;
            } else if (leaveType === "Sick") {
                user.leavesInfo.totalSickLeaves = Math.max(0, user.leavesInfo.totalSickLeaves - totalDays);
                user.leavesInfo.remainingSickLeaves += totalDays;
            }
        }

        await leaveRequest.deleteOne();

        return res.status(200).json({ success: true, message: "Leave request deleted successfully" });

    } catch (error) {
        console.error("Error deleting leave request:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};

const getLeaveCalendarData = async (req, res) => {
    try {
        const userId = req.userId;

        const now = moment().tz('Asia/Kolkata');
        const endDate = now.clone().endOf('month');
        const startDate = endDate.clone().subtract(11, 'months').startOf('month');

        const leaves = await LeaveReq.find({
            employee: userId,
            startDate: { $lte: endDate.toDate() },
            endDate: { $gte: startDate.toDate() },
        });

        const leaveData = {};
        const monthList = [];
        let temp = startDate.clone();

        for (let i = 0; i < 12; i++) {
            const key = temp.format('YYYY-MM');
            leaveData[key] = {};
            monthList.push(key);
            temp = temp.add(1, 'month');
        }

        leaves.forEach((leave) => {
            const start = moment.tz(leave.startDate, 'Asia/Kolkata').startOf('day');
            const end = moment.tz(leave.endDate, 'Asia/Kolkata').startOf('day');

            const typePrefix = leave.leaveType?.toLowerCase() === 'vacation' ? 'vacation' : 'sick';
            const statusSuffix = leave.leaveStatus?.toLowerCase();

            if (statusSuffix === 'rejected') return;
            const label = `${typePrefix}-${statusSuffix}`;

            let current = start.clone();
            while (current.isSameOrBefore(end, 'day')) {
                if (current.isBefore(startDate) || current.isAfter(endDate)) {
                    current.add(1, 'day');
                    continue;
                }

                const key = current.format('YYYY-MM');
                const day = current.date();

                if (!leaveData[key]) leaveData[key] = {};
                leaveData[key][day] = label;

                current.add(1, 'day');
            }
        });

        return res.json({ leaveData });
    } catch (err) {
        console.error('Error fetching leave calendar data:', err);
        return res.status(500).json({ message: 'Server error' });
    }
};

module.exports = {
    applyLeave,
    getAssignedLeaveRequests,
    getAllLeaveRequests,
    getEmployeeLeaveRequests,
    updateLeaveStatus,
    deleteLeaveRequest,
    getLeaveCalendarData,
    getAssignedLeaveRequests
}