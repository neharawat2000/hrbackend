const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
require('dotenv').config();


const authRoutes = require('./routes/authRoutes')
const leaveRoutes = require('./routes/leaveRoutes')
const attendanceRoutes = require('./routes/attendanceRoutes')
const holidayRoutes = require('./routes/holidayRoutes');
const teamRoutes = require('./routes/teamsRoutes');
const supportRoutes = require('./routes/supportRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const newsRoutes = require('./routes/newsRoutes');
const paySlipRoutes = require('./routes/paySlipRoutes');
const taskRoutes = require('./routes/taskRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

const scheduleAttendanceCheck = require('./jobs/attendanceChecker');
const pastEventsCheck = require('./jobs/pastEventsChecker');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: [
      process.env.CLIENT_URL,
      "http://localhost:3000",
      "http://localhost:3001",
      "http://localhost:3002",
    ],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  },
});

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('register', (userId) => {
    console.log("User is registered", userId);
    socket.join(userId);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

app.set('io', io);

app.use(
  cors({
    origin: [
      process.env.CLIENT_URL,
      "http://localhost:3000",
      "http://localhost:3001",
      "http://localhost:3002",
    ],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  })
);
app.use(express.json());

const PORT = process.env.PORT || 8000

require("./config/database").connectDb();

// cron jobs
scheduleAttendanceCheck();
pastEventsCheck();

app.get("/", (req, res) => {
  res.send("Hello from node");
})

// main apis
app.use("/api/auth", authRoutes);
app.use("/api/leave", leaveRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/holiday", holidayRoutes);
app.use("/api/teams", teamRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/employee", employeeRoutes);
app.use("/api/news", newsRoutes);
app.use("/api/payslip", paySlipRoutes);
app.use("/api/task", taskRoutes);
app.use("/api/notification", notificationRoutes);

app.use('/payslips', express.static(path.join(__dirname, 'payslips')));

server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});