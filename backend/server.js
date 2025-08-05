const express = require('express');
const cors = require('cors');
const multer = require('multer');
const sql = require('mssql');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config();
const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'uploads/'),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage });

const dbConfig = {
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  server: process.env.DB_SERVER,
  database: process.env.DB_NAME,
  options: { encrypt: false, trustServerCertificate: true }
};

app.post('/api/tasks', async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);
    const { name, description, uploadCount, upload_count } = req.body;
    const uploadVal = uploadCount ?? upload_count ?? 1;

    const result = await pool.request()
      .input('name', sql.NVarChar, name)
      .input('description', sql.NVarChar, description)
      .input('uploadCount', sql.Int, uploadVal)
      .query(`
        INSERT INTO Tasks (name, description, upload_count, status)
        OUTPUT INSERTED.*
        VALUES (@name, @description, @uploadCount, 'pending')
      `);
    res.status(201).send(result.recordset[0]);
  } catch (err) {
    res.status(500).send({ error: err.message });
  }
});

app.get('/api/tasks', async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);
    const result = await pool.request()
      .query("SELECT * FROM Tasks WHERE status = 'pending'");
    res.send(result.recordset);
  } catch (err) {
    res.status(500).send({ error: err.message });
  }
});

app.get('/api/tasks/all', async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);
    const result = await pool.request()
      .query("SELECT * FROM Tasks ORDER BY id DESC");
    res.send(result.recordset);
  } catch (err) {
    res.status(500).send({ error: err.message });
  }
});

app.post('/api/tasks/:id/start', async (req, res) => {
  try {
    const pool = await sql.connect(dbConfig);
    const result = await pool.request()
      .input('id', sql.Int, req.params.id)
      .query(`
        UPDATE Tasks SET status='in_progress' 
        WHERE id=@id AND status='pending';

        SELECT * FROM Tasks WHERE id=@id;
      `);
    const task = result.recordset?.[0];
    if (task) {
      res.send(task);
    } else {
      res.status(409).send({ message: 'Task already claimed' });
    }
  } catch (err) {
    res.status(500).send({ error: err.message });
  }
});

app.post('/api/tasks/:id/upload', upload.array('files'), async (req, res) => {
  try {
    const files = req.files;
    const taskId = req.params.id;
    const pool = await sql.connect(dbConfig);

    for (const file of files) {
      await pool.request()
        .input('taskId', sql.Int, taskId)
        .input('filePath', sql.NVarChar, file.path)
        .query('INSERT INTO Uploads (task_id, file_path) VALUES (@taskId, @filePath)');
    }

    const countResult = await pool.request()
      .input('taskId', sql.Int, taskId)
      .query('SELECT COUNT(*) as uploaded FROM Uploads WHERE task_id=@taskId');
    const uploaded = countResult.recordset[0].uploaded;

    const taskInfo = await pool.request()
      .input('taskId', sql.Int, taskId)
      .query('SELECT upload_count FROM Tasks WHERE id=@taskId');
    if (uploaded >= taskInfo.recordset[0].upload_count) {
      await pool.request()
        .input('taskId', sql.Int, taskId)
        .query("UPDATE Tasks SET status='completed' WHERE id=@taskId");
    }

    res.send({ message: 'Files uploaded successfully' });
  } catch (err) {
    res.status(500).send({ error: err.message });
  }
});

app.listen(port, () => console.log(`Server running on port ${port}`));
