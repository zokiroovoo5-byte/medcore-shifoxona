const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const path = require('path');
const db = require('./database');

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = 'medcore_enterprise_his_2026';

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

function authMiddleware(req, res, next) {
    const token = req.cookies.hms_token;
    if (!token) return res.status(401).json({ error: "Tizimga kirish talab etiladi" });
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.status(403).json({ error: "Sessiya tugagan" });
        req.user = user;
        next();
    });
}

// 1. LOGIN & LOGOUT
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    db.get(`SELECT * FROM staff WHERE email = ?`, [email], async (err, user) => {
        if (!user) return res.status(401).json({ error: "Email yoki parol noto'g'ri!" });
        const valid = await bcrypt.compare(password, user.password_hash);
        if (!valid) return res.status(401).json({ error: "Email yoki parol noto'g'ri!" });

        const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET);
        res.cookie('hms_token', token, { httpOnly: true, sameSite: 'lax' });
        res.json({ message: `Xush kelibsiz, ${user.full_name}!` });
    });
});

app.post('/api/logout', (req, res) => {
    res.clearCookie('hms_token');
    res.json({ message: "Chiqildi" });
});

// 2. ASOSIY DASHBOARD MA'LUMOTLARI (Rolga qarab ajratilgan)
app.get('/api/dashboard', authMiddleware, (req, res) => {
    db.get(`SELECT id, full_name, email, role, department, room_number, phone, consultation_fee, share_percent FROM staff WHERE id = ?`, [req.user.id], (err, currentUser) => {
        if (!currentUser) return res.status(404).json({ error: "Foydalanuvchi topilmadi" });

        const isAdmin = currentUser.role === 'Admin';
        const data = { user: currentUser, isAdmin };

        db.all(`SELECT id, full_name, role, department, room_number, phone, email, consultation_fee, share_percent FROM staff`, (err, staff) => {
            data.staff = staff || [];

            db.all(`SELECT * FROM diseases ORDER BY code ASC`, (err, diseases) => {
                data.diseases = diseases || [];

                db.all(`SELECT * FROM pharmacy ORDER BY med_name ASC`, (err, pharmacy) => {
                    data.pharmacy = pharmacy || [];

                    // Palatalar
                    db.all(`SELECT w.*, p.full_name AS patient_name FROM wards w LEFT JOIN patients p ON w.patient_id = p.id`, (err, wards) => {
                        data.wards = wards || [];

                        // Bemorlar: Admin barchasini, Shifokor o'z bemorlarini ko'radi
                        const patQuery = isAdmin
                            ? `SELECT * FROM patients ORDER BY id DESC`
                            : `SELECT DISTINCT p.* FROM patients p LEFT JOIN appointments a ON p.id = a.patient_id WHERE a.doctor_id = ? OR p.id IN (SELECT patient_id FROM medical_records WHERE doctor_id = ?) ORDER BY p.id DESC`;
                        const patParams = isAdmin ? [] : [currentUser.id, currentUser.id];

                        db.all(patQuery, patParams, (err, patients) => {
                            data.patients = patients || [];

                            // Navbatlar va to'lovlar
                            const appQuery = isAdmin
                                ? `SELECT a.*, p.full_name AS patient_name, p.phone AS patient_phone, p.passport_id, s.full_name AS doctor_name, s.department, s.room_number, s.share_percent
                                   FROM appointments a JOIN patients p ON a.patient_id = p.id JOIN staff s ON a.doctor_id = s.id ORDER BY a.id DESC`
                                : `SELECT a.*, p.full_name AS patient_name, p.phone AS patient_phone, p.passport_id, s.full_name AS doctor_name, s.department, s.room_number, s.share_percent
                                   FROM appointments a JOIN patients p ON a.patient_id = p.id JOIN staff s ON a.doctor_id = s.id WHERE a.doctor_id = ? ORDER BY a.id DESC`;
                            const appParams = isAdmin ? [] : [currentUser.id];

                            db.all(appQuery, appParams, (err, appointments) => {
                                data.appointments = appointments || [];

                                // Tashxislar
                                const recQuery = isAdmin
                                    ? `SELECT m.*, p.full_name AS patient_name FROM medical_records m JOIN patients p ON m.patient_id = p.id ORDER BY m.id DESC`
                                    : `SELECT m.*, p.full_name AS patient_name FROM medical_records m JOIN patients p ON m.patient_id = p.id WHERE m.doctor_id = ? ORDER BY m.id DESC`;
                                const recParams = isAdmin ? [] : [currentUser.id];

                                db.all(recQuery, recParams, (err, records) => {
                                    data.records = records || [];

                                    // Laboratoriya tahlillari
                                    const labQuery = isAdmin
                                        ? `SELECT l.*, p.full_name AS patient_name, s.full_name AS doctor_name FROM lab_tests l JOIN patients p ON l.patient_id = p.id JOIN staff s ON l.doctor_id = s.id ORDER BY l.id DESC`
                                        : `SELECT l.*, p.full_name AS patient_name, s.full_name AS doctor_name FROM lab_tests l JOIN patients p ON l.patient_id = p.id JOIN staff s ON l.doctor_id = s.id WHERE l.doctor_id = ? ORDER BY l.id DESC`;
                                    const labParams = isAdmin ? [] : [currentUser.id];

                                    db.all(labQuery, labParams, (err, labs) => {
                                        data.labs = labs || [];
                                        res.json(data);
                                    });
                                });
                            });
                        });
                    });
                });
            });
        });
    });
});

