-- Useful queries to look at the records. They only read, nothing is changed.
USE sistec_hostel_db;

-- All students with their room
SELECT s.id, s.name, s.enrollment_no, s.course, s.year, s.semester, r.number AS room
FROM students s
LEFT JOIN room_allocations a ON a.student_id = s.id AND a.active = 1
LEFT JOIN rooms r ON r.id = a.room_id
WHERE s.is_removed = 0
ORDER BY s.id;

-- Rooms with their free beds
SELECT r.number, r.block, r.capacity, COUNT(a.id) AS occupied, r.capacity - COUNT(a.id) AS free_beds
FROM rooms r
LEFT JOIN room_allocations a ON a.room_id = r.id AND a.active = 1
GROUP BY r.id, r.number, r.block, r.capacity
ORDER BY r.number;

-- Login accounts (without the password hash)
SELECT id, name, email, role, is_active, last_login_at FROM users ORDER BY role, id;

-- Registration requests
SELECT id, name, enrollment_no, course, semester, status, reviewed_by, created_at FROM registrations ORDER BY id DESC;

-- Fee bills and payments
SELECT * FROM fees;
SELECT * FROM payments;

-- Attendance, newest day first
SELECT a.date, s.name, a.status FROM attendance a JOIN students s ON s.id = a.student_id ORDER BY a.date DESC, s.name;

-- Gate passes, leave requests and complaints
SELECT * FROM gate_pass;
SELECT * FROM leave_requests;
SELECT * FROM complaints;

-- Who did what, newest first
SELECT * FROM activity_logs ORDER BY id DESC LIMIT 50;
