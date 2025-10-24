const Holidays = require("../models/holidayModel");
const User = require("../models/userModel");

const moment = require('moment-timezone');

const createHoliday = async (req, res) => {
    try {
        const { name, date, time, description, type, repeat } = req.body;

        if (!req.isAdmin && !req.isHR) {
            return res.status(401).json({ message: "Forbidden" });
        }

        if (!name || !date) {
            return res.status(400).json({ success: false, message: "Name and date are required" });
        }

        // Combine date and time in IST
        const combinedDateTimeIST = moment.tz(`${date} ${time}`, 'YYYY-MM-DD HH:mm', 'Asia/Kolkata').toISOString();

        const existingHoliday = await Holidays.findOne({ date: combinedDateTimeIST, name });
        if (existingHoliday) {
            return res.status(400).json({ success: false, message: "Holiday already exists on this date" });
        }

        const newHoliday = await Holidays.create({
            name,
            date: combinedDateTimeIST,
            description,
            type,
            repeat
        });

        return res.status(201).json({ success: true, message: "Holiday added successfully", data: newHoliday });
    } catch (error) {
        console.error("Error creating holiday:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};


const getAllHolidays = async (req, res) => {
    try {
        const holidays = await Holidays.find();

        const employees = await User.find({}, "firstName lastName dob");

        const birthdayEvents = employees
            .filter(emp => emp.dob)
            .map(emp => {
                const dob = new Date(emp.dob);
                const thisYearDob = new Date(new Date().getFullYear(), dob.getMonth(), dob.getDate());

                return {
                    name: `${emp.firstName}'s Birthday`,
                    date: thisYearDob,
                    type: "birthday",
                    description: `Birthday of ${emp.firstName} ${emp.lastName}`
                };
            });

        const combinedEvents = [...holidays, ...birthdayEvents];

        return res.status(200).json({ success: true, data: combinedEvents });
    } catch (error) {
        console.error("Error fetching holidays and birthdays:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};

const getHolidayById = async (req, res) => {
    try {
        const { id } = req.params;
        const holiday = await Holidays.findById(id);

        if (!holiday) {
            return res.status(404).json({ success: false, message: "Holiday not found" });
        }

        return res.status(200).json({ success: true, data: holiday });
    } catch (error) {
        console.error("Error fetching holiday:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};

const updateHoliday = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, date, description } = req.body;

        if (!req.isAdmin && !req.isHR) {
            return res.status(401).json({ message: "Forbidden" });
        }

        const holiday = await Holidays.findByIdAndUpdate(
            id,
            { name, date, description },
            { new: true }
        );

        if (!holiday) {
            return res.status(404).json({ success: false, message: "Holiday not found" });
        }

        return res.status(200).json({ success: true, message: "Holiday updated successfully", data: holiday });
    } catch (error) {
        console.error("Error updating holiday:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};

const deleteHoliday = async (req, res) => {
    try {
        const { id } = req.params;

        if (!req.isAdmin && !req.isHR) {
            return res.status(401).json({ message: "Forbidden" });
        }
        const holiday = await Holidays.findById(id);

        if (!holiday) {
            return res.status(404).json({ success: false, message: "Holiday not found" });
        }

        await holiday.deleteOne();

        return res.status(200).json({ success: true, message: "Holiday deleted successfully" });
    } catch (error) {
        console.error("Error deleting holiday:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};

const getUpcomingEvents = async (req, res) => {
    try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const holidays = await Holidays.find({
            date: { $gte: today }
        });

        const employees = await User.find({}, "firstName lastName dob");

        const birthdayEvents = employees
            .filter(emp => emp.dob)
            .map(emp => {
                const dob = new Date(emp.dob);
                const thisYearDob = new Date(today.getFullYear(), dob.getMonth(), dob.getDate());

                // If birthday already passed this year, move it to next year
                if (thisYearDob < today) {
                    thisYearDob.setFullYear(today.getFullYear() + 1);
                }

                return {
                    name: `${emp.firstName} ${emp.lastName}'s Birthday`,
                    date: thisYearDob,
                    type: "birthday",
                    description: `Birthday of ${emp.firstName} ${emp.lastName}`
                };
            });

        const combinedEvents = [...holidays, ...birthdayEvents];

        const topEvents = combinedEvents
            .filter(event => new Date(event.date) >= today)
            .sort((a, b) => new Date(a.date) - new Date(b.date))
            .slice(0, 3);

        return res.status(200).json({ success: true, data: topEvents });
    } catch (error) {
        console.error("Error fetching upcoming events:", error);
        return res.status(500).json({ success: false, message: "Internal server error", error: error.message });
    }
};


module.exports = {
    createHoliday,
    getAllHolidays,
    getHolidayById,
    updateHoliday,
    deleteHoliday,
    getUpcomingEvents
};
