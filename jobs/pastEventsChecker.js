const cron = require("node-cron");
const Holidays = require("../models/holidayModel");
const moment = require("moment-timezone");

const deletePastEvents = async () => {
    try {
        const nowIST = moment.tz("Asia/Kolkata");
        const nowUTC = nowIST.toDate();

        const result = await Holidays.deleteMany({
            repeat: false,
            date: { $lt: nowUTC },
        });

        console.log(
            `[${nowIST.format()}] Deleted ${result.deletedCount} non-repeating past holidays`
        );
    } catch (error) {
        console.error("Error during past holiday cleanup:", error.message);
    }
};

const pastEventsCheck = async () => {
    cron.schedule("55 23 * * *", async () => {
        console.log("Running daily past events cleanup...");
        await deletePastEvents();
    }, {
        timezone: "Asia/Kolkata"
    });
};

module.exports = pastEventsCheck;