// 3. YANGI SHIFOKOR QO'SHISH (Admin)
app.post('/api/staff', authMiddleware, async (req, res) => {
    if (req.user.role !== 'Admin') return res.status(403).json({ error: "Faqat Admin qo'sha oladi!" });
    const { fullName, email, password, department, roomNumber, phone, fee, sharePercent } = req.body;
    const hash = await bcrypt.hash(password, await bcrypt.genSalt(10));
    db.run(
        `INSERT INTO staff (full_name, email, password_hash, role, department, room_number, phone, consultation_fee, share_percent) VALUES (?, ?, ?, 'Shifokor', ?, ?, ?, ?, ?)`,
        [fullName, email, hash, department, roomNumber, phone, fee || 120000, sharePercent || 50],
        (err) => err ? res.status(400).json({ error: "Email band!" }) : res.json({ message: "Yangi shifokor qo'shildi!" })
    );
});

// 4. BEMOR QO'SHISH VA NAVBATGA YOZISH
app.post('/api/patients', authMiddleware, (req, res) => {
    const { fullName, birthDate, gender, phone, passportId, bloodType, allergies, address } = req.body;
    db.run(
        `INSERT INTO patients (full_name, birth_date, gender, phone, passport_id, blood_type, allergies, address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [fullName, birthDate, gender, phone, passportId, bloodType, allergies || "Yo'q", address],
        (err) => err ? res.status(400).json({ error: "Pasport raqami mavjud!" }) : res.json({ message: "Bemor ro'yxatga olindi!" })
    );
});

app.post('/api/appointments', authMiddleware, (req, res) => {
    const { patientId, doctorId, date, time, complaint, fee } = req.body;
    db.get(`SELECT COUNT(*) AS cnt FROM appointments WHERE appointment_date = ?`, [date], (err, row) => {
        const qNum = (row ? row.cnt : 0) + 1;
        db.run(
            `INSERT INTO appointments (queue_number, patient_id, doctor_id, appointment_date, appointment_time, complaint, fee) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [qNum, patientId, doctorId, date, time, complaint, fee],
            () => res.json({ message: `Bemor #${qNum}-navbatga qo'shildi!` })
        );
    });
});

