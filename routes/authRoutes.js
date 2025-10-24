const express = require('express');
const router = express.Router();
const upload = require('../helpers/multer.js');
const {addUser, login, forgotPassword, changePassword, resetPassword, getUsers, verifyToken, getUserDetails, updateUser, updateUserByAdmin, deleteUserByAdmin} = require('../controllers/authController');
const authenticateUser = require('../middleware/authMiddleware');

// Auth API routes
router.post("/login", login)
router.post("/verify-token", authenticateUser, verifyToken);
router.post("/forgot-password", forgotPassword)
router.post("/reset-password", resetPassword) 
router.post("/change-password", authenticateUser, changePassword)

// User's API routes
router.get("/all", authenticateUser, getUsers);
router.delete("/:userId", authenticateUser, deleteUserByAdmin);
router.get("/details/:userId", authenticateUser, getUserDetails);
router.put('/:id', authenticateUser, upload.single('profilePicture'),  updateUser)
router.post("/add",  authenticateUser, upload.array("documents"), addUser);
router.post(
  "/update/:userId",
  authenticateUser,
  upload.array("documents"),
  updateUserByAdmin
);

module.exports = router;