const mongoose = require("mongoose");

const payslipRequestSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    month: {
        type: String // Format: "YYYY-MM"
    },
    status: {
        type: String,
        enum: ["pending", "approved", "rejected"],
        default: "pending"
    },
    pdfPath: String,
},{

});

const PayslipRequest =  mongoose.model("PayslipRequest", payslipRequestSchema);
module.exports = PayslipRequest;