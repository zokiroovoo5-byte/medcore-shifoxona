let allPatients = [];
let allAppointments = [];
let selectedAppointmentForPay = null;

function showToast(msg, type = 'success') {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.className = `toast ${type}`;
    setTimeout(() => t.classList.add('hidden'), 4000);
}

function togglePassVisibility(inputId, btn) {
    const inp = document.getElementById(inputId);
    inp.type = inp.type === 'password' ? 'text' : 'password';
    btn.textContent = inp.type === 'password' ? '👁' : '🙈';
}

function openSection(secId, btn) {
    document.querySelectorAll('.content-sec').forEach(s => s.classList.add('hidden'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('sec-' + secId).classList.remove('hidden');
    btn.classList.add('active');
}

async function handleLogin(e) {
    e.preventDefault();
    const res = await fetch('/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email: document.getElementById('loginEmail').value,
            password: document.getElementById('loginPassword').value
        })
    });
    const data = await res.json();
    if (res.ok) { showToast(data.message); loadAllData(); }
    else showToast(data.error, 'error');
}

async function handleLogout() {
    await fetch('/api/logout', { method: 'POST' });
    location.reload();
}

async function loadAllData() {
    const res = await fetch('/api/dashboard');
    if (!res.ok) return;

    const data = await res.json();
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('mainApp').classList.remove('hidden');

    const u = data.user;
    document.getElementById('loggedRolePill').textContent = u.role;
    document.getElementById('loggedUserName').textContent = u.full_name;
    document.getElementById('loggedUserDept').textContent = `${u.department} (${u.room_number || '-'})`;
    document.getElementById('todayDate').textContent = new Date().toLocaleDateString('uz-UZ');

    document.getElementById('profName').value = u.full_name;
    document.getElementById('profEmail').value = u.email;
    document.getElementById('profDept').value = `${u.department} — ${u.role} (Ulush: ${u.share_percent}%)`;
    document.getElementById('profRoom').value = u.room_number || '';
    document.getElementById('profPhone').value = u.phone || '';

    allPatients = data.patients;
    allAppointments = data.appointments;

    document.getElementById('dashboardTitle').textContent = data.isAdmin
        ? "Kasalxona umumiy nazorat paneli (Admin)"
        : `Shifokor ishchi kabineti — ${u.full_name}`;

    document.getElementById('adminEarningsPanel').classList.toggle('hidden', !data.isAdmin);
    document.getElementById('addDoctorPanel').classList.toggle('hidden', !data.isAdmin);

    const paidApps = data.appointments.filter(a => a.payment_status === "To'langan");
    const totalRevenue = paidApps.reduce((sum, a) => sum + (a.fee || 0), 0);
    const doctorShareAmount = data.isAdmin
        ? paidApps.reduce((sum, a) => sum + Math.round((a.fee * (a.share_percent || 50)) / 100), 0)
        : Math.round((totalRevenue * u.share_percent) / 100);

    const freeBeds = data.wards.filter(w => w.status === "Bo'sh").length;

    document.getElementById('statPatients').textContent = data.patients.length;
    document.getElementById('statAppointments').textContent = `${data.appointments.length} ta`;
    document.getElementById('lblWardInfo').textContent = `Bo'sh koykalar: ${freeBeds} / ${data.wards.length}`;
    document.getElementById('statRevenue').textContent = totalRevenue.toLocaleString() + " so'm";
    document.getElementById('lblPaidCount').textContent = `To'langan cheklar: ${paidApps.length} ta`;
    document.getElementById('statDoctorShare').textContent = doctorShareAmount.toLocaleString() + " so'm";
    document.getElementById('lblShareStat').textContent = data.isAdmin ? "Shifokorlarga jami ulush" : "Sizga tegadigan sof daromad";
    document.getElementById('lblSharePercent').textContent = data.isAdmin ? "12 nafar shifokor bo'yicha" : `Sizning ulush stavkangiz: ${u.share_percent}%`;

    if (data.isAdmin) {
        document.getElementById('doctorEarningsBody').innerHTML = data.staff.map(doc => {
            const docPaid = paidApps.filter(a => a.doctor_id === doc.id);
            const docGross = docPaid.reduce((s, a) => s + a.fee, 0);
            const docNet = Math.round((docGross * doc.share_percent) / 100);
            return `
                <tr>
                    <td><strong>${doc.full_name}</strong></td>
                    <td>${doc.department} (${doc.room_number})</td>
                    <td>${docPaid.length} ta</td>
                    <td>${docGross.toLocaleString()} so'm</td>
                    <td>${doc.share_percent}%</td>
                    <td><strong style="color:#0d9488;">${docNet.toLocaleString()} so'm</strong></td>
                </tr>
            `;
        }).join('');
    }

    const patOptions = data.patients.map(p => `<option value="${p.id}">${p.full_name} (${p.passport_id})</option>`).join('');
    document.getElementById('appPatientSelect').innerHTML = patOptions;
    document.getElementById('recPatientSelect').innerHTML = patOptions;
    document.getElementById('labPatientSelect').innerHTML = patOptions;

    const docList = data.isAdmin ? data.staff : [u];
    document.getElementById('appDoctorSelect').innerHTML = docList.map(d =>
        `<option value="${d.id}" data-fee="${d.consultation_fee}">${d.full_name} — ${d.department} (${d.consultation_fee.toLocaleString()} so'm)</option>`
    ).join('');
    autoFillDocFee();

    document.getElementById('recDiseaseSelect').innerHTML = data.diseases.map(d =>
        `<option value="${d.code} - ${d.name}" data-treat="${d.default_treatment}">${d.code} — ${d.name}</option>`
    ).join('');
    autoFillTreatment();

    renderAppointments(data.appointments);
    renderPatients(data.patients);
    renderRecords(data.records);
    renderWards(data.wards, data.patients);
    renderLabs(data.labs);
    renderPharmacy(data.pharmacy);
    renderDoctors(data.staff);
}

