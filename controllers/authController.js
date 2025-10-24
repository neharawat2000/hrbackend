const User = require('../models/userModel');
const Holidays = require('../models/holidayModel');
const Attendance = require('../models/attendanceModel');
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const cloudinary = require('../helpers/cloudinary');
const mongoose = require('mongoose');
const Teams = require('../models/teamModel');
const moment = require("moment");
const LeaveReq = require("../models/leaveReqModel");

const sgMail = require('@sendgrid/mail');
sgMail.setApiKey(process.env.SENDGRID_API_KEY);

const addUser = async (req, res) => {
  try {
    const { firstName, lastName, email, gender, dob, designation, position, address, phone, joiningDate, team, salary } = req.body;

    if (!req.isAdmin && !req.isHR) {
      return res.status(401).json({ message: "Forbidden" });
    }

    if (!firstName || !lastName || !email) {
      return res.status(400).json({
        success: false,
        message: "Firstname, Lastname and Email fields are required",
      });
    }

    const findUser = await User.findOne({ email: email.trim() });

    if (findUser) {
      return res.status(400).json({
        success: false,
        message: "Email already exists",
      });
    }

    const [lastUser] = await User.aggregate([
      {
        $addFields: {
          empIdNumber: {
            $toInt: { $arrayElemAt: [{ $split: ["$empId", "-"] }, 1] }
          }
        }
      },
      { $sort: { empIdNumber: -1 } },
      { $limit: 1 }
    ]);


    let newUserId = "F-1";
    if (lastUser && lastUser.empId) {
      const lastUserNumber = parseInt(lastUser.empId.split("-")[1], 10);
      newUserId = `F-${lastUserNumber + 1}`;
    }


    const password = firstName.trim() + '@123';
    const hashedPassword = await bcrypt.hash(password, 10);

    const resetTokenNumber = crypto.randomBytes(32).toString("hex");
    // const resetToken = await bcrypt.hash(resetTokenNumber, 10);
    const resetToken = jwt.sign({
      resetToken: resetTokenNumber,
    }, process.env.JWT_SECRET);

    let fileUploads = [];

    const teamExist = await Teams.findById(team);
    if (!teamExist) return res.status(404).json({ success: false, message: "Team not found" });

    if (req.files && Array.isArray(req.files)) {
      fileUploads = await Promise.all(
        req.files.map((file) => {
          return new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
              { resource_type: "auto" },
              (err, result) => {
                if (err) return reject(err);
                resolve({
                  url: result.secure_url,
                  public_id: result.public_id,
                  originalName: file.originalname,
                  format: result.format,
                });
              }
            );
            stream.end(file.buffer);
          });
        })
      );
    }

    const user = await User.create({
      firstName: firstName.trim(),
      lastName,
      email,
      gender,
      dob: dob ? new Date(dob) : new Date(),
      designation,
      address,
      mobile: phone,
      designationLevel: position,
      password: hashedPassword,
      empId: newUserId,
      resetToken: resetTokenNumber,
      team: team,
      joiningDate: joiningDate ? new Date(joiningDate) : new Date(),
      documents: fileUploads,
      role: teamExist.teamLead ? "employee" : "lead",
      salary
    });

    if (!teamExist.teamLead) {
      teamExist.teamLead = user._id;
    }

    teamExist.employees.push(user._id);
    await teamExist.save();

    console.log("User created successfully");

    const resetPasswordLink = `${process.env.CLIENT_URL}/reset-password/${resetToken}`;

    await sgMail.send({
      to: email,
      from: {
        email: process.env.SENDGRID_FROM_EMAIL,
        name: 'Fusiontecz Team'
      },
      subject: "Welcome to Fusiontecz - Your Account Details",
      html: `
        <p>Dear ${firstName},</p>

        <p>Welcome to <strong>Fusiontecz</strong>! We are excited to have you as part of our team.</p>

        <p>Your employee account has been successfully created. Below are your login credentials:</p>

        <table style="border-collapse: collapse; width: 100%; max-width: 500px;">
          <tr>
            <td style="padding: 8px; border: 1px solid #ddd;"><strong>Employee ID:</strong></td>
            <td style="padding: 8px; border: 1px solid #ddd;">${newUserId}</td>
          </tr>
          <tr>
            <td style="padding: 8px; border: 1px solid #ddd;"><strong>Email:</strong></td>
            <td style="padding: 8px; border: 1px solid #ddd;">${email}</td>
          </tr>
          <tr>
            <td style="padding: 8px; border: 1px solid #ddd;"><strong>Temporary Password:</strong></td>
            <td style="padding: 8px; border: 1px solid #ddd;">${password}</td>
          </tr>
        </table>

        <p><strong>Next Steps:</strong></p>
        <ul>
          <li>Log in to the employee portal using the above credentials.</li>
          <li>For security reasons, please <strong>change your password</strong> as soon as possible.</li>
        </ul>

        <p>You can update your password directly using the link below:</p>
        <p><a href="${resetPasswordLink}" style="background-color: #007bff; color: #ffffff; padding: 10px 15px; text-decoration: none; border-radius: 5px;">Change Password</a></p>

        <p>If the button above doesn't work, you can also reset your password by clicking on this link:</p>
        <p><a href="${resetPasswordLink}">${resetPasswordLink}</a></p>

        <p>If you experience any issues, please contact IT support at <a href="mailto:support@fusiontecz.com">support@fusiontecz.com</a>.</p>

        <p>We look forward to working with you!</p>

        <p>Best regards,</p>
        <p><strong>Fusiontecz HR Team</strong></p>
      `,
    });


    console.log("Email sent successfully");

    return res.status(200).json({
      success: true,
      message: "User created successfully",
    });
  } catch (error) {
    console.error("Error in signup:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Token is required",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired link",
      });
    }

    const user = await User.findOne({ resetToken: decoded.resetToken });
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.resetTokenExpiry && Date.now() > user.resetTokenExpiry) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired token. Please try again",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    user.password = hashedPassword;
    user.resetToken = null;
    user.resetTokenExpiry = null;
    user.isPasswordMadeByAdmin = false;

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (error) {
    console.error("Error in changePassword:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

const login = async (req, res) => {
  try {
    const { emailOrUsername, password } = req.body;

    if (!emailOrUsername || !password) {
      return res.status(404).json({
        success: false,
        message: "Email/Username and password are required",
      });
    }

    const user = await User.findOne({
      $or: [
        { email: emailOrUsername.trim() },
        { empId: emailOrUsername.trim() },
      ],
    }).populate("team");

    console.log("user", user);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Invalid credentials",
      });
    }

    bcrypt.hash("Aditi@123", 12).then((hash) => {
      console.log("Correct Hash for it@123:", hash);
    });
    

    // Log the password comparison values
    console.log("Entered password:", password);
    console.log("Hashed password from DB:", user.password);

    const isMatch = await bcrypt.compare(password, user.password);
    console.log("Password Match Result:", isMatch);

    if (isMatch) {
      console.log(user);
      const payload = {
        id: user._id,
        role: user.role,
        team: user.team?.name,
      };

      console.log(payload);

      const token = jwt.sign(payload, process.env.JWT_SECRET, {
        expiresIn: "1d",
      });

      const {
        password,
        isPasswordMadeByAdmin,
        resetToken,
        resetTokenExpiryExpiry,
        ...rest
      } = user?._doc;
      await user.save();

      res.status(200).json({
        success: true,
        token,
        user: rest,
        message: "User logged in Successfully",
      });
    } else {
      return res.status(403).json({
        success: false,
        message: "Invalid credentials",
      });
    }
  }
  catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    })
  }
}

