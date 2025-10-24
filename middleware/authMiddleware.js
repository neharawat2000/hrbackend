const jwt =  require('jsonwebtoken');
const dotenv =  require('dotenv');

dotenv.config();

const authenticateUser = (req, res, next) => {
    const authHeader = req.header("Authorization");
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ message: "Access Denied! No token provided." });
    }

    let token = authHeader.split(' ')[1];

    if (token.startsWith(`"`)) {
        token = token.replace(/^"|"$/g, '')
    }

    // console.log("token", token)

    if (!token || token === "undefined") {
        return res.status(401).json({
            message: "Access Denied! No token provided."
        })
    }

    try {
        const verified = jwt.verify(token, process.env.JWT_SECRET);
        if (!verified) {
            return res.status(401).json({ message: "Access Denied! Token is invalid." });
        }
        req.userId = verified.id;
        if (verified.role==='admin'){
            req.isAdmin = true;
        }else if(verified.role==='lead'){
            req.isLead = true;
        }else if(verified.team==='Human Resources'){
            req.isHR = true;
        }
        next();
    } catch (error) {
        res.status(400).json({ message: "Invalid Token" });
    }
};

module.exports = authenticateUser;