function autoFillDocFee() {
    const sel = document.getElementById('appDoctorSelect');
    if (sel.selectedOptions.length > 0) {
        document.getElementById('appFee').value = sel.selectedOptions[0].getAttribute('data-fee') || 120000;
    }
}

function autoFillTreatment() {
    const sel = document.getElementById('recDiseaseSelect');
    if (sel.selectedOptions.length > 0) {
        document.getElementById('recPrescription').value = sel.selectedOptions[0].getAttribute('data-treat') || '';
    }
}

function renderAppointments(list) {
    const badgeClass = (st) => st === 'Yakunlandi' ? 'badge-done' : (st === 'Qabulda' ? 'badge-active' : 'badge-wait');

    document.getElementById('overviewAppointmentsBody').innerHTML = list.slice(0, 8).map(a => `
        <tr>
            <td><strong>#${a.queue_number}</strong></td>
            <td>${a.appointment_time}</td>
            <td>${a.patient_name}</td>
            <td>${a.doctor_name}</td>
            <td><span class="badge ${a.payment_status === "To'langan" ? 'badge-done' : 'badge-wait'}">${a.payment_status}</span></td>
            <td><span class="badge ${badgeClass(a.status)}">${a.status}</span></td>
        </tr>
    `).join('');

    document.getElementById('appointmentsTableBody').innerHTML = list.map(a => `
        <tr>
            <td><strong>#${a.queue_number}</strong></td>
            <td>${a.appointment_date} | <strong>${a.appointment_time}</strong></td>
            <td>${a.patient_name}<br><small>${a.patient_phone}</small></td>
            <td>${a.doctor_name}<br><small>${a.room_number}</small></td>
            <td>${a.fee.toLocaleString()} so'm</td>
            <td>
                ${a.payment_status === "To'langan"
                    ? `<button class="btn btn-info btn-sm" onclick="openReceiptModal(${a.id})">Chek (${a.receipt_code})</button>`
                    : `<button class="btn btn-warning btn-sm" onclick="openReceiptModal(${a.id})">To'lov / Chek</button>`
                }
            </td>
            <td>
                <select onchange="updateAppStatus(${a.id}, this.value)" style="padding:5px; font-size:12px;">
                    <option value="Kutilmoqda" ${a.status === 'Kutilmoqda' ? 'selected' : ''}>Kutilmoqda</option>
                    <option value="Qabulda" ${a.status === 'Qabulda' ? 'selected' : ''}>Qabulda</option>
                    <option value="Yakunlandi" ${a.status === 'Yakunlandi' ? 'selected' : ''}>Yakunlandi</option>
                </select>
            </td>
        </tr>
    `).join('');
}

function openReceiptModal(appId) {
    const app = allAppointments.find(a => a.id === appId);
    if (!app) return;
    selectedAppointmentForPay = app;
    document.getElementById('receiptModal').classList.remove('hidden');

    if (app.payment_status === "To'langan") {
        document.getElementById('paymentFormBox').classList.add('hidden');
        fillReceiptPaper(app);
    } else {
        document.getElementById('printableReceipt').classList.add('hidden');
        document.getElementById('paymentFormBox').classList.remove('hidden');
        document.getElementById('payPatName').textContent = app.patient_name;
        document.getElementById('payDocName').textContent = app.doctor_name;
        document.getElementById('payAmount').textContent = app.fee.toLocaleString() + " so'm";
    }
}

function fillReceiptPaper(app) {
    document.getElementById('printableReceipt').classList.remove('hidden');
    document.getElementById('rCode').textContent = app.receipt_code;
    document.getElementById('rDate').textContent = app.paid_at || app.appointment_date;
    document.getElementById('rQueue').textContent = `#${app.queue_number}-navbat`;
    document.getElementById('rPatient').textContent = app.patient_name;
    document.getElementById('rPassport').textContent = app.passport_id;
    document.getElementById('rDoctor').textContent = app.doctor_name;
    document.getElementById('rRoom').textContent = app.room_number || '1-qavat';
    document.getElementById('rMethod').textContent = app.payment_method;
    document.getElementById('rTotal').textContent = app.fee.toLocaleString() + " SO'M";
}

