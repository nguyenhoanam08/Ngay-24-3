const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const userModel = require('./schemas/users');
const roleModel = require('./schemas/roles');
const mailHandler = require('./utils/mailHandler');
const { log } = require('console');

// Connect to MongoDB
mongoose.connect('mongodb://127.0.0.1:27017/nnptud_s3') // Assuming default local db name or change this accordingly. Let's check environment later or just use local
    .then(() => console.log('Connected to MongoDB.'))
    .catch((err) => console.log('Error connecting to MongoDB:', err));

const generatePassword = (length = 16) => {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*()_+~`|}{[]:;?><,./-=";
    let password = "";
    for (let i = 0; i < length; i++) {
        password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
};

const importUsers = async () => {
    try {
        let role = await roleModel.findOne({ name: 'USER' });
        if (!role) {
            console.log('Role "USER" not found. Creating it now...');
            role = new roleModel({ name: 'USER', description: 'Standard User' });
            await role.save();
        }

        const filePath = path.join(__dirname, 'users.json');
        if (!fs.existsSync(filePath)) {
            console.error('File users.json not found!');
            process.exit(1);
        }

        const usersData = JSON.parse(fs.readFileSync(filePath, 'utf8'));

        for (const userData of usersData) {
            const { username, email } = userData;
            
            // Check if user already exists
            const existingUser = await userModel.findOne({ $or: [{ username }, { email }] });
            if (existingUser) {
                console.log(`User ${username} or email ${email} already exists. Skipping...`);
                continue;
            }

            const rawPassword = generatePassword(16);

            const newUser = new userModel({
                username: username,
                email: email,
                password: rawPassword,
                role: role._id
            });

            await newUser.save();
            console.log(`User ${username} created successfully.`);

            // Send Email
            try {
                await mailHandler.sendPasswordMail(email, rawPassword);
            } catch (mailErr) {
                console.log(`Failed to send email to ${email}:`, mailErr.message);
            }
            
            // Wait 3.1 seconds between emails to respect Mailtrap's free plan rate limit
            await new Promise(resolve => setTimeout(resolve, 3100));
        }

        console.log('Import completed!');
        process.exit(0);

    } catch (err) {
        console.error('Error importing users:', err);
        process.exit(1);
    }
};

importUsers();
