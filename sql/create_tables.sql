CREATE TABLE Tasks (
  id INT PRIMARY KEY IDENTITY,
  name NVARCHAR(100),
  description NVARCHAR(MAX),
  upload_count INT,
  status NVARCHAR(20) DEFAULT 'pending'
);

CREATE TABLE Uploads (
  id INT PRIMARY KEY IDENTITY,
  task_id INT,
  file_path NVARCHAR(500),
  uploaded_at DATETIME DEFAULT GETDATE()
);
