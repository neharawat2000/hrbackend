const express = require("express");
const router = express.Router();
const authenticateUser = require("../middleware/authMiddleware");
const { createNews, getAllNews, getLatestNews } = require("../controllers/newsController");
const upload = require('../helpers/multer.js');

router.post("/", authenticateUser, upload.single('image'), createNews);
router.get("/", authenticateUser, getAllNews);
router.get("/latest", authenticateUser, getLatestNews);

module.exports = router;