async function confirmPayment() {
    if (!selectedAppointmentForPay) return;
    const paymentMethod = document.getElementById('payMethodSelect').value;
    const res = await fetch(`/api/appointments/${selectedAppointmentForPay.id}/pay`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentMethod })
    });
    const data = await res.json();
    if (res.ok) {
        showToast(data.message);
        selectedAppointmentForPay.payment_status = "To'langan";
        selectedAppointmentForPay.payment_method = paymentMethod;
        selectedAppointmentForPay.receipt_code = data.receiptCode;
        selectedAppointmentForPay.paid_at = new Date().toLocaleString('uz-UZ');
        document.getElementById('paymentFormBox').classList.add('hidden');
        fillReceiptPaper(selectedAppointmentForPay);
        loadAllData();
    }
}

function closeReceiptModal() { document.getElementById('receiptModal').classList.add('hidden'); }

function renderPatients(list) {
    document.getElementById('patientsTableBody').innerHTML = list.map(p => `
        <tr>
            <td>#${p.id}</td>
            <td><strong>${p.full_name}</strong></td>
            <td>${p.birth_date}</td>
            <td>${p.phone}</td>
            <td>${p.passport_id}</td>
            <td><span class="badge badge-active">${p.blood_type}</span></td>
            <td><span class="badge ${p.allergies !== "Yo'q" ? 'badge-red' : 'badge-done'}">${p.allergies}</span></td>
        </tr>
    `).join('');
}

function filterPatients() {
    const q = document.getElementById('patientSearch').value.toLowerCase();
    renderPatients(allPatients.filter(p => p.full_name.toLowerCase().includes(q) || p.passport_id.toLowerCase().includes(q)));
}

