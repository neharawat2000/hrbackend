const mongoose =  require("mongoose");

const teamsSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    teamLead: {
      type: mongoose.Schema.Types.ObjectId, 
      ref: "User"
    },
    status: {
      type: String,
      default: 'active'
    },
    employees: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "User"
    }]
  },
  {
    timestamps: true,
  }
);

const Teams = mongoose.model("Team", teamsSchema);

module.exports = Teams;
