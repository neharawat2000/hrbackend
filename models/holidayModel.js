const mongoose = require("mongoose");

const HolidaySchema = new mongoose.Schema({
  name: { type: String, required: true },
  date: { type: Date, required: true },
  description: { type: String },
  type: {
    type: String,
  },
  repeat: {
    type: Boolean
  }
});

const Holiday = mongoose.model("Holiday", HolidaySchema);
module.exports = Holiday;
