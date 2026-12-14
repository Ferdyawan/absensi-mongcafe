import React, { useState, useRef, useEffect } from 'react';
import {
  Camera, CheckCircle2, ClipboardList, Download, Eye, KeyRound, Loader2,
  LogIn, LogOut, Plus, RefreshCw, ShieldCheck, Trash2, UserCheck, Users, X
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { supabase } from './supabaseClient';

const DIVISI_LIST = ['Barista', 'Kitchen', 'Waiters'];

export default function App() {
  const [activeTab, setActiveTab] = useState('absen'); // 'absen' | 'owner'
  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [ownerPin, setOwnerPin] = useState('1234');

  const [employees, setEmployees] = useState([]);
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [loadingData, setLoadingData] = useState(true);

  const fetchAllData = async () => {
    setLoadingData(true);
    const [empRes, attRes, pinRes] = await Promise.all([
      supabase.from('employees').select('*').order('nama', { ascending: true }),
      supabase.from('attendance').select('*').order('created_at', { ascending: false }),
      supabase.from('app_settings').select('value').eq('key', 'owner_pin').single(),
    ]);

    if (empRes.data) setEmployees(empRes.data);
    if (attRes.data) setAttendanceLogs(attRes.data);
    if (pinRes.data?.value) setOwnerPin(pinRes.data.value);
    setLoadingData(false);
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  const handleUnlockOwner = (e) => {
    e.preventDefault();
    if (pinInput === ownerPin) {
      setIsOwnerUnlocked(true);
      setPinInput('');
      fetchAllData();
    } else {
      alert('PIN salah!');
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 text-stone-800 font-sans pb-12">
      {/* Header Navigasi */}
      <header className="bg-stone-900 text-white sticky top-0 z-30 shadow-md">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-600 flex items-center justify-center font-bold text-white">
              ☕
            </div>
            <div>
              <h1 className="font-bold text-base leading-tight">Absensi Mongcafe</h1>
              <p className="text-[11px] text-stone-400">Barista, Kitchen & Waiters</p>
            </div>
          </div>

          <div className="flex bg-stone-800 p-1 rounded-lg text-xs font-medium">
            <button
              onClick={() => setActiveTab('absen')}
              className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition ${
                activeTab === 'absen' ? 'bg-amber-600 text-white' : 'text-stone-300 hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Absen
            </button>
            <button
              onClick={() => setActiveTab('owner')}
              className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 transition ${
                activeTab === 'owner' ? 'bg-amber-600 text-white' : 'text-stone-300 hover:text-white'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Rekap Owner
            </button>
          </div>
        </div>
      </header>

      {/* Konten Utama */}
      <main className="max-w-4xl mx-auto px-4 pt-6">
        {activeTab === 'absen' ? (
          <HalamanAbsensi
            employees={employees}
            loadingData={loadingData}
            onUploadSuccess={fetchAllData}
          />
        ) : !isOwnerUnlocked ? (
          <div className="max-w-sm mx-auto bg-white p-6 rounded-2xl shadow-sm border border-stone-200 mt-10 text-center">
            <div className="w-12 h-12 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h2 className="font-bold text-lg mb-1">Akses Khusus Owner</h2>
            <p className="text-xs text-stone-500 mb-4">Masukkan PIN untuk melihat rekap absensi</p>
            <form onSubmit={handleUnlockOwner} className="space-y-3">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                className="w-full text-center tracking-widest text-xl font-bold py-2.5 border border-stone-300 rounded-xl focus:outline-none focus:border-amber-600"
              />
              <button
                type="submit"
                className="w-full py-2.5 bg-stone-900 hover:bg-stone-800 text-white font-semibold rounded-xl transition"
              >
                Buka Dashboard
              </button>
            </form>
          </div>
        ) : (
          <DashboardOwner
            employees={employees}
            logs={attendanceLogs}
            loadingData={loadingData}
            currentPin={ownerPin}
            onPinUpdated={(newPin) => setOwnerPin(newPin)}
            onRefresh={fetchAllData}
            onLogout={() => setIsOwnerUnlocked(false)}
          />
        )}
      </main>
    </div>
  );
}

/* ============================================================================
   KOMPONEN 1: HALAMAN ABSENSI KARYAWAN (KAMERA SELFIE + TIMESTAMP)
============================================================================ */
function HalamanAbsensi({ employees, loadingData, onUploadSuccess }) {
  const [selectedDivisi, setSelectedDivisi] = useState('Barista');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [tipeAbsen, setTipeAbsen] = useState('Masuk');
  const [cameraActive, setCameraActive] = useState(false);
  const [capturedPreview, setCapturedPreview] = useState(null);
  const [capturedBlob, setCapturedBlob] = useState(null);
  const [timestampText, setTimestampText] = useState('');
  const [tanggalLocal, setTanggalLocal] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const filteredEmployees = employees
    .filter((emp) => emp.divisi === selectedDivisi)
    .sort((a, b) => a.nama.localeCompare(b.nama));

  useEffect(() => {
    setSelectedEmployeeId(filteredEmployees[0]?.id || '');
  }, [selectedDivisi, employees]);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    if (!selectedEmployeeId) {
      alert('Pilih nama karyawan terlebih dahulu!');
      return;
    }
    setCapturedPreview(null);
    setCapturedBlob(null);
    setIsSuccess(false);

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        });
      } catch (e) {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch (err) {
      alert(`Gagal mengakses kamera (${err.name}): ${err.message}`);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const getDivisiColor = (divisi) => {
    if (divisi === 'Barista') return '#D97706'; // Amber
    if (divisi === 'Kitchen') return '#059669'; // Emerald
    return '#0284C7'; // Sky Blue untuk Waiters
  };

  const takeSelfie = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const emp = employees.find((e) => e.id === selectedEmployeeId);
    const now = new Date();
    const formattedDate = now.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const formattedTime = now.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const fullStamp = `${formattedDate} - ${formattedTime} WIB`;

    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    setTanggalLocal(`${yyyy}-${mm}-${dd}`);

    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');

    ctx.save();
    ctx.scale(-1, 1);
    ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
    ctx.restore();

    const barHeight = 110;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(0, canvas.height - barHeight, canvas.width, barHeight);

    ctx.fillStyle = getDivisiColor(emp?.divisi);
    ctx.fillRect(0, canvas.height - barHeight, 10, barHeight);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`${emp?.nama} — [${emp?.divisi.toUpperCase()}]`, 24, canvas.height - 72);

    ctx.fillStyle = '#FCD34D';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`ABSEN ${tipeAbsen.toUpperCase()}`, 24, canvas.height - 44);

    ctx.fillStyle = '#E5E7EB';
    ctx.font = '16px monospace';
    ctx.fillText(fullStamp, 24, canvas.height - 18);

    canvas.toBlob(
      (blob) => {
        if (blob) {
          setCapturedBlob(blob);
          setCapturedPreview(URL.createObjectURL(blob));
          setTimestampText(fullStamp);
          stopCamera();
        }
      },
      'image/jpeg',
      0.8
    );
  };

  const handleKirimAbsen = async () => {
    const emp = employees.find((e) => e.id === selectedEmployeeId);
    if (!emp || !capturedBlob || isUploading) return;

    setIsUploading(true);
    try {
      const safeName = emp.nama.toLowerCase().replace(/[^a-z0-9]/g, '-');
      const filePath = `${tanggalLocal}/${emp.divisi.toLowerCase()}_${safeName}_${Date.now()}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from('selfies')
        .upload(filePath, capturedBlob, { contentType: 'image/jpeg' });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from('selfies')
        .getPublicUrl(filePath);

      const { error: dbError } = await supabase.from('attendance').insert([
        {
          employee_id: emp.id,
          nama: emp.nama,
          divisi: emp.divisi,
          tipe: tipeAbsen,
          timestamp_text: timestampText,
          tanggal: tanggalLocal,
          foto_url: publicUrlData.publicUrl,
        },
      ]);

      if (dbError) throw dbError;

      setCapturedPreview(null);
      setCapturedBlob(null);
      setIsSuccess(true);
      onUploadSuccess();
    } catch (err) {
      alert('Gagal mengirim absensi: ' + err.message);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto space-y-4">
      {isSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-2xl flex items-center gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          <div className="text-sm">
            <p className="font-bold">Absensi Terkirim ke Server!</p>
            <p className="text-xs text-emerald-700">Foto langsung masuk ke laporan Owner tanpa tersimpan di galeri HP.</p>
          </div>
        </div>
      )}

      <div className="bg-white p-5 rounded-2xl shadow-sm border border-stone-200 space-y-4">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">
            1. Pilih Divisi
          </label>
          <div className="grid grid-cols-3 gap-2">
            {DIVISI_LIST.map((div) => (
              <button
                key={div}
                type="button"
                onClick={() => {
                  setSelectedDivisi(div);
                  stopCamera();
                  setCapturedPreview(null);
                }}
                className={`py-2.5 rounded-xl font-bold text-sm border transition ${
                  selectedDivisi === div
                    ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                    : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {div}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">
            2. Nama Karyawan ({selectedDivisi})
          </label>
          <select
            disabled={loadingData}
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
            className="w-full p-3 bg-stone-50 border border-stone-300 rounded-xl font-medium text-sm focus:outline-none focus:border-amber-600"
          >
            {loadingData ? (
              <option>Memuat daftar nama...</option>
            ) : filteredEmployees.length === 0 ? (
              <option value="">Belum ada karyawan di divisi ini</option>
            ) : (
              filteredEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.nama}
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">
            3. Keterangan Absen
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTipeAbsen('Masuk')}
              className={`py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 border transition ${
                tipeAbsen === 'Masuk'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-stone-50 text-stone-600 border-stone-200'
              }`}
            >
              <LogIn className="w-4 h-4" /> Masuk Shift
            </button>
            <button
              type="button"
              onClick={() => setTipeAbsen('Pulang')}
              className={`py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5 border transition ${
                tipeAbsen === 'Pulang'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-stone-50 text-stone-600 border-stone-200'
              }`}
            >
              <LogOut className="w-4 h-4" /> Pulang Shift
            </button>
          </div>
        </div>

        <div className="pt-2">
          {!cameraActive && !capturedPreview && (
            <button
              type="button"
              onClick={startCamera}
              className="w-full py-4 bg-stone-900 hover:bg-stone-800 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition"
            >
              <Camera className="w-5 h-5 text-amber-400" />
              Buka Kamera Selfie
            </button>
          )}

          {cameraActive && (
            <div className="space-y-3">
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-[3/4]">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
                <div className="absolute top-3 left-3 bg-black/60 text-white text-[11px] px-2.5 py-1 rounded-full">
                  ● Live Camera (Anti-Galeri)
                </div>
              </div>
              <button
                type="button"
                onClick={takeSelfie}
                className="w-full py-3.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-sm shadow-md transition"
              >
                📸 Jepret Foto Sekarang
              </button>
            </div>
          )}

          {capturedPreview && (
            <div className="space-y-3">
              <img
                src={capturedPreview}
                alt="Preview Selfie"
                className="w-full rounded-2xl border border-stone-300 shadow-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={startCamera}
                  className="py-3 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-xl font-semibold text-sm flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className="w-4 h-4" /> Foto Ulang
                </button>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={handleKirimAbsen}
                  className="py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Mengirim...
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4" /> Kirim Absen
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <canvas ref={canvasRef} className="hidden" />
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   KOMPONEN 2: DASHBOARD OWNER (EXPORT EXCEL .XLSX + KELOLA STAF + UBAH PIN)
============================================================================ */
function DashboardOwner({
  employees,
  logs,
  loadingData,
  currentPin,
  onPinUpdated,
  onRefresh,
  onLogout,
}) {
  const [filterDivisi, setFilterDivisi] = useState('Semua');
  const [filterTanggal, setFilterTanggal] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState(null);

  const [newNama, setNewNama] = useState('');
  const [newDivisi, setNewDivisi] = useState('Barista');
  const [showManageStaff, setShowManageStaff] = useState(false);

  const [showChangePin, setShowChangePin] = useState(false);
  const [oldPinInput, setOldPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  // Urutkan otomatis: 1. Divisi (Barista -> Kitchen -> Waiters), 2. Nama (A-Z), 3. Waktu terbaru
  const sortedAndFilteredLogs = logs
    .filter((log) => (filterDivisi === 'Semua' ? true : log.divisi === filterDivisi))
    .filter((log) => (filterTanggal ? log.tanggal === filterTanggal : true))
    .sort((a, b) => {
      const divCompare = a.divisi.localeCompare(b.divisi);
      if (divCompare !== 0) return divCompare;
      const nameCompare = a.nama.localeCompare(b.nama);
      if (nameCompare !== 0) return nameCompare;
      return new Date(b.created_at) - new Date(a.created_at);
    });

  const handleAddEmployee = async (e) => {
    e.preventDefault();
    if (!newNama.trim()) return;
    const { error } = await supabase
      .from('employees')
      .insert([{ nama: newNama.trim(), divisi: newDivisi }]);

    if (error) {
      alert('Gagal menambah karyawan: ' + error.message);
    } else {
      setNewNama('');
      onRefresh();
    }
  };

  const handleDeleteEmployee = async (id) => {
    if (!confirm('Hapus karyawan ini dari daftar?')) return;
    const { error } = await supabase.from('employees').delete().eq('id', id);
    if (error) {
      alert('Gagal menghapus: ' + error.message);
    } else {
      onRefresh();
    }
  };

  const handleSaveNewPin = async (e) => {
    e.preventDefault();
    if (oldPinInput !== currentPin) {
      alert('PIN lama tidak sesuai!');
      return;
    }
    if (newPinInput.length < 4) {
      alert('PIN baru minimal 4 digit angka!');
      return;
    }

    setSavingPin(true);
    const { error } = await supabase
      .from('app_settings')
      .upsert({ key: 'owner_pin', value: newPinInput });

    setSavingPin(false);
    if (error) {
      alert('Gagal menyimpan PIN baru: ' + error.message);
    } else {
      onPinUpdated(newPinInput);
      setOldPinInput('');
      setNewPinInput('');
      setShowChangePin(false);
      alert('PIN Owner berhasil diperbarui!');
    }
  };

  const exportToExcel = () => {
    if (sortedAndFilteredLogs.length === 0) {
      alert('Tidak ada data untuk di-export.');
      return;
    }

    const periodeTeks = filterTanggal ? `Tanggal: ${filterTanggal}` : 'Semua Tanggal';
    const divisiTeks = `Divisi: ${filterDivisi}`;

    const worksheetData = [
      ['REKAP ABSENSI KARYAWAN - MONGCAFE'],
      [`${divisiTeks} | ${periodeTeks}`],
      [],
      ['No', 'Divisi', 'Nama Karyawan', 'Keterangan', 'Waktu Absen'],
      ...sortedAndFilteredLogs.map((l, index) => [
        index + 1,
        l.divisi,
        l.nama,
        l.tipe,
        l.timestamp_text.replace('•', '-'),
      ]),
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);

    worksheet['!cols'] = [
      { wch: 5 },
      { wch: 12 },
      { wch: 26 },
      { wch: 14 },
      { wch: 34 },
    ];

    worksheet['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap Absensi');

    const fileName = `Rekap_Absensi_${filterDivisi}_${filterTanggal || 'Semua'}.xlsx`;
    XLSX.writeFile(workbook, fileName);
  };

  const getBadgeStyle = (divisi) => {
    if (divisi === 'Barista') return 'bg-amber-100 text-amber-800';
    if (divisi === 'Kitchen') return 'bg-emerald-100 text-emerald-800';
    return 'bg-sky-100 text-sky-800';
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-stone-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-lg text-stone-900">Rekap Absensi Online</h2>
          <p className="text-xs text-stone-500">Terurut berdasarkan Divisi (Barista, Kitchen, Waiters) lalu Nama</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onRefresh}
            className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-semibold flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => {
              setShowManageStaff(!showManageStaff);
              setShowChangePin(false);
            }}
            className="px-3 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <Users className="w-4 h-4" />
            {showManageStaff ? 'Tutup Staf' : 'Kelola Karyawan'}
          </button>
          <button
            onClick={() => {
              setShowChangePin(!showChangePin);
              setShowManageStaff(false);
            }}
            className="px-3 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <KeyRound className="w-4 h-4" />
            Ubah PIN
          </button>
          <button
            onClick={exportToExcel}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export Excel
          </button>
          <button
            onClick={onLogout}
            className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl text-xs font-semibold"
          >
            Kunci
          </button>
        </div>
      </div>

      {/* Panel Ubah PIN Owner */}
      {showChangePin && (
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-amber-300 space-y-3 max-w-md">
          <h3 className="font-bold text-sm text-stone-800 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-amber-600" /> Ganti PIN Akses Owner
          </h3>
          <form onSubmit={handleSaveNewPin} className="space-y-3">
            <div>
              <label className="block text-xs text-stone-500 mb-1">PIN Lama</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="Masukkan PIN saat ini"
                value={oldPinInput}
                onChange={(e) => setOldPinInput(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-stone-500 mb-1">PIN Baru (4–6 digit)</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="Masukkan PIN baru"
                value={newPinInput}
                onChange={(e) => setNewPinInput(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-xl text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={savingPin}
                className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold"
              >
                {savingPin ? 'Menyimpan...' : 'Simpan PIN Baru'}
              </button>
              <button
                type="button"
                onClick={() => setShowChangePin(false)}
                className="px-4 py-2 bg-stone-100 text-stone-700 rounded-xl text-xs font-semibold"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Panel Kelola Karyawan */}
      {showManageStaff && (
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-amber-200 space-y-4">
          <h3 className="font-bold text-sm text-stone-800">Tambah / Hapus Karyawan (Tersimpan Online)</h3>
          <form onSubmit={handleAddEmployee} className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Nama lengkap karyawan..."
              value={newNama}
              onChange={(e) => setNewNama(e.target.value)}
              className="flex-1 min-w-[180px] px-3 py-2 border border-stone-300 rounded-xl text-sm"
            />
            <select
              value={newDivisi}
              onChange={(e) => setNewDivisi(e.target.value)}
              className="px-3 py-2 border border-stone-300 rounded-xl text-sm bg-white"
            >
              {DIVISI_LIST.map((div) => (
                <option key={div} value={div}>
                  {div}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="px-4 py-2 bg-amber-600 text-white rounded-xl text-sm font-bold flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> Tambah
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
            {DIVISI_LIST.map((div) => (
              <div key={div} className="bg-stone-50 p-3 rounded-xl border border-stone-200">
                <p className="text-xs font-bold uppercase text-stone-500 mb-2">Divisi {div}</p>
                <ul className="space-y-1.5">
                  {employees
                    .filter((e) => e.divisi === div)
                    .sort((a, b) => a.nama.localeCompare(b.nama))
                    .map((emp) => (
                      <li
                        key={emp.id}
                        className="flex items-center justify-between text-sm bg-white px-3 py-1.5 rounded-lg border border-stone-100"
                      >
                        <span>{emp.nama}</span>
                        <button
                          onClick={() => handleDeleteEmployee(emp.id)}
                          className="text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Data */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex bg-white p-1 rounded-xl border border-stone-200 text-xs font-semibold">
          {['Semua', ...DIVISI_LIST].map((div) => (
            <button
              key={div}
              onClick={() => setFilterDivisi(div)}
              className={`px-3 py-1.5 rounded-lg transition ${
                filterDivisi === div ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              {div}
            </button>
          ))}
        </div>

        <input
          type="date"
          value={filterTanggal}
          onChange={(e) => setFilterTanggal(e.target.value)}
          className="px-3 py-1.5 bg-white border border-stone-200 rounded-xl text-xs font-medium"
        />
        {filterTanggal && (
          <button
            onClick={() => setFilterTanggal('')}
            className="text-xs text-amber-700 underline font-medium"
          >
            Reset Tanggal
          </button>
        )}
      </div>

      {/* Tabel Rekap Absensi */}
      <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-[11px] uppercase tracking-wider text-stone-500">
                <th className="py-3 px-4">Divisi</th>
                <th className="py-3 px-4">Nama Karyawan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Waktu Timestamp</th>
                <th className="py-3 px-4 text-center">Bukti Foto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {loadingData ? (
                <tr>
                  <td colSpan="5" className="py-8 text-center text-stone-400 text-xs">
                    Mengambil data dari server...
                  </td>
                </tr>
              ) : sortedAndFilteredLogs.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-8 text-center text-stone-400 text-xs">
                    Belum ada data absensi pada filter ini.
                  </td>
                </tr>
              ) : (
                sortedAndFilteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-stone-50">
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${getBadgeStyle(
                          log.divisi
                        )}`}
                      >
                        {log.divisi}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-stone-800">{log.nama}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-bold ${
                          log.tipe === 'Masuk' ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {log.tipe}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-stone-600 font-mono">{log.timestamp_text}</td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => setPreviewPhoto(log)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-xs font-medium"
                      >
                        <Eye className="w-3.5 h-3.5" /> Lihat
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Preview Foto Selfie */}
      {previewPhoto && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-xl">
            <div className="p-3 border-b flex items-center justify-between">
              <div>
                <p className="font-bold text-sm">{previewPhoto.nama}</p>
                <p className="text-xs text-stone-500">
                  {previewPhoto.divisi} • {previewPhoto.tipe}
                </p>
              </div>
              <button
                onClick={() => setPreviewPhoto(null)}
                className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img src={previewPhoto.foto_url} alt="Bukti Absensi" className="w-full" />
          </div>
        </div>
      )}
    </div>
  );
}