const changePassword = async (req, res) => {
  try {
    const userId = req.userId;
    const { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Old password and new password are required",
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const isMatch = await bcrypt.compare(oldPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Incorrect old password",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    user.isPasswordMadeByAdmin = false;

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    console.error("Error in changePassword:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User with this email does not exist",
      });
    }


    const resetTokenNumber = crypto.randomBytes(32).toString("hex");
    const resetToken = jwt.sign({
      resetToken: resetTokenNumber,
    }, process.env.JWT_SECRET);

    user.resetToken = resetTokenNumber;
    user.resetTokenExpiry = Date.now() + 10 * 60 * 1000;

    await user.save();

    const resetPasswordLink = `${process.env.CLIENT_URL}/reset-password/${resetToken}`;

    await sgMail.send({
      to: email,
      from: {
        email: process.env.SENDGRID_FROM_EMAIL,
        name: 'Fusiontecz Team'
      },
      subject: "Password Reset Request",
      html: `
        <p>Dear ${user.firstName},</p>
        
        <p>We received a request to reset your password. Click the button below to set a new password:</p>
        
        <p>
          <a href="${resetPasswordLink}" 
             style="background-color: #007bff; color: #ffffff; padding: 10px 15px; text-decoration: none; border-radius: 5px;">
            Reset Password
          </a>
        </p>

        <p>If the button above doesn't work, you can also reset your password using this link:</p>
        <p><a href="${resetPasswordLink}">${resetPasswordLink}</a></p>

        <p><strong>Note:</strong> This link is valid for 10 minutes.</p>

        <p>If you did not request this, please ignore this email.</p>

        <p>Best regards,<br/><strong>Fusiontecz Team</strong></p>
      `,
    });


    console.log("Email sent successfully")

    return res.status(200).json({
      success: true,
      message: "Password reset link sent successfully. Check your email for further instructions.",
    });

  } catch (error) {
    console.error("Error in forgotPassword:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

const getUsers = async (req, res) => {
  try {
    const users = await User.find({ role: { $ne: "admin" } }).populate("team");
    res.status(200).json({
      success: true,
      message: "Users fetched successfully",
      data: users
    });
  } catch (error) {
    console.error("Error in fetching users:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

const getUserDetails = async (req, res) => {
  try {
    const userId = req.params.userId;

    // console.log(userId)

    if (!req.isAdmin && req.userId !== userId) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to access this user's details",
      });
    }

    const user = await User.findById(userId).populate("team");

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const now = new Date();
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const today = new Date();
    // today.setDate(today.getDate() - 1);

    const holidays = await Holidays.find({
      date: { $gte: firstOfMonth, $lte: today },
    });

    let totalWeekends = 0;
    for (let d = new Date(firstOfMonth); d <= today; d.setDate(d.getDate() + 1)) {
      const day = d.getDay();
      if (day === 0 || day === 6) totalWeekends++;
    }

    const totalDays = Math.ceil((today - firstOfMonth) / (1000 * 60 * 60 * 24));
    const totalHolidays = holidays.length;
    const totalWorkingDays = totalDays - (totalHolidays + totalWeekends);

    const attendanceSummary = await Attendance.aggregate([
      {
        $match: {
          employeeId: new mongoose.Types.ObjectId(userId),
          date: { $gte: firstOfMonth, $lte: today },
        },
      },
      {
        $group: {
          _id: null,
          totalPresent: {
            $sum: {
              $cond: [{ $eq: ["$status", "Present"] }, 1, 0],
            },
          },
        },
      },
    ]);

    const totalPresent = attendanceSummary[0]?.totalPresent || 0;

    const attendanceScore = totalWorkingDays > 0
      ? ((totalPresent / totalWorkingDays) * 100).toFixed(2)
      : "0.00";

    // Return with attendanceScore
    res.status(200).json({
      success: true,
      message: "User fetched successfully",
      data: {
        ...user.toObject(),
        attendanceScore: `${attendanceScore}`,
      },
    });
  } catch (error) {
    console.error("Error in fetching user:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


// const getUserDetails = async (req, res) => {
//   try {
//     const userId = req.params.userId;

//     if (!req.isAdmin && req.userId !== userId) {
//       return res.status(403).json({
//         success: false,
//         message: "You are not authorized to access this user's details",
//       });
//     }

//     const user = await User.findById(userId).populate("team");
//     if (!user) {
//       return res.status(404).json({ success: false, message: "User not found" });
//     }

//     const now = moment.tz("Asia/Kolkata");
//     const requestYear = now.year();
//     const requestMonth = now.month() + 1;
//     const fyStartYear = requestMonth >= 4 ? requestYear : requestYear - 1;

//     const fyStart = moment.tz([fyStartYear, 3, 21], "Asia/Kolkata");
//     const fyEnd = moment(fyStart).add(1, "year").subtract(1, "day");

//     const joinDate = moment(user.joiningDate);
//     const fyActualStart = moment.max(fyStart, joinDate);

//     const holidays = await Holidays.find({
//       date: { $gte: fyActualStart.toDate(), $lte: fyEnd.toDate() },
//     });

//     let totalWorkingDays = 0;
//     let d = fyActualStart.clone();
//     while (d.isSameOrBefore(fyEnd)) {
//       const day = d.day();
//       const isWeekend = day === 0 || day === 6;
//       const isHoliday = holidays.some(h => moment(h.date).isSame(d, "day"));
//       if (!isWeekend && !isHoliday) totalWorkingDays++;
//       d.add(1, "day");
//     }

//     // Attendance Records
//     const attendanceRecords = await Attendance.find({
//       employeeId: userId,
//       date: { $gte: fyActualStart.toDate(), $lte: fyEnd.toDate() },
//     });

//     let totalPresent = 0;
//     let totalAbsent = 0;

//     let loopDate = fyActualStart.clone();
//     while (loopDate.isSameOrBefore(fyEnd)) {
//       const day = loopDate.day();
//       const isWeekend = day === 0 || day === 6;
//       const isHoliday = holidays.some(h => moment(h.date).isSame(loopDate, "day"));

//       if (!isWeekend && !isHoliday) {
//         const attendance = attendanceRecords.find(a => moment(a.date).isSame(loopDate, "day"));
//         if (attendance && attendance.status === "Present") {
//           totalPresent++;
//         } else {
//           totalAbsent++; 
//         }
//       }
//       loopDate.add(1, "day");
//     }

    
//     const approvedLeaves = await LeaveReq.find({
//       userId,
//       status: "approved",
//       fromDate: { $lte: fyEnd.toDate() },
//       toDate: { $gte: fyActualStart.toDate() },
//     });

//     let totalLeavesTaken = 0;
//     approvedLeaves.forEach(leave => {
//       let current = moment.max(moment(leave.fromDate), fyActualStart);
//       const end = moment.min(moment(leave.toDate), fyEnd);
//       while (current.isSameOrBefore(end)) {
//         const isWeekend = current.day() === 0 || current.day() === 6;
//         const isHoliday = holidays.some(h => moment(h.date).isSame(current, "day"));
//         if (!isWeekend && !isHoliday) totalLeavesTaken++;
//         current.add(1, "day");
//       }
//     });

//     //  Leave Policy (10 annual leaves)
//     const allowedLeaves = 10;
//     const extraLeaves = Math.max(0, totalLeavesTaken - allowedLeaves);

//     // Salary Calculation
//     const baseSalary = user.salary ; 
//     const perDaySalary = totalWorkingDays > 0 ? baseSalary / totalWorkingDays : 0;

//     // total deduction = absents + extra leaves
//     const totalDeductionDays = totalAbsent + extraLeaves;
//     const deductedAmount = totalDeductionDays * perDaySalary;
//     const finalSalary = Math.max(0, Math.round(baseSalary - deductedAmount));

//     // Attendance %
//     const attendanceScore =
//       totalWorkingDays > 0
//         ? ((totalPresent / totalWorkingDays) * 100).toFixed(2)
//         : "0.00";

//     // 🧾 Merge user + calculated data
//     const userDetails = {
//       ...user.toObject(), 
//       financialYear: `${fyStart.format("YYYY-MM-DD")} to ${fyEnd.format("YYYY-MM-DD")}`,
//       totalWorkingDays,
//       totalPresent,
//       totalAbsent,
//       totalLeavesTaken,
//       allowedLeaves,
//       extraLeaves,
//       perDaySalary: perDaySalary.toFixed(2),
//       baseSalary,
//       deductedAmount: deductedAmount.toFixed(2),
//       finalSalary,
//       attendanceScore,
//     };

//     console.log("--------data--------", userDetails);

//     res.status(200).json({
//       success: true,
//       message: "User details fetched successfully",
//       data: userDetails,
//     });

//   } catch (error) {
//     console.error(" Error in getUserDetails:", error);
//     res.status(500).json({
//       success: false,
//       message: error.message,
//     });
//   }
// };

const updateUser = async (req, res) => {
  try {
    const id = req.params.id;
    const { location, dob, gender, mobile, designation } = req.body;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (location) user.location = location;
    if (dob) user.dob = dob;
    if (gender) user.gender = gender;
    if (mobile) user.mobile = mobile;
    if (designation) user.designation = designation;

    if (req.file) {
      // Upload image to Cloudinary
      const cloudinaryUpload = () => {
        return new Promise((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            { folder: "profile_pictures" },
            (error, result) => {
              if (error) {
                reject(error);
              } else {
                resolve(result.secure_url);
              }
            }
          );
          stream.end(req.file.buffer);
        });
      };

      try {
        const imageUrl = await cloudinaryUpload();
        // console.log(imageUrl)
        user.profilePicture = imageUrl;
      } catch (error) {
        console.error("Cloudinary upload error:", error);
        return res.status(500).json({ success: false, message: "Cloudinary upload failed" });
      }
    }

    // Save updated user data
    const updatedUser = await user.save();

    res.status(200).json({ success: true, message: "Leave applied successfully", user: updatedUser });
  } catch (error) {
    console.error("Error updating user:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

const updateUserByAdmin = async (req, res) => {
  try {
    const userId = req.params.userId;
    const {
      firstName,
      lastName,
      email,
      gender,
      dob,
      designation,
      position,
      address,
      phone,
      joiningDate,
      team,
      salary,
    } = req.body;

    if (!req.isAdmin && !req.isHR) {
      return res.status(401).json({ message: "Forbidden" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User does not exist" });
    }

    const teamExist = await Teams.findById(team);
    if (!teamExist) {
      return res.status(404).json({ success: false, message: "Team not found" });
    }

    let fileUploads = [];

    if (req.files && Array.isArray(req.files)) {
      fileUploads = await Promise.all(
        req.files.map((file) => {
          return new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
              { resource_type: "auto" },
              (err, result) => {
                if (err) return reject(err);
                resolve({
                  url: result.secure_url,
                  public_id: result.public_id,
                  originalName: file.originalname,
                  format: result.format,
                });
              }
            );
            stream.end(file.buffer);
          });
        })
      );
    }

    const previousEmail = user.email;
    const isEmailUpdated = previousEmail !== email;

    user.firstName = firstName;
    user.lastName = lastName;
    user.email = email;
    user.gender = gender;
    user.dob = dob ? new Date(dob) : user.dob;
    user.designation = designation;
    user.designationLevel = position;
    user.address = address;
    user.mobile = phone;
    user.joiningDate = joiningDate ? new Date(joiningDate) : user.joiningDate;
    user.team = team;
    user.salary = salary;

    if (fileUploads.length > 0) {
      user.documents.push(...fileUploads);
    }

    if (!teamExist.teamLead) {
      user.role = "lead";
      teamExist.teamLead = user._id;
    }

    if (!teamExist.employees.includes(user._id)) {
      teamExist.employees.push(user._id);
    }

    await user.save();
    await teamExist.save();

    if (isEmailUpdated) {
      const msg = {
        to: email,
        from: process.env.SENDGRID_FROM_EMAIL,
        subject: 'Your Email Address Has Been Updated',
        text: `Hi ${firstName}, your email address was updated from ${previousEmail} to ${email}.`,
        html: `<p>Hi ${firstName},</p><p>Your email address has been updated from <strong>${previousEmail}</strong> to <strong>${email}</strong>.</p>`,
      };

      await sgMail.send(msg);
      console.log("Email is sent")
    }

    return res.status(200).json({
      success: true,
      message: "User updated successfully",
    });
  } catch (error) {
    console.error("Error updating user:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const deleteUserByAdmin = async (req, res) => {
  try {
    const userId = req.params.userId;

    if (!req.isAdmin && !req.isHR) {
      return res.status(401).json({ message: "Forbidden" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const team = await Teams.findById(user.team);
    if (team) {
      // Remove user from team employees
      team.employees = team.employees.filter(empId => empId.toString() !== userId);

      // If the user was the teamLead, reset it
      if (team.teamLead && team.teamLead.toString() === userId) {
        team.teamLead = null;
      }

      await team.save();
    }

    await User.findByIdAndDelete(userId);

    return res.status(200).json({
      success: true,
      message: "User deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting user:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};




const verifyToken = async (req, res) => {
  try {
    const id = req.userId;
    const { role } = req.body;

    if ((role === 'admin' && !req.isAdmin) || (role === "lead" && !req.isLead)) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.role !== role) {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }

    return res.status(200).json({ success: true, message: 'Token verified' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
}

module.exports = {
  addUser,
  login,
  forgotPassword,
  resetPassword,
  getUsers,
  getUserDetails,
  changePassword,
  updateUser,
  verifyToken,
  updateUserByAdmin,
  deleteUserByAdmin
};