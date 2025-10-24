const mongoose = require("mongoose");

const supportRequestSchema = new mongoose.Schema({
  emailTo: { type: String, required: true },
  subject: { type: String, required: true },
  description: { type: String, required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

const SupportRequest = mongoose.model("SupportRequest", supportRequestSchema);
module.exports = SupportRequest;