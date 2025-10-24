const sgMail = require('@sendgrid/mail');
const SupportRequest = require("../models/supportRequestModel");
const User = require("../models/userModel");
sgMail.setApiKey(process.env.SENDGRID_API_KEY);

const handleSupportRequest = async (req, res) => {
    try {
        const userId = req.userId;
        const { emailTo, subject, description } = req.body;

        if (!emailTo || !subject || !description) {
            return res.status(400).json({ success: false, message: "All fields are required" });
        }

        const user = await User.findById(userId).select("firstName lastName email");

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        await SupportRequest.create({
            user: userId,
            emailTo,
            subject,
            description,
        });

        console.log("Support request created")

        const recipients = {
            "tech-lead": "prafull07@fusiontecz.com",
            "hr-head": "hrhead@fusiontecz.com",
            "both": ["prafull07@fusiontecz.com", "hrhead@fusiontecz.com"],
        };

        const toEmails = recipients[emailTo];

        const htmlContent = `
        <div style="font-family: Arial, sans-serif; padding: 20px;">
            <h2 style="color: #333;"> New Support Request Submitted</h2>
            <p><strong>Subject:</strong> ${subject}</p>
            <p><strong>Description:</strong></p>
            <p style="background-color: #f9f9f9; padding: 10px; border-left: 4px solid #007bff;">
            ${description}
            </p>
            <hr style="margin: 20px 0;">
            <h3>User Details</h3>
            <p><strong>Name:</strong> ${user.firstName} ${user.lastName}</p>
            <p><strong>Email:</strong> ${user.email}</p>
            <p><strong>User ID:</strong> ${user._id}</p>
            <br/>
            <p style="font-size: 12px; color: gray;">Fusiontecz Support System</p>
        </div>
        `;

        await sgMail.send({
            to: toEmails,
            cc: "jaz@fusiontecz.com",
            from: {
                email: process.env.SENDGRID_FROM_EMAIL,
                name: "Fusiontecz Team",
            },
            subject: `Support Request: ${subject}`,
            html: htmlContent,
        });

        console.log("Support request mail sent")

        res.status(200).json({ success: true, message: "Request submitted and email sent successfully." });
    } catch (error) {
        console.error("Support Request Error:", error);
        res.status(500).json({ success: false, message: "Something went wrong" });
    }
};

module.exports = { handleSupportRequest };
