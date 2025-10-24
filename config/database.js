const mongoose = require("mongoose");
require("dotenv").config();

exports.connectDb = () => {
    mongoose.connect(process.env.MONGODB_URL_PRODUCTION)
    // mongoose.connect(process.env.MONGODB_URL_DEVELOPMENT)
        .then(() => {
            console.log(
              "MongoDB Connected Successfully",
            //   process.env.MONGODB_URL_DEVELOPMENT
            );
        })
        .catch((error) => {
            console.log("Error in connecting to mongodb: ", error);
        });
}