function renderRecords(list) {
    document.getElementById('recordsList').innerHTML = list.map(r => `
        <div class="info-box">
            <span class="tag">${r.recorded_at}</span>
            <h4>Bemor: ${r.patient_name}</h4>
            <p><strong>Shifokor:</strong> ${r.doctor_name}</p>
            <p><strong>Tashxis:</strong> ${r.disease_name}</p>
            <p><strong>Retsept:</strong> ${r.prescription}</p>
            <p><strong>Tavsiya:</strong> ${r.notes || '-'}</p>
        </div>
    `).join('');
}

function renderWards(wards, patients) {
    const patOptions = patients.map(p => `<option value="${p.id}">${p.full_name}</option>`).join('');
    document.getElementById('wardsGrid').innerHTML = wards.map(w => `
        <div class="info-box">
            <span class="tag">${w.department} — ${w.daily_price.toLocaleString()} so'm/kun</span>
            <h4>${w.ward_number} | ${w.bed_number}-koyka</h4>
            <p>Holati: <span class="badge ${w.status === 'Band' ? 'badge-red' : 'badge-done'}">${w.status}</span></p>
            ${w.status === 'Band'
                ? `<p style="margin-top:8px;"><strong>Bemor:</strong> ${w.patient_name} (${w.admitted_at} dan)</p>
                   <button class="btn btn-warning btn-sm" style="margin-top:10px;" onclick="dischargePatient(${w.id})">Chiqarish (Vipiska)</button>`
                : `<div style="display:flex; gap:8px; margin-top:10px;">
                     <select id="wardPat_${w.id}" style="padding:5px; font-size:12px;">${patOptions}</select>
                     <button class="btn btn-primary btn-sm" onclick="admitPatient(${w.id})">Yotqizish</button>
                   </div>`
            }
        </div>
    `).join('');
}

function renderLabs(labs) {
    document.getElementById('labsTableBody').innerHTML = labs.map(l => `
        <tr>
            <td><strong>${l.patient_name}</strong></td>
            <td>${l.test_name}</td>
            <td>${l.doctor_name}</td>
            <td><span class="badge ${l.status === 'Tayyor' ? 'badge-done' : 'badge-wait'}">${l.status}</span></td>
            <td>${l.result}</td>
            <td>
                ${l.status !== 'Tayyor'
                    ? `<button class="btn btn-info btn-sm" onclick="enterLabResult(${l.id})">Natija kiritish</button>`
                    : `✓ Tasdiqlangan`
                }
            </td>
        </tr>
    `).join('');
}

function renderPharmacy(meds) {
    document.getElementById('pharmacyTableBody').innerHTML = meds.map(m => `
        <tr>
            <td><strong>${m.med_name}</strong></td>
            <td>${m.category}</td>
            <td><span class="badge ${m.stock_qty > 20 ? 'badge-done' : 'badge-red'}">${m.stock_qty} dona</span></td>
            <td>${m.price.toLocaleString()} so'm</td>
            <td><button class="btn btn-primary btn-sm" onclick="dispenseMed(${m.id})">-1 dona berish</button></td>
        </tr>
    `).join('');
}

function renderDoctors(list) {
    document.getElementById('doctorsGrid').innerHTML = list.map(d => `
        <div class="info-box">
            <span class="tag">${d.department} (${d.room_number})</span>
            <h4>${d.full_name}</h4>
            <p><strong>Ko'rik narxi:</strong> ${d.consultation_fee.toLocaleString()} so'm | <strong>Ulush:</strong> ${d.share_percent}%</p>
            <p><strong>Telefon:</strong> ${d.phone} | <strong>Login:</strong> ${d.email}</p>
        </div>
    `).join('');
}

