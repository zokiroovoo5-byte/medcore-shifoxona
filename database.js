const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new sqlite3.Database(path.join(__dirname, 'hospital.db'));

db.serialize(() => {
    // 1. Shifokorlar va Xodimlar
    db.run(`CREATE TABLE IF NOT EXISTS staff (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL,
        department TEXT NOT NULL,
        room_number TEXT,
        phone TEXT,
        consultation_fee INTEGER DEFAULT 120000,
        share_percent INTEGER DEFAULT 50
    )`);

    // 2. Bemorlar bazasi
    db.run(`CREATE TABLE IF NOT EXISTS patients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        birth_date TEXT NOT NULL,
        gender TEXT NOT NULL,
        phone TEXT NOT NULL,
        passport_id TEXT UNIQUE NOT NULL,
        blood_type TEXT,
        allergies TEXT DEFAULT 'Yo''q',
        address TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // 3. MKB-10 Kasalliklar klassifikatori
    db.run(`CREATE TABLE IF NOT EXISTS diseases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        department TEXT NOT NULL,
        default_treatment TEXT
    )`);

    // 4. Qabullar, Navbatlar va Kassa to'lovlari
    db.run(`CREATE TABLE IF NOT EXISTS appointments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        queue_number INTEGER NOT NULL,
        patient_id INTEGER NOT NULL,
        doctor_id INTEGER NOT NULL,
        appointment_date TEXT NOT NULL,
        appointment_time TEXT NOT NULL,
        complaint TEXT,
        status TEXT DEFAULT 'Kutilmoqda',
        fee INTEGER DEFAULT 120000,
        payment_status TEXT DEFAULT 'To''lanmagan',
        payment_method TEXT DEFAULT '-',
        receipt_code TEXT,
        paid_at DATETIME
    )`);

    // 5. Tibbiy tashxislar va retseptlar
    db.run(`CREATE TABLE IF NOT EXISTS medical_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id INTEGER NOT NULL,
        doctor_id INTEGER NOT NULL,
        doctor_name TEXT NOT NULL,
        disease_name TEXT NOT NULL,
        prescription TEXT NOT NULL,
        notes TEXT,
        recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // 6. Statsionar (Palata va Koykalar)
    db.run(`CREATE TABLE IF NOT EXISTS wards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ward_number TEXT NOT NULL,
        department TEXT NOT NULL,
        bed_number INTEGER NOT NULL,
        daily_price INTEGER DEFAULT 250000,
        status TEXT DEFAULT 'Bo''sh',
        patient_id INTEGER,
        admitted_at TEXT
    )`);

    // 7. Laboratoriya va Diagnostika (UZI, MRT, Qon tahlili)
    db.run(`CREATE TABLE IF NOT EXISTS lab_tests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id INTEGER NOT NULL,
        doctor_id INTEGER NOT NULL,
        test_name TEXT NOT NULL,
        price INTEGER DEFAULT 80000,
        result TEXT DEFAULT 'Kutilmoqda...',
        status TEXT DEFAULT 'Jarayonda',
        ordered_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // 8. Shifoxona dorixonasi (Apteka ombori)
    db.run(`CREATE TABLE IF NOT EXISTS pharmacy (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        med_name TEXT NOT NULL,
        category TEXT NOT NULL,
        stock_qty INTEGER NOT NULL,
        price INTEGER NOT NULL
    )`);

    // Boshlang'ich ma'lumotlarni kiritish
    db.get(`SELECT COUNT(*) AS count FROM staff`, async (err, row) => {
        if (row && row.count === 0) {
            const salt = await bcrypt.genSalt(10);
            const adminHash = await bcrypt.hash('Admin123!', salt);
            const docHash = await bcrypt.hash('Doctor123!', salt);

            // 12 nafar turli yo'nalishdagi shifokorlar
            db.run(`INSERT INTO staff (full_name, email, password_hash, role, department, room_number, phone, consultation_fee, share_percent) VALUES 
                ('Dr. Karimov Sardor (Bosh Shifokor)', 'admin@medcore.uz', '${adminHash}', 'Admin', 'Kardiologiya va Boshqaruv', '101-xona', '+998901110001', 180000, 60),
                ('Dr. Alimova Nilufar', 'nilufar@medcore.uz', '${docHash}', 'Shifokor', 'Nevropatologiya', '201-xona', '+998901110002', 140000, 50),
                ('Dr. Tursunov Behzod', 'behzod@medcore.uz', '${docHash}', 'Shifokor', 'Terapiya', '104-xona', '+998901110003', 100000, 50),
                ('Dr. Raximova Madina', 'madina@medcore.uz', '${docHash}', 'Shifokor', 'Pediatriya', '108-xona', '+998901110004', 110000, 50),
                ('Dr. Yusupov Jamshid', 'jamshid@medcore.uz', '${docHash}', 'Shifokor', 'Stomatologiya', '302-xona', '+998901110005', 200000, 55),
                ('Dr. Qodirova Sevara', 'sevara@medcore.uz', '${docHash}', 'Shifokor', 'Oftalmologiya', '210-xona', '+998901110006', 130000, 50),
                ('Dr. Mirzayev Otabek', 'otabek@medcore.uz', '${docHash}', 'Shifokor', 'LOR (Otorinolaringologiya)', '212-xona', '+998901110007', 120000, 50),
                ('Dr. Sobirov Rustam', 'rustam@medcore.uz', '${docHash}', 'Shifokor', 'Umumiy Xirurgiya', '305-xona', '+998901110008', 220000, 55),
                ('Dr. Xolmatova Dilnoza', 'dilnoza@medcore.uz', '${docHash}', 'Shifokor', 'Ginekologiya', '215-xona', '+998901110009', 150000, 50),
                ('Dr. Ergashev Shoxrux', 'shoxrux@medcore.uz', '${docHash}', 'Shifokor', 'Urologiya', '308-xona', '+998901110010', 150000, 50),
                ('Dr. Nasirova Kamola', 'kamola@medcore.uz', '${docHash}', 'Shifokor', 'Endokrinologiya', '112-xona', '+998901110011', 140000, 50),
                ('Dr. Abdullayev Zafar', 'zafar@medcore.uz', '${docHash}', 'Shifokor', 'Dermatologiya', '218-xona', '+998901110012', 120000, 50)
            `);

            // Kasalliklar klassifikatori (MKB-10)
            db.run(`INSERT INTO diseases (code, name, department, default_treatment) VALUES 
                ('I10', 'Arterial gipertenziya (Qon bosimi)', 'Kardiologiya', 'Enalapril 5mg, KardioMagnil 75mg'),
                ('G43', 'Migren va surunkali bosh og''rig''i', 'Nevropatologiya', 'Sumatriptan 50mg, Magne B6'),
                ('J06.9', 'O''tkir respirator virusli infeksiya (ORVI)', 'Terapiya', 'Paratsetamol 500mg, Vitamin C, Ingavarin'),
                ('J20', 'O''tkir bronxit', 'Terapiya', 'Amoksiklav 625mg, Ambroksol sirop'),
                ('K02', 'Tish kariyesi va pulpit', 'Stomatologiya', 'Nimesil 100mg, Xlorgeksidin chayish'),
                ('H10', 'O''tkir konyunktivit', 'Oftalmologiya', 'Tobrex ko''z tomchisi kuniga 3 mahal'),
                ('J03', 'O''tkir tonzillit (Angina)', 'LOR', 'Azitromitsin 500mg, Furatsilin'),
                ('K35', 'O''tkir appenditsit', 'Umumiy Xirurgiya', 'Statsionar jarrohlik amaliyoti, Seftriakson 1g'),
                ('E11', 'Qandli diabet 2-tur', 'Endokrinologiya', 'Metformin 850mg, parhez nazorati'),
                ('L20', 'Allergik dermatit', 'Dermatologiya', 'Suprastin 25mg, Advantan malhami')
            `);

            // Palata va koykalar
            db.run(`INSERT INTO wards (ward_number, department, bed_number, daily_price, status, patient_id, admitted_at) VALUES 
                ('101-Palata (Lyuks)', 'Kardiologiya', 1, 350000, 'Band', 1, '2026-12-12'),
                ('101-Palata (Lyuks)', 'Kardiologiya', 2, 350000, 'Bo''sh', NULL, NULL),
                ('202-Palata', 'Nevropatologiya', 1, 220000, 'Bo''sh', NULL, NULL),
                ('202-Palata', 'Nevropatologiya', 2, 220000, 'Bo''sh', NULL, NULL),
                ('301-Palata (Post-op)', 'Umumiy Xirurgiya', 1, 300000, 'Band', 3, '2026-12-13'),
                ('301-Palata (Post-op)', 'Umumiy Xirurgiya', 2, 300000, 'Bo''sh', NULL, NULL)
            `);

            // Dorixona ombori
            db.run(`INSERT INTO pharmacy (med_name, category, stock_qty, price) VALUES 
                ('Seftriakson 1.0g (Flakon)', 'Antibiotik', 140, 18000),
                ('Enalapril 5mg №20', 'Kardiologiya', 85, 24000),
                ('Amoksiklav 625mg №14', 'Antibiotik', 60, 68000),
                ('KardioMagnil 75mg №30', 'Kardiologiya', 95, 42000),
                ('Natriy Xlorid 0.9% 200ml', 'Infuziya (Sistema)', 210, 9000),
                ('Nimesil 100mg (Paketcha)', 'Og''riq qoldiruvchi', 150, 7000)
            `);

            // Bemorlar
            db.run(`INSERT INTO patients (full_name, birth_date, gender, phone, passport_id, blood_type, allergies, address) VALUES 
                ('Abdullayev Jasur', '1992-05-14', 'Erkak', '+998911234567', 'AD1234567', 'A(II) Rh+', 'Penitsillin', 'Namangan sh., Bobur shoh ko''chasi 12'),
                ('Sobirova Malika', '1998-11-23', 'Ayol', '+998937654321', 'AC7654321', 'O(I) Rh+', 'Yo''q', 'Namangan sh., Navoiy ko''chasi 45'),
                ('Qodirov Oybek', '1985-02-09', 'Erkak', '+998945556677', 'AB9876543', 'B(III) Rh-', 'Yo''q', 'Chortoq tumani, Mustaqillik 8'),
                ('Ismoilova Gulnoza', '2001-07-19', 'Ayol', '+998998887766', 'AD4455667', 'AB(IV) Rh+', 'Sitrus mevalar', 'Kosonsoy tumani, Bog''ishamol 21')
            `, () => {
                db.run(`INSERT INTO appointments (queue_number, patient_id, doctor_id, appointment_date, appointment_time, complaint, status, fee, payment_status, payment_method, receipt_code, paid_at) VALUES 
                    (1, 1, 1, '2026-12-14', '09:00', 'Yurak sanchig''i va qon bosimi oshishi', 'Yakunlandi', 180000, 'To''langan', 'Uzcard / Humo', 'CHK-2026-1001', '2026-12-14 08:55'),
                    (2, 2, 2, '2026-12-14', '10:00', 'Bosh og''rig''i va uyqusizlik', 'Qabulda', 140000, 'To''langan', 'Naqd pul', 'CHK-2026-1002', '2026-12-14 09:50'),
                    (3, 3, 8, '2026-12-14', '11:00', 'Qorin o''ng pastki sohasida o''tkir og''riq', 'Yakunlandi', 220000, 'To''langan', 'Click / Payme', 'CHK-2026-1003', '2026-12-14 10:45'),
                    (4, 4, 5, '2026-12-14', '12:00', 'Tish og''rig''i', 'Kutilmoqda', 200000, 'To''lanmagan', '-', NULL, NULL)
                `);

                db.run(`INSERT INTO medical_records (patient_id, doctor_id, doctor_name, disease_name, prescription, notes) VALUES 
                    (1, 1, 'Dr. Karimov Sardor (Bosh Shifokor)', 'I10 - Arterial gipertenziya', 'Enalapril 5mg, KardioMagnil 75mg', 'Statsionar kuzatuvga olindi'),
                    (3, 8, 'Dr. Sobirov Rustam', 'K35 - O''tkir appenditsit', 'Seftriakson 1.0g vena ichiga', '301-palataga yotqizildi')
                `);

                db.run(`INSERT INTO lab_tests (patient_id, doctor_id, test_name, price, result, status) VALUES 
                    (1, 1, 'EKG va Exokardiografiya (Yurak UZI)', 150000, 'Chap qorincha gipertrofiyasi belgilari mavjud', 'Tayyor'),
                    (3, 8, 'Umumiy qon tahlili (Leykotsitlar) + Qorin UZI', 95000, 'Leykotsitlar 14.8x10^9/l (Yallig''lanish)', 'Tayyor'),
                    (2, 2, 'Bosh miya MRT tekshiruvi', 450000, 'Kutilmoqda...', 'Jarayonda')
                `);
            });
        }
    });
});

module.exports = db;