// 5. TO'LOV VA KASSA CHEKI
app.post('/api/appointments/:id/pay', authMiddleware, (req, res) => {
    const { paymentMethod } = req.body;
    const receiptCode = `CHK-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const paidAt = new Date().toLocaleString('uz-UZ');
    db.run(
        `UPDATE appointments SET payment_status = 'To''langan', payment_method = ?, receipt_code = ?, paid_at = ? WHERE id = ?`,
        [paymentMethod, receiptCode, paidAt, req.params.id],
        () => res.json({ message: "To'lov qabul qilindi va chek chiqarildi!", receiptCode })
    );
});

app.put('/api/appointments/:id/status', authMiddleware, (req, res) => {
    db.run(`UPDATE appointments SET status = ? WHERE id = ?`, [req.body.status, req.params.id], () => res.json({ message: "Holat yangilandi" }));
});

// 6. TASHXIS VA KASALLIKLAR
app.post('/api/records', authMiddleware, (req, res) => {
    const { patientId, diseaseName, prescription, notes } = req.body;
    db.get(`SELECT full_name FROM staff WHERE id = ?`, [req.user.id], (err, doc) => {
        db.run(
            `INSERT INTO medical_records (patient_id, doctor_id, doctor_name, disease_name, prescription, notes) VALUES (?, ?, ?, ?, ?, ?)`,
            [patientId, req.user.id, doc.full_name, diseaseName, prescription, notes],
            () => res.json({ message: "Tashxis va retsept bemor kartasiga yozildi!" })
        );
    });
});

app.post('/api/diseases', authMiddleware, (req, res) => {
    const { code, name, department, defaultTreatment } = req.body;
    db.run(`INSERT INTO diseases (code, name, department, default_treatment) VALUES (?, ?, ?, ?)`, [code, name, department, defaultTreatment], () => {
        res.json({ message: "Yangi kasallik katalogga qo'shildi!" });
    });
});

// 7. STATSIONAR (PALATAGA YOTQIZISH / CHIQARISH)
app.post('/api/wards/:id/admit', authMiddleware, (req, res) => {
    const { patientId } = req.body;
    const today = new Date().toISOString().split('T')[0];
    db.run(`UPDATE wards SET status = 'Band', patient_id = ?, admitted_at = ? WHERE id = ?`, [patientId, today, req.params.id], () => {
        res.json({ message: "Bemor statsionar palataga joylashtirildi!" });
    });
});

app.post('/api/wards/:id/discharge', authMiddleware, (req, res) => {
    db.run(`UPDATE wards SET status = 'Bo''sh', patient_id = NULL, admitted_at = NULL WHERE id = ?`, [req.params.id], () => {
        res.json({ message: "Bemor sog'ayib statsionardan chiqarildi (Vipiska)!" });
    });
});

// 8. LABORATORIYA TAHLILLARI (BUYURTMA VA NATIJA KIRITISH)
app.post('/api/labs', authMiddleware, (req, res) => {
    const { patientId, testName, price } = req.body;
    db.run(`INSERT INTO lab_tests (patient_id, doctor_id, test_name, price) VALUES (?, ?, ?, ?)`, [patientId, req.user.id, testName, price || 90000], () => {
        res.json({ message: "Laboratoriya tekshiruviga yo'llanma yuborildi!" });
    });
});

app.put('/api/labs/:id', authMiddleware, (req, res) => {
    db.run(`UPDATE lab_tests SET result = ?, status = 'Tayyor' WHERE id = ?`, [req.body.result, req.params.id], () => {
        res.json({ message: "Tahlil natijasi saqlandi!" });
    });
});

// 9. DORIXONA (DORI BERISH / OMBORDAN CHIQARISH)
app.post('/api/pharmacy/:id/dispense', authMiddleware, (req, res) => {
    const qty = Number(req.body.qty) || 1;
    db.run(`UPDATE pharmacy SET stock_qty = stock_qty - ? WHERE id = ? AND stock_qty >= ?`, [qty, req.params.id, qty], function () {
        if (this.changes === 0) return res.status(400).json({ error: "Omborda yetarli dori yo'q!" });
        res.json({ message: `${qty} dona dori bemorga berildi va ombordan yechildi!` });
    });
});

// 10. SHAXSIY KABINET VA PAROLNI O'ZGARTIRISH
app.put('/api/profile', authMiddleware, async (req, res) => {
    const { fullName, phone, roomNumber, newPassword } = req.body;
    if (newPassword && newPassword.trim().length > 0) {
        if (newPassword.length < 6) return res.status(400).json({ error: "Parol kamida 6 belgi bo'lsin!" });
        const hash = await bcrypt.hash(newPassword, await bcrypt.genSalt(10));
        db.run(`UPDATE staff SET full_name = ?, phone = ?, room_number = ?, password_hash = ? WHERE id = ?`, [fullName, phone, roomNumber, hash, req.user.id], () => {
            res.json({ message: "Shaxsiy ma'lumotlar va yangi parol saqlandi!" });
        });
    } else {
        db.run(`UPDATE staff SET full_name = ?, phone = ?, room_number = ? WHERE id = ?`, [fullName, phone, roomNumber, req.user.id], () => {
            res.json({ message: "Profil ma'lumotlari yangilandi!" });
        });
    }
});

app.listen(PORT, () => console.log(`MedCore Enterprise HIS ishga tushdi: http://localhost:${PORT}`));