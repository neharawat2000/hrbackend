const mongoose = require("mongoose");

const newsSchema = new mongoose.Schema({
  name: String,
  description: String,
  date: Date,
  image: String,
}, { timestamps: true });

module.exports = mongoose.model("News", newsSchema);
