const cloudinary = require("../helpers/cloudinary");
const News = require("../models/newsModel");
const moment = require("moment-timezone");

const createNews = async (req, res) => {
    try {
        const { name, description, date, time } = req.body;

        if (!name || !description || !date) {
            return res.status(400).json({ success: false, message: "Missing fields" });
        }

        const combinedDateTimeIST = moment.tz(`${date} ${time}`, 'YYYY-MM-DD HH:mm', 'Asia/Kolkata').toISOString();
       
        if (req.file) {
            // Upload image to Cloudinary
            const cloudinaryUpload = () => {
                return new Promise((resolve, reject) => {
                    const stream = cloudinary.uploader.upload_stream(
                        { folder: "news" },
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
                const news = await News.create({
                    name,
                    description,
                    date: combinedDateTimeIST,
                    image: imageUrl,
                });
        
                res.status(201).json({ success: true, message: "News created", data: news });
            } catch (error) {
                console.error("Cloudinary upload error:", error);
                return res.status(500).json({ success: false, message: "Cloudinary upload failed" });
            }
        } else {
            return res.status(400).json({ success: false, message: "No image uploaded" });
        }
    } catch (err) {
        console.error("Error creating news:", err.message);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

const getAllNews = async (req, res) => {
    try {
        const newsList = await News.find().sort({ date: -1 });
        res.status(200).json({ success: true, data: newsList });
    } catch (err) {
        console.error("Error fetching all news:", err.message);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

const getLatestNews = async (req, res) => {
    try {
        const latestNews = await News.findOne().sort({ date: -1 });
        if (!latestNews) {
            return res.status(404).json({ success: false, message: "No news found" });
        }
        res.status(200).json({ success: true, data: latestNews });
    } catch (err) {
        console.error("Error fetching latest news:", err.message);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
};

module.exports = {
    createNews,
    getAllNews,
    getLatestNews,
};