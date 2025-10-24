const Teams = require("../models/teamModel.js");
const User = require("../models/userModel.js");
const Holidays = require("../models/holidayModel.js");
const Attendance = require("../models/attendanceModel.js");
const mongoose = require("mongoose");
const sgMail = require('@sendgrid/mail');
sgMail.setApiKey(process.env.SENDGRID_API_KEY);

// Create a new team
const createTeam = async (req, res) => {
    try {
        const { name, teamLead, employees } = req.body;

        if (!req.isAdmin && !req.isHR) {
            return res.status(401).json({ message: "Forbidden" });
        }

        if (!name) {
            return res.status(400).json({ success: false, message: "Team name is required." });
        }

        if (employees?.length > 0 && teamLead && !employees.includes(teamLead)) {
            return res.status(400).json({ success: false, message: "Team lead must be in employees." });
        }

        const teamAlreadyExist = await Teams.findOne({ name });
        if (teamAlreadyExist) {
            return res.status(400).json({ success: false, message: "Team already exists." });
        }

        const users = await User.find({ _id: { $in: employees } });
        if (users.length !== employees.length) {
            return res.status(400).json({
                success: false,
                message: "Some employees do not exist. Please verify all employee IDs.",
            });
        }

        let teamLeadUser = null;
        // Ensure team lead exists
        if (teamLead) {
            teamLeadUser = await User.findById(teamLead);
            if (!teamLeadUser) {
                return res.status(400).json({ success: false, message: "Team lead does not exist." });
            }
        }

        // Check if any employee is already in a team
        if (employees?.length > 0) {
            const conflictUsers = await User.find({
                _id: { $in: employees },
                team: { $ne: null },
            });


            if (conflictUsers.length > 0) {
                const names = conflictUsers.map(u => `${u.firstName} ${u.lastName}`).join(", ");
                return res.status(400).json({
                    success: false,
                    message: `The following employees are already in other teams: ${names}. Remove them before assigning.`
                });
            }
        }

        const newTeam = new Teams({ name, teamLead, employees });
        await newTeam.save();

        // Update users' team reference
        await User.updateMany(
            { _id: { $in: employees } },
            { $set: { team: newTeam._id } }
        );

        if (teamLeadUser) {

            teamLeadUser.role = "lead";
            await teamLeadUser.save();

            await sgMail.send({
                to: teamLeadUser.email,
                from: {
                    email: process.env.SENDGRID_FROM_EMAIL, // Must be verified in SendGrid
                    name: "Fusiontecz Team",
                },
                subject: "You have been appointed as a Team Lead",
                html: `
                <p>Dear ${teamLeadUser.firstName},</p>
        
                <p>We are pleased to inform you that you have been appointed as the <strong>Team Lead</strong> of the newly created team: <strong>${name}</strong>.</p>
                
                <p>As a team lead, you will now have access to additional features and responsibilities on the employee portal to help you manage your team effectively.</p>
                
                <p><strong>Next Steps:</strong></p>
                <ul>
                <li>Log in to the employee portal to view your updated dashboard.</li>
                <li>Lead and manage your assigned team efficiently.</li>
                </ul>
                
                <p>If you have any questions or need assistance, please feel free to reach out to the HR or IT support team.</p>
                
                <p>Congratulations on your new role!</p>
                
                <p>Best regards,</p>
                <p><strong>Fusiontecz HR Team</strong></p>
                `
            });

            console.log("Mail Sent")

        }
        return res.status(201).json({ success: true, team: newTeam });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get all teams and get teams of an employee
const getAllTeams = async (req, res) => {
    try {
        if (!req.userId && !req.isAdmin && !req.isHR) {
            return res.status(401).json({ message: "You are not authorized" });
        }

        let teams = [];

        const now = new Date();
        const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const today = new Date();
        today.setDate(today.getDate() - 1); // up to yesterday

        const holidays = await Holidays.find({
            date: { $gte: firstOfMonth, $lte: today },
        });

        const totalHolidays = holidays.length;
        let totalWeekends = 0;

        for (let d = new Date(firstOfMonth); d <= today; d.setDate(d.getDate() + 1)) {
            const day = d.getDay();
            if (day === 0 || day === 6) totalWeekends++;
        }

        const totalWorkingDays = Math.ceil((today - firstOfMonth) / (1000 * 60 * 60 * 24)) - (totalWeekends + totalHolidays);

        const getAttendanceScore = async (employeeId) => {
            const [attendanceSummary] = await Attendance.aggregate([
                {
                    $match: {
                        employeeId: new mongoose.Types.ObjectId(employeeId),
                        date: { $gte: firstOfMonth, $lte: today },
                    },
                },
                {
                    $group: {
                        _id: null,
                        totalPresent: { $sum: { $cond: [{ $eq: ["$status", "Present"] }, 1, 0] } },
                    },
                },
            ]);

            const totalPresent = attendanceSummary?.totalPresent || 0;
            const attendanceScore = totalWorkingDays > 0
                ? ((totalPresent / totalWorkingDays) * 100).toFixed(2)
                : "0.00";

            return `${attendanceScore}%`;
        };

        if (req.isAdmin || req.isHR) {
            teams = await Teams.find()
                .populate("teamLead", "leavesInfo firstName lastName email designation profilePicture designationLevel")
                .populate("employees", "leavesInfo firstName lastName email designation profilePicture designationLevel");
        } else {
            const rawTeams = await Teams.find({ employees: req.userId })
                .populate("teamLead", "leavesInfo firstName lastName email designation profilePicture designationLevel")
                .populate("employees", "leavesInfo firstName lastName email designation profilePicture designationLevel");

            // Enrich with attendanceScore
            teams = await Promise.all(rawTeams.map(async (team) => {
                const enrichedEmployees = await Promise.all(team.employees.map(async (emp) => {
                    const score = await getAttendanceScore(emp._id);
                    return { ...emp.toObject(), attendanceScore: score };
                }));

                const enrichedLead = team.teamLead
                    ? {
                        ...team.teamLead.toObject(),
                        attendanceScore: await getAttendanceScore(team.teamLead._id)
                    }
                    : null;

                return {
                    ...team.toObject(),
                    employees: enrichedEmployees,
                    teamLead: enrichedLead
                };
            }));
        }

        return res.json({ success: true, teams });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

// Get single team by ID
const getTeamById = async (req, res) => {
    try {
        const team = await Teams.findById(req.params.id)
            .populate("teamLead", "leavesInfo firstName lastName email designation profilePicture designationLevel joiningDate")
            .populate("employees", "leavesInfo firstName lastName email designation profilePicture designationLevel joiningDate");

        if (!team) {
            return res.status(404).json({ success: false, message: "Team not found" });
        }

        const now = new Date();
        const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const today = new Date();
        today.setDate(today.getDate() - 1); // up to yesterday

        const holidays = await Holidays.find({
            date: { $gte: firstOfMonth, $lte: today },
        });
        const totalHolidays = holidays.length;

        let totalWeekends = 0;
        for (let d = new Date(firstOfMonth); d <= today; d.setDate(d.getDate() + 1)) {
            const day = d.getDay();
            if (day === 0 || day === 6) totalWeekends++;
        }

        const totalWorkingDays = Math.ceil((today - firstOfMonth) / (1000 * 60 * 60 * 24)) - (totalWeekends + totalHolidays);

        const enrichEmployeeData = async (employee) => {
            const [attendanceSummary] = await Attendance.aggregate([
                {
                    $match: {
                        employeeId: new mongoose.Types.ObjectId(employee._id),
                        date: { $gte: firstOfMonth, $lte: today },
                    },
                },
                {
                    $group: {
                        _id: null,
                        totalPresent: { $sum: { $cond: [{ $eq: ["$status", "Present"] }, 1, 0] } },
                    },
                },
            ]);

            const totalPresent = attendanceSummary?.totalPresent || 0;
            const attendanceScore = totalWorkingDays > 0
                ? ((totalPresent / totalWorkingDays) * 100).toFixed(2)
                : "0.00";

            const teamCount = await Teams.countDocuments({
                $or: [
                    { teamLead: employee._id },
                    { employees: employee._id },
                ],
            });

            return {
                ...employee.toObject(),
                attendanceScore: `${attendanceScore}%`,
                teamsPartOf: teamCount
            };
        };

        let enrichedEmployees = null;
        let enrichedTeamLead = null;

        if (team.employees.length > 0) {
            enrichedEmployees = await Promise.all(team.employees.map(enrichEmployeeData));
        }
        if (team.teamLead) {
            enrichedTeamLead = await enrichEmployeeData(team.teamLead);
        }

        return res.json({
            success: true,
            team: {
                ...team.toObject(),
                teamLead: enrichedTeamLead,
                employees: enrichedEmployees
            }
        });
    } catch (error) {
        console.error("Error fetching team:", error);
        res.status(500).json({ success: false, message: error.message });
    }
};

const updateTeam = async (req, res) => {
    try {
        const teamId = req.params.id
        const { name, teamLead, employees } = req.body;

        if (!req.isAdmin && !req.isHR) {
            return res.status(401).json({ message: "Forbidden" });
        }

        if (!name || !teamId) {
            return res.status(400).json({ success: false, message: "Team name and ID are required." });
        }

        const existingTeam = await Teams.findById(teamId);
        if (!existingTeam) {
            return res.status(404).json({ success: false, message: "Team not found." });
        }

        if (employees?.length > 0 && teamLead && !employees.includes(teamLead)) {
            return res.status(400).json({ success: false, message: "Team lead must be in employees." });
        }

        const duplicateNameTeam = await Teams.findOne({ name, _id: { $ne: teamId } });
        if (duplicateNameTeam) {
            return res.status(400).json({ success: false, message: "Team name already exists." });
        }

        const users = await User.find({ _id: { $in: employees } });
        if (users.length !== employees.length) {
            return res.status(400).json({
                success: false,
                message: "Some employees do not exist. Please verify all employee IDs.",
            });
        }

        let newTeamLeadUser = null;
        if (teamLead) {
            newTeamLeadUser = await User.findById(teamLead);
            if (!newTeamLeadUser) {
                return res.status(400).json({ success: false, message: "Team lead does not exist." });
            }
        }

        // Check if any new employees are already in other teams
        const conflictUsers = await User.find({
            _id: { $in: employees },
            team: { $nin: [null, teamId] }
        });

        if (conflictUsers.length > 0) {
            const names = conflictUsers.map(u => `${u.firstName} ${u.lastName}`).join(", ");
            return res.status(400).json({
                success: false,
                message: `The following employees are already in other teams: ${names}. Remove them before assigning.`
            });
        }

        // Remove team reference from users who were previously in the team but are now removed
        const removedUsers = existingTeam.employees.filter(id => !employees.includes(id.toString()));
        if (removedUsers.length > 0) {
            await User.updateMany(
                { _id: { $in: removedUsers } },
                { $set: { team: null } }
            );
        }

        // Add team reference to new users
        await User.updateMany(
            { _id: { $in: employees } },
            { $set: { team: teamId } }
        );

        const previousTeamLeadId = existingTeam.teamLead?.toString();

        // Update team fields
        existingTeam.name = name;
        existingTeam.teamLead = teamLead;
        existingTeam.employees = employees;
        await existingTeam.save();

        // If team lead has changed
        if (previousTeamLeadId !== teamLead) {
            // 1. Promote new team lead
            if (newTeamLeadUser) {
                newTeamLeadUser.role = "lead";
                await newTeamLeadUser.save();

                await sgMail.send({
                    to: newTeamLeadUser.email,
                    from: {
                        email: process.env.SENDGRID_FROM_EMAIL,
                        name: "Fusiontecz Team",
                    },
                    subject: "You have been appointed as a Team Lead",
                    html: `
                        <p>Dear ${newTeamLeadUser.firstName},</p>

                        <p>We are pleased to inform you that you have been appointed as the <strong>Team Lead</strong> of the newly created team: <strong>${name}</strong>.</p>
                        
                        <p>As a team lead, you will now have access to additional features and responsibilities on the employee portal to help you manage your team effectively.</p>
                        
                        <p><strong>Next Steps:</strong></p>
                        <ul>
                        <li>Log in to the employee portal to view your updated dashboard.</li>
                        <li>Lead and manage your assigned team efficiently.</li>
                        </ul>
                        
                        <p>If you have any questions or need assistance, please feel free to reach out to the HR or IT support team.</p>
                        
                        <p>Congratulations on your new role!</p>
                        
                        <p>Best regards,</p>
                        <p><strong>Fusiontecz HR Team</strong></p>
                    `,
                });

                console.log("Mail sent to new team lead.");
            }

            // 2. Demote old team lead (if they are not a team lead in any other team)
            if (previousTeamLeadId) {
                const previousLeadUser = await User.findById(previousTeamLeadId);
                previousLeadUser.role = "employee";
                await previousLeadUser.save();
            }
        }

        return res.status(200).json({ success: true, team: existingTeam });

    } catch (error) {
        console.error(error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

// Delete a team
const deleteTeam = async (req, res) => {
    try {
        const deletedTeam = await Teams.findByIdAndDelete(req.params.id);

        if (!req.isAdmin && !req.isHR) {
            return res.status(401).json({ message: "Forbidden" });
        }

        if (!deletedTeam) {
            return res.status(404).json({ success: false, message: "Team not found" });
        }

        res.json({ success: true, message: "Team deleted successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

const addMembersToTeam = async (req, res) => {
    try {
        const { teamId } = req.params;
        const { employeeIds } = req.body;

        if (!req.isAdmin && !req.isHR) {
            return res.status(401).json({ message: "Forbidden" });
        }

        const team = await Teams.findById(teamId);
        if (!team) return res.status(404).json({ success: false, message: "Team not found" });

        const users = await User.find({ _id: { $in: employeeIds } });
        if (users.length !== employeeIds.length) {
            return res.status(400).json({
                success: false,
                message: "Some employees do not exist. Please verify all employee IDs.",
            });
        }

        const conflictUsers = await User.find({
            _id: { $in: employeeIds },
            team: { $ne: null },
        });

        if (conflictUsers.length > 0) {
            const names = conflictUsers.map(u => `${u.firstName} ${u.lastName}`).join(", ");
            return res.status(400).json({
                success: false,
                message: `These employees are already in a team: ${names}`
            });
        }

        // Add members to team
        team.employees.push(...employeeIds);
        await team.save();

        // Update users
        await User.updateMany(
            { _id: { $in: employeeIds } },
            { $set: { team: team._id } }
        );

        res.json({ success: true, message: "Members added", team });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const removeMembersFromTeam = async (req, res) => {
    try {
        const { teamId } = req.params;
        const { employeeIds } = req.body;

        if (!req.isAdmin && !req.isHR) {
            return res.status(401).json({ message: "Forbidden" });
        }

        const team = await Teams.findById(teamId);
        if (!team) return res.status(404).json({ success: false, message: "Team not found" });

        team.employees = team.employees.filter(empId => !employeeIds.includes(empId.toString()));
        await team.save();

        await User.updateMany(
            { _id: { $in: employeeIds } },
            { $unset: { team: "" } }
        );

        res.json({ success: true, message: "Members removed", team });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

const changeTeamLead = async (req, res) => {
    try {
        const { teamId, newTeamLeadId } = req.body;

        if (!req.isAdmin && !req.isHR) {
            return res.status(401).json({ message: "Forbidden" });
        }

        if (!teamId || !newTeamLeadId) {
            return res.status(400).json({ success: false, message: "Team ID and new team lead ID are required." });
        }

        const team = await Teams.findById(teamId);
        if (!team) {
            return res.status(404).json({ success: false, message: "Team not found." });
        }

        const newTeamLeadUser = await User.findById(newTeamLeadId);
        if (!newTeamLeadUser) {
            return res.status(404).json({ success: false, message: "New team lead user not found." });
        }

        // Add to employees if not already present
        if (!team.employees.includes(newTeamLeadId)) {
            team.employees.push(newTeamLeadId);
        }

        const oldTeamLeadId = team.teamLead;
        const oldTeamLeadUser = await User.findById(oldTeamLeadId);

        // Update team's teamLead field
        team.teamLead = newTeamLeadId;
        await team.save();

        // Promote new team lead
        newTeamLeadUser.role = "lead";
        newTeamLeadUser.team = team._id;
        await newTeamLeadUser.save();

        // Downgrade old lead if not leading any other team
        if (oldTeamLeadUser && oldTeamLeadId.toString() !== newTeamLeadId.toString()) {
            const stillLeading = await Teams.findOne({ teamLead: oldTeamLeadId });
            if (!stillLeading) {
                oldTeamLeadUser.role = "employee";
                await oldTeamLeadUser.save();
            }
        }

        res.status(200).json({ success: true, message: "Team lead updated successfully." });
    } catch (error) {
        console.error("Change Team Lead Error:", error);
        res.status(500).json({ success: false, message: "Internal server error." });
    }
};

module.exports = {
    createTeam,
    getAllTeams,
    getTeamById,
    updateTeam,
    deleteTeam,
    addMembersToTeam,
    removeMembersFromTeam,
    changeTeamLead
}