// API harakatlar
async function createPatient(e) {
    e.preventDefault();
    const body = {
        fullName: document.getElementById('patName').value, birthDate: document.getElementById('patBirth').value,
        gender: document.getElementById('patGender').value, phone: document.getElementById('patPhone').value,
        passportId: document.getElementById('patPassport').value, bloodType: document.getElementById('patBlood').value,
        allergies: document.getElementById('patAllergy').value, address: document.getElementById('patAddress').value
    };
    const res = await fetch('/api/patients', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (res.ok) { showToast(data.message); e.target.reset(); loadAllData(); } else showToast(data.error, 'error');
}

async function createAppointment(e) {
    e.preventDefault();
    const body = {
        patientId: document.getElementById('appPatientSelect').value, doctorId: document.getElementById('appDoctorSelect').value,
        date: document.getElementById('appDate').value, time: document.getElementById('appTime').value,
        fee: Number(document.getElementById('appFee').value), complaint: document.getElementById('appComplaint').value
    };
    const res = await fetch('/api/appointments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (res.ok) { showToast(data.message); e.target.reset(); loadAllData(); }
}

async function updateAppStatus(id, status) {
    await fetch(`/api/appointments/${id}/status`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
    showToast("Holat yangilandi"); loadAllData();
}

async function createRecord(e) {
    e.preventDefault();
    const body = {
        patientId: document.getElementById('recPatientSelect').value, diseaseName: document.getElementById('recDiseaseSelect').value,
        prescription: document.getElementById('recPrescription').value, notes: document.getElementById('recNotes').value
    };
    const res = await fetch('/api/records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (res.ok) { showToast(data.message); e.target.reset(); loadAllData(); }
}

async function createDisease(e) {
    e.preventDefault();
    const body = {
        code: document.getElementById('disCode').value, name: document.getElementById('disName').value,
        department: document.getElementById('disDept').value, defaultTreatment: document.getElementById('disTreat').value
    };
    const res = await fetch('/api/diseases', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (res.ok) { showToast(data.message); e.target.reset(); loadAllData(); }
}

async function admitPatient(wardId) {
    const patientId = document.getElementById(`wardPat_${wardId}`).value;
    const res = await fetch(`/api/wards/${wardId}/admit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ patientId }) });
    const data = await res.json();
    showToast(data.message); loadAllData();
}

async function dischargePatient(wardId) {
    const res = await fetch(`/api/wards/${wardId}/discharge`, { method: 'POST' });
    const data = await res.json();
    showToast(data.message); loadAllData();
}

async function createLabTest(e) {
    e.preventDefault();
    const body = { patientId: document.getElementById('labPatientSelect').value, testName: document.getElementById('labTestName').value };
    const res = await fetch('/api/labs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    showToast(data.message); loadAllData();
}

async function enterLabResult(id) {
    const result = prompt("Laboratoriya / UZI tekshiruvi xulosasini kiriting:");
    if (!result) return;
    const res = await fetch(`/api/labs/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ result }) });
    const data = await res.json();
    showToast(data.message); loadAllData();
}

async function dispenseMed(id) {
    const res = await fetch(`/api/pharmacy/${id}/dispense`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ qty: 1 }) });
    const data = await res.json();
    if (res.ok) { showToast(data.message); loadAllData(); } else showToast(data.error, 'error');
}

async function createDoctor(e) {
    e.preventDefault();
    const body = {
        fullName: document.getElementById('docName').value, department: document.getElementById('docDept').value,
        email: document.getElementById('docEmail').value, password: document.getElementById('docPass').value,
        roomNumber: document.getElementById('docRoom').value, phone: document.getElementById('docPhone').value,
        fee: Number(document.getElementById('docFee').value), sharePercent: Number(document.getElementById('docShare').value)
    };
    const res = await fetch('/api/staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (res.ok) { showToast(data.message); e.target.reset(); loadAllData(); } else showToast(data.error, 'error');
}

async function updateProfile(e) {
    e.preventDefault();
    const body = {
        fullName: document.getElementById('profName').value, roomNumber: document.getElementById('profRoom').value,
        phone: document.getElementById('profPhone').value, newPassword: document.getElementById('profNewPass').value
    };
    const res = await fetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (res.ok) { showToast(data.message); document.getElementById('profNewPass').value = ''; loadAllData(); } else showToast(data.error, 'error');
}

window.onload = loadAllData;
