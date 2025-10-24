const PayslipRequest = require("../models/paySlipModel");
const User = require("../models/userModel");
const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const moment = require("moment");
const streamBuffers = require("stream-buffers");
const cloudinary = require('../helpers/cloudinary')
const { sendNotification } = require("./notificationController");
const Attendance = require("../models/attendanceModel");
const Holidays = require("../models/holidayModel");

const requestPayslip = async (req, res) => {
    try {
        const userId = req.userId;

        const { month } = req.body; // month format: "YYYY-MM"

        const user = await User.findById(userId);

        if (!user || !user.joiningDate) {
            return res.status(404).json({ success: false, message: "User not found or missing joining date" });
        }

        const joinMonth = moment(user.joiningDate).startOf("month");
        const requestedMonth = moment(month, "YYYY-MM").startOf("month");

        if (requestedMonth.isBefore(joinMonth)) {
            return res.status(400).json({ success: false, message: "Cannot request payslip before joining date" });
        }

        const exists = await PayslipRequest.findOne({ userId, month });
        if (exists) {
            return res.status(400).json({ success: false, message: "Already requested" });
        }

        const request = new PayslipRequest({ userId, month });
        await request.save();

        const admin = await User.findOne({ role: 'admin' });

        await sendNotification({
            recipientIds: [admin._id],
            type: 'payslip_request',
            title: 'Payslip Request',
            message: `${user.firstName} has request for a payslip.`,
            io: req.app.get('io')
        });


        res.json({ success: true, message: "Payslip request submitted" });
    } catch (err) {
        console.error("Error in requesting payslip:", err.message);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

const getRequestStatus = async (req, res) => {
    try {
        const userId = req.userId;
        let requests = [];

        if (req.isAdmin) {
            requests = await PayslipRequest.find()
                .populate("userId")
                .sort({ createdAt: -1 });
        } else {
            requests = await PayslipRequest.find({ userId })
                .populate("userId")
                .sort({ createdAt: -1 });
        }

        const requestsWithSalary = await Promise.all(
            requests.map(async (reqItem) => {
                const user = reqItem.userId;
                const month = reqItem.month;
                const baseSalary = user.salary || 0;
                const allowedLeaves = 10;
                const startOfMonth = moment(`${month}-01`, "YYYY-MM-DD");
                const endOfMonth = startOfMonth.clone().endOf("month");
                const financialYearStart =
                    startOfMonth.month() >= 3
                        ? moment(`${startOfMonth.year()}-04-01`)
                        : moment(`${startOfMonth.year() - 1}-04-01`);
                const financialYearEnd = financialYearStart.clone().add(1, "year").subtract(1, "day");

                const attendanceRecords = await Attendance.find({
                    employeeId: user._id,
                    date: { $gte: startOfMonth.toDate(), $lte: endOfMonth.toDate() },
                });

                const holidays = await Holidays.find({
                    date: { $gte: startOfMonth.toDate(), $lte: endOfMonth.toDate() },
                });

                const totalLeavesTaken =
                    user.leavesInfo?.leaveRequests?.filter((l) =>
                        moment(l.date).isBetween(financialYearStart, financialYearEnd, null, "[]")
                    ).length || 0;

                const extraLeaves = Math.max(0, totalLeavesTaken - allowedLeaves);

                let totalWorkingDays = 0;
                let totalAbsent = 0;
                let day = startOfMonth.clone();

                while (day.isSameOrBefore(endOfMonth)) {
                    const isWeekend = day.day() === 0 || day.day() === 6;
                    const isHoliday = holidays.some((h) => moment(h.date).isSame(day, "day"));

                    if (!isWeekend && !isHoliday) {
                        totalWorkingDays++;
                        const attendance = attendanceRecords.find((a) =>
                            moment(a.date).isSame(day, "day")
                        );
                        if (!attendance || attendance.status !== "Present") totalAbsent++;
                    }

                    day.add(1, "day");
                }

                //  Salary Calculation
                const perDaySalary = totalWorkingDays > 0 ? baseSalary / totalWorkingDays : 0;
                const totalDeductionDays = totalAbsent + extraLeaves;
                const deductedAmount = totalDeductionDays * perDaySalary;
                const finalSalary = Math.max(0, Math.round(baseSalary - deductedAmount));

                
                return {
                    ...reqItem.toObject(),
                    salaryData: {
                        finalSalary,
                        totalAbsent,
                        totalLeavesTaken,
                        extraLeaves,
                        totalWorkingDays,
                        deductedAmount: Math.round(deductedAmount),
                    },
                };
            })
        );

        // console.log("---------------request______________", requestsWithSalary)
        
        res.json({ success: true, request: requestsWithSalary });

    } catch (err) {
        console.error(" Error in getRequestStatus:", err.message);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

// const getRequestStatus = async (req, res) => {
//     try {
//         const userId = req.userId;
//         let requests = [];
//         if (req.isAdmin) {
//             requests = await PayslipRequest.find()
//                 .populate("userId")
//                 .sort({ createdAt: -1 });
//         } else {
//             requests = await PayslipRequest.find({ userId })
//                 .populate("userId")
//                 .sort({ createdAt: -1 });
//         }
//         res.json({ success: true, requests });
//     } catch (err) {
//         console.error("Error in getting request status:", err.message);
//         res.status(500).json({ success: false, message: "Internal server error" });
//     }
// };

const downloadPayslip = async (req, res) => {
    const { userId, month } = req.params;
    const request = await PayslipRequest.findOne({ userId, month });

    if (!request || request.status !== "approved" || !request.pdfPath) {
        return res.status(403).json({ message: "Not authorized or PDF not found" });
    }

    res.download(request.pdfPath);
};

const adminAction = async (req, res) => {
    try {
        const { requestId, status } = req.body;

        if (!req.isAdmin) {
            return res.status(401).json({ success: false, message: "Forbidden" });
        }

        const request = await PayslipRequest.findById(requestId).populate('userId');
        if (!request) return res.status(404).json({ message: "Request not found" });

        if (status === "approved") {
            const pdfPath = await generatePayslipPDF(request);
            request.pdfPath = pdfPath;
        }

        request.status = status;
        await request.save();

        await sendNotification({
            recipientIds: [request.userId],
            type: `payslip_request_${status}`,
            title: `Payslip Request ${status}`,
            message: `Your request for a payslip has been ${status}.`,
            io: req.app.get('io')
        });

        res.json({ success: true, message: `Payslip ${status}`, request: request });
    } catch (err) {
        console.error("Error in fetching admin requests:", err.message);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};



async function generatePayslipPDF(request) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument();
        const bufferStream = new streamBuffers.WritableStreamBuffer();

        const [yearStr, monthStr] = request.month.split("-");
        const year = parseInt(yearStr);
        const month = parseInt(monthStr);

        const nextMonthDate = new Date(year, month, 7);
        const paymentDateStr = nextMonthDate.toLocaleDateString("en-GB");

        doc.pipe(bufferStream);

        doc.fontSize(20).text("Payslip", { align: "center" });
        doc.moveDown();
        doc.fontSize(14).text(`Name: ${request.userId?.firstName} ${request.userId?.lastName}`);
        doc.text(`Email: ${request.userId?.email}`);
        doc.text(`Month: ${request.month}`);
        doc.text(`Amount: Rs. ${request.userId?.salary}`);
        doc.text(`Payment Date: ${paymentDateStr}`);
        doc.text(`Generated on: ${new Date().toLocaleDateString("en-GB")}`);
        doc.end();

        bufferStream.on("finish", async () => {
            const pdfBuffer = bufferStream.getContents();

            try {
                const uploadResult = await cloudinary.uploader.upload_stream(
                    {
                        resource_type: "raw",
                        folder: "payslips",
                        public_id: `${request.userId._id}-${request.month}`
                    },
                    (error, result) => {
                        if (error) return reject(error);
                        resolve(result.secure_url);
                    }
                );
                const readable = new require('stream').Readable();
                readable._read = () => { };
                readable.push(pdfBuffer);
                readable.push(null);
                readable.pipe(uploadResult);
            } catch (err) {
                reject(err);
            }
        });

        bufferStream.on("error", reject);
    });
}


module.exports = {
    requestPayslip,
    getRequestStatus,
    adminAction,
    downloadPayslip
}