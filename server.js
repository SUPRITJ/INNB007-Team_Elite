const express = require('express');
const multer = require('multer');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const cors = require('cors');
const mysql = require('mysql');
const mysql2 = require('mysql2/promise');

const app = express();
const PORT = process.env.PORT || 3000;

// ==========================================
// DATABASE CONNECTION 
// ==========================================
const con = mysql.createConnection({
    host: "localhost",
    user: "root",       
    password: "root",  
    database: "shadow_guard",
    supportBigNumbers: true,
    bigNumberStrings: true,
    multipleStatements: true
});

con.connect(function(err) {
   
    // console.log("✅ Connected to MySQL Database");
});

// ==========================================
// DATABASE INITIALIZATION 
// ==========================================
async function initializeDatabase() {
    try {
        const host = process.env.DB_HOST || 'localhost';
        const port = process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306;
        const rootUser = process.env.DB_ROOT_USER || 'root';
        const rootPass = process.env.DB_ROOT_PASS || '';
        const dbName = process.env.DB_NAME || 'shadow_guard';
        const appUser = process.env.DB_USER || 'shadowguard_user';
        const appPass = process.env.DB_PASS || 'ShadowPass123!';

        console.log('Connecting to MySQL as root user...');
        const rootConn = await mysql2.createConnection({ host, port, user: rootUser, password: rootPass });

        console.log(`Creating database '${dbName}' if not exists...`);
        await rootConn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);

        console.log(`Creating application user '${appUser}' (if not exists) and granting privileges...`);
        await rootConn.query(`CREATE USER IF NOT EXISTS '${appUser}'@'localhost' IDENTIFIED BY ?;`, [appPass]);
        await rootConn.query(`GRANT ALL PRIVILEGES ON \`${dbName}\`.* TO '${appUser}'@'localhost';`);
        await rootConn.query('FLUSH PRIVILEGES;');
        await rootConn.end();

        console.log('Connecting with application user to create tables...');
        const appConn = await mysql2.createConnection({ host, port, user: appUser, password: appPass, database: dbName });

        // Create a `user` table matching the backend schema used by the Express app.
        const createUsers = `
            CREATE TABLE IF NOT EXISTS \`user\` (
                id INT AUTO_INCREMENT PRIMARY KEY,
                username VARCHAR(150) NOT NULL,
                email VARCHAR(255) NOT NULL UNIQUE,
                password VARCHAR(255) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
        `;

        await appConn.query(createUsers);
        await appConn.end();

        console.log('Database initialization complete.');
        console.log(`DB: ${dbName}`);
        console.log(`App user: ${appUser} (password from DB_PASS env or default)`);
        return true;
    } catch (err) {
        console.error('Database initialization error:', err.message);
        return false;
    }
}

// Initialize database on startup (optional - can be called manually via endpoint)
// await initializeDatabase();

// Ensure uploads directory exists
const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({ dest: uploadDir });

// ==========================================
// MIDDLEWARE SETUP
// ==========================================
app.use(cors());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// Serve static frontend files from the public folder
app.use(express.static(path.join(__dirname, 'public')));

// ==========================================
// 1. DYNAMIC REGISTRATION (Sign Up)
// ==========================================
app.post('/RegistrationValidation', (req, res) => {
    // req.body contains whatever the user typed in the HTML form
    const username = req.body.username; 
    const email = req.body.email;
    const psw = req.body.psw;
    const cpass = req.body.cpass;

    console.log("Attempting to register:", email);

    // 1. Check if inputs are empty
    if (!username || !email || !psw || !cpass) {
        return res.status(400).send('All fields are required');
    }

    // 2. Check if passwords match
    if (psw !== cpass) {
        return res.status(400).send('Passwords do not match');
    }

    // 3. Hash the password (security)
    bcrypt.hash(psw, 10, (err, hash) => {
        if (err) {
            console.error(err);
            return res.status(500).send('Server error during hashing');
        }

        // 4. INSERT dynamic values into Database
        // The '?' are placeholders that get replaced by [username, email, hash]
        const sql = 'INSERT INTO user (username, email, password) VALUES (?, ?, ?)';
        
        con.query(sql, [username, email, hash], (err, result) => {
            if (err) {
                if (err.code === 'ER_DUP_ENTRY') {
                    return res.status(409).send('Email already registered');
                }
                console.error(err);
                return res.status(500).send('Database error');
            }

            console.log('✅ New User Registered:', username);
            res.status(200).send('Signup successful');
        });
    });
});

// ==========================================
// 2. DYNAMIC LOGIN
// ==========================================
app.post('/LoginValidation', (req, res) => {
    // Get dynamic input from user
    const email = req.body.email;
    const password = req.body.password;

    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password required' });
    }

    const sql = 'SELECT * FROM user WHERE email = ?';
    con.query(sql, [email], (err, result) => {
        if (err) return res.status(500).json({ error: 'Database error' });

        if (result.length === 0) {
            return res.status(401).json({ error: 'User not found' });
        }

        // Compare typed password with stored hash
        const storedHash = result[0].password;
        bcrypt.compare(password, storedHash, (err, isMatch) => {
            if (isMatch) {
                console.log('✅ User Logged In:', email);
                // Return user info
                return res.status(200).json({ 
                    message: 'Login successful',
                    user: {
                        id: result[0].id,
                        username: result[0].username,
                        email: result[0].email
                    }
                });
            } else {
                return res.status(401).json({ error: 'Incorrect password' });
            }
        });
    });
});

// ==========================================
// 3. GET LIST OF USERS (for autocomplete)
// ==========================================
app.get('/users', (req, res) => {
    con.query('SELECT email, username AS name FROM user', (err, results) => {
        if (err) return res.status(500).json([]);
        res.json(results);
    });
});

// ==========================================
// 4. CHECK USER BY EMAIL (from check_user.js)
// ==========================================
app.get('/check-user/:email', (req, res) => {
    const email = req.params.email;
    
    if (!email) {
        return res.status(400).json({ error: 'Email parameter required' });
    }

    con.query('SELECT id, username, email, created_at FROM user WHERE email = ?', [email], (err, rows) => {
        if (err) {
            console.error('Query error:', err);
            return res.status(500).json({ error: 'Database query error' });
        }
        
        if (!rows || rows.length === 0) {
            return res.status(404).json({ message: 'No user found for ' + email });
        }
        
        console.log('User found for', email);
        res.json(rows);
    });
});

// ==========================================
// 5. DATABASE INITIALIZATION ENDPOINT (from db_init.js)
// ==========================================
app.post('/init-database', async (req, res) => {
    const result = await initializeDatabase();
    
    if (result) {
        res.status(200).json({ message: 'Database initialized successfully' });
    } else {
        res.status(500).json({ error: 'Database initialization failed' });
    }
});

// ==========================================
// 6. FILE SCANNING API (Original)
// ==========================================
// API Endpoint to scan files
app.post('/scan-file', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  // Call the Python Engine (detect_steg.py for steganography detection)
  const detectStegPath = path.join(__dirname, 'detect_steg.py');
  const pythonProcess = spawn('python', [detectStegPath, req.file.path]);

  let resultData = '';
  let errorData = '';
  
  pythonProcess.stdout.on('data', (data) => {
    resultData += data.toString();
  });
  
  pythonProcess.stderr.on('data', (data) => {
    errorData += data.toString();
    console.error('Python stderr:', data.toString());
  });

  pythonProcess.on('close', (code) => {
    console.log(`Python engine exited with code ${code}`);
    
    if (code !== 0) {
      console.error('Python script error:', errorData);
      return res.status(500).json({
        error: 'Analysis failed',
        details: errorData
      });
    }
    
    res.json({
      filename: req.file.originalname,
      analysis: resultData.trim()
    });
  });
});

// Fallback to index.html for SPA-like behavior
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`ShadowGuard Server running on http://localhost:${PORT}`);
});
