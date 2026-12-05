'use client'

import { useState, useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Html5Qrcode } from 'html5-qrcode'
import {
  Camera,
  UserCheck,
  UserPlus,
  Calendar,
  MapPin,
  CheckCircle2,
  AlertCircle,
  X,
  Filter,
  Image as ImageIcon,
  QrCode,
  Square,
  ScanLine,
  ClipboardCheck,
} from 'lucide-react'

const supabase = createClient()

interface Acara {
  id: string
  nama_acara: string
  tanggal: string
  lokasi: string
}

interface Generus {
  id: string
  nama: string
  kelompok: string
  jenis_kelamin: 'Laki-laki' | 'Perempuan'
  kelas: string
  qr_code_id?: string
}

export default function AdminScanPage() {
  const [acaraList, setAcaraList] = useState<Acara[]>([])
  const [selectedAcara, setSelectedAcara] = useState<string>('')
  const [generusList, setGenerusList] = useState<Generus[]>([])
  const [activeTab, setActiveTab] = useState<'ada' | 'baru'>('ada')
  const [cameraError, setCameraError] = useState('')
  const [scanningImage, setScanningImage] = useState(false)
  const [requestingCamera, setRequestingCamera] = useState(false)
  const [isCameraActive, setIsCameraActive] = useState(false)

  // State Input Manual Data Ada
  const [selectedKelompokFilter, setSelectedKelompokFilter] = useState<string>('')
  const [selectedGenerusId, setSelectedGenerusId] = useState<string>('')

  // State Form Generus Baru
  const [namaBaru, setNamaBaru] = useState('')
  const [kelompokBaru, setKelompokBaru] = useState('GONJEN 1')
  const [jkBaru, setJkBaru] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki')
  const [kelasBaru, setKelasBaru] = useState('Pra Remaja')

  // State Toast Notification Floating (Popup)
  const [toast, setToast] = useState<{
    show: boolean
    text: string
    type: 'success' | 'error'
  }>({
    show: false,
    text: '',
    type: 'success',
  })

  // Ref penanda cegah pindaian berulang beruntun (Debounce)
  const isProcessing = useRef(false)
  const scannerRef = useRef<Html5Qrcode | null>(null)
  const startScannerRef = useRef<(() => Promise<void>) | null>(null)
  const processPresensiRef = useRef<((rawCode: string) => Promise<void>) | null>(null)

  useEffect(() => {
    const loadData = async () => {
      await Promise.all([fetchAcara(), fetchGenerus()])
    }

    loadData()
  }, [])

  // Fungsi Tampil Toast Notification Singkat
  const showToast = (text: string, type: 'success' | 'error') => {
    setToast({ show: true, text, type })
    setTimeout(() => {
      setToast({ show: false, text: '', type: 'success' })
    }, 3200)
  }

  // Scanner Kamera
  useEffect(() => {
    if (!selectedAcara) return

    let cancelled = false
    const scanner = new Html5Qrcode('reader')
    scannerRef.current = scanner

    const startScanner = async () => {
      try {
        const cameras = await Html5Qrcode.getCameras()
        if (cameras.length === 0) {
          throw new Error('Kamera tidak ditemukan pada perangkat ini.')
        }

        const camera =
          cameras.find((item) => /back|rear|environment/i.test(item.label)) || cameras[0]

        await scanner.start(
          camera.id,
          { fps: 10, qrbox: { width: 250, height: 250 } },
          async (decodedText) => {
            await processPresensiRef.current?.(decodedText)
          },
          () => {}
        )
        if (!cancelled) {
          setIsCameraActive(true)
        }
      } catch (error) {
        if (cancelled) return
        const message = error instanceof Error ? error.message : 'Akses kamera gagal.'
        setCameraError(
          `${message} Untuk development, gunakan http://localhost atau HTTPS. HTTP melalui alamat IP/LAN diblokir browser.`
        )
        setIsCameraActive(false)
      }
    }

    startScannerRef.current = startScanner

    return () => {
      cancelled = true
      const stopScanner = async () => {
        try {
          if (scanner.isScanning) await scanner.stop()
          await scanner.clear()
        } catch {
          // Scanner mungkin belum selesai diinisialisasi saat komponen dilepas.
        }
      }
      stopScanner()
      scannerRef.current = null
      startScannerRef.current = null
      setIsCameraActive(false)
    }
  }, [selectedAcara])

  async function fetchAcara() {
    const { data } = await supabase.from('acara').select('*').order('tanggal', { ascending: true })
    if (data && data.length > 0) {
      setAcaraList(data)

      const today = new Date().toISOString().split('T')[0]
      const validAcara = data.find((a) => a.tanggal >= today)
      if (validAcara) {
        setSelectedAcara(validAcara.id)
      } else {
        setSelectedAcara(data[0].id)
      }
    }
  }

  async function fetchGenerus() {
    const { data } = await supabase
      .from('generus')
      .select('*')
      .order('kelompok', { ascending: true })
      .order('nama', { ascending: true })
    if (data) setGenerusList(data)
  }

  const kelompokOptions = Array.from(new Set(generusList.map((g) => g.kelompok))).filter(Boolean)

  const filteredGenerusList = selectedKelompokFilter
    ? generusList.filter((g) => g.kelompok === selectedKelompokFilter)
    : generusList

  const resetForm = () => {
    setSelectedGenerusId('')
    setNamaBaru('')
    setKelompokBaru('GONJEN 1')
    setJkBaru('Laki-laki')
    setKelasBaru('Pra Remaja')
  }

  const getQrCandidates = (rawCode: string) => {
    const code = rawCode.replace(/[\u200B-\u200D\uFEFF]/g, '').trim()
    const compactCode = code.replace(/\s+/g, '')
    const candidates = new Set([code, compactCode, compactCode.toUpperCase()])

    try {
      const url = new URL(code)
      url.searchParams.forEach((value, key) => {
        if (['id', 'qr', 'qr_code', 'qr_code_id'].includes(key.toLowerCase())) {
          candidates.add(value.trim())
        }
      })
      candidates.add(url.pathname.split('/').filter(Boolean).pop() || '')
    } catch {
      try {
        const parsed = JSON.parse(code)
        ;['id', 'qr', 'qr_code', 'qr_code_id'].forEach((key) => {
          if (typeof parsed?.[key] === 'string') candidates.add(parsed[key].trim())
        })
      } catch {
        // Payload bukan URL atau JSON, gunakan teks mentah.
      }
    }

    return Array.from(candidates).filter(Boolean)
  }

  async function handleProcessPresensiByQR(rawCode: string) {
    if (isProcessing.current) return
    isProcessing.current = true

    if (!selectedAcara) {
      showToast('Pilih acara terlebih dahulu!', 'error')
      setTimeout(() => {
        isProcessing.current = false
      }, 2000)
      return
    }

    const candidates = getQrCandidates(rawCode)
    let gen: { id: string; nama: string } | null = null
    let lookupError: { message: string } | null = null

    for (const candidate of candidates) {
      const qrResult = await supabase
        .from('generus')
        .select('id, nama')
        .eq('qr_code_id', candidate)
        .maybeSingle()

      if (qrResult.error) lookupError = qrResult.error
      if (qrResult.data) {
        gen = qrResult.data
        break
      }

      if (
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          candidate
        )
      ) {
        const idResult = await supabase
          .from('generus')
          .select('id, nama')
          .eq('id', candidate)
          .maybeSingle()

        if (idResult.error) lookupError = idResult.error
        if (idResult.data) {
          gen = idResult.data
          break
        }
      }
    }

    if (!gen) {
      const manualPanitiaCandidates = candidates.filter((candidate) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          candidate
        )
      )

      for (const candidate of manualPanitiaCandidates) {
        const manualPanitiaResult = await supabase
          .from('acara_panitia')
          .select('nama_manual')
          .eq('id', candidate)
          .eq('acara_id', selectedAcara)
          .is('generus_id', null)
          .maybeSingle()

        if (manualPanitiaResult.data?.nama_manual) {
          showToast(
            'Panitia Non Generus tidak perlu scan. Data ini tidak masuk rekap.',
            'error'
          )
          setTimeout(() => {
            isProcessing.current = false
          }, 2500)
          return
        }
      }
    }

    if (lookupError || !gen) {
      showToast(`Kode QR (${candidates[0] || rawCode.trim()}) tidak ditemukan!`, 'error')
    } else {
      await submitPresensi(gen.id, gen.nama, 'QR Scan')
    }

    setTimeout(() => {
      isProcessing.current = false
    }, 2500)
  }

  processPresensiRef.current = handleProcessPresensiByQR

  const handleImageScan = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const imageFile = event.target.files?.[0]
    event.target.value = ''
    if (!imageFile || !scannerRef.current) return

    setScanningImage(true)
    setCameraError('')

    try {
      const scanner = scannerRef.current
      if (scanner.isScanning) await scanner.stop()
      const decodedText = await scanner.scanFile(imageFile, true)
      await handleProcessPresensiByQR(decodedText)
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'QR Code tidak ditemukan pada gambar.'
      setCameraError(`Gagal membaca gambar: ${message}`)
    } finally {
      setScanningImage(false)
      await startScannerRef.current?.()
    }
  }

  const requestCameraAccess = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser atau perangkat ini tidak mendukung akses kamera.')
      return
    }

    if (isCameraActive) {
      try {
        if (scannerRef.current?.isScanning) {
          await scannerRef.current.stop()
        }
        setIsCameraActive(false)
      } catch {
        // Tangani error saat menghentikan scanner
      }
      return
    }

    setRequestingCamera(true)
    setCameraError('')

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true })
      stream.getTracks().forEach((track) => track.stop())
      if (!scannerRef.current?.isScanning) {
        await startScannerRef.current?.()
      }
      setIsCameraActive(true)
    } catch (error) {
      const message =
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Buka pengaturan situs/browser lalu izinkan kamera.'
          : error instanceof Error
            ? error.message
            : 'Akses kamera gagal.'
      setCameraError(
        `${message} Untuk development, gunakan http://localhost atau HTTPS. HTTP melalui alamat IP/LAN diblokir browser.`
      )
      setIsCameraActive(false)
    } finally {
      setRequestingCamera(false)
    }
  }

  async function submitPresensi(
    generusId: string,
    nama: string,
    metode: 'QR Scan' | 'Manual Admin'
  ) {
    const { data: existing } = await supabase
      .from('presensi')
      .select('id')
      .eq('acara_id', selectedAcara)
      .eq('generus_id', generusId)
      .maybeSingle()

    if (existing) {
      showToast(`${nama} sudah tercatat hadir sebelumnya!`, 'error')
      resetForm()
      return
    }

    const { error } = await supabase.from('presensi').insert({
      generus_id: generusId,
      acara_id: selectedAcara,
      status: 'Hadir',
      metode: metode,
    })

    if (error) {
      showToast(`Gagal mencatat presensi: ${error.message}`, 'error')
    } else {
      showToast(`Berhasil! ${nama} tercatat Hadir (${metode}).`, 'success')
      resetForm()
    }
  }

  const handleManualAdaSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedAcara || !selectedGenerusId) return
    const gen = generusList.find((g) => g.id === selectedGenerusId)
    if (gen) await submitPresensi(gen.id, gen.nama, 'Manual Admin')
  }

  const handleManualBaruSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedAcara) return

    const generatedQr = `GEN-${Math.floor(1000 + Math.random() * 9000)}`

    const { data: newGen, error } = await supabase
      .from('generus')
      .insert({
        nama: namaBaru,
        kelompok: kelompokBaru,
        jenis_kelamin: jkBaru,
        kelas: kelasBaru,
        qr_code_id: generatedQr,
      })
      .select()
      .single()

    if (error || !newGen) {
      showToast('Gagal menambah generus baru.', 'error')
      return
    }

    await fetchGenerus()
    await submitPresensi(newGen.id, newGen.nama, 'Manual Admin')
  }

  const today = new Date().toISOString().split('T')[0]
  const activeAcaraObj = acaraList.find((a) => a.id === selectedAcara)

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col">
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 relative">
        {/* Toast Popup Notification Floating */}
        {toast.show && (
          <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 w-11/12 max-w-md transition-all duration-300">
            <div
              className={`p-4 rounded-2xl shadow-2xl border flex items-center justify-between gap-3 text-white backdrop-blur-md ${
                toast.type === 'success'
                  ? 'bg-emerald-600/95 border-emerald-400/40'
                  : 'bg-rose-600/95 border-rose-400/40'
              }`}
            >
              <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold">
                {toast.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 shrink-0" />
                )}
                <span>{toast.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast({ ...toast, show: false })}
                className="p-1 hover:bg-white/20 rounded-lg transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Bagian Pilihan & Info Acara Aktif */}
        <section className="bg-[#0f172a] p-5 sm:p-6 rounded-2xl shadow-xl shadow-black/25 border border-slate-800/80">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="flex-1">
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-200 mb-2">
                <Calendar className="w-4 h-4 text-emerald-400" />
                Acara Presensi Aktif
              </label>
              <select
                value={selectedAcara}
                onChange={(e) => setSelectedAcara(e.target.value)}
                className="w-full p-3 border border-slate-700/80 rounded-xl bg-[#090d16] text-slate-100 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 font-medium text-sm outline-none transition"
              >
                <option value="">-- Pilih Acara Aktif --</option>
                {acaraList.map((a) => {
                  const isPast = a.tanggal < today
                  return (
                    <option
                      key={a.id}
                      value={a.id}
                      disabled={isPast}
                      className={
                        isPast ? 'text-slate-500 bg-slate-900' : 'bg-[#090d16] text-slate-100'
                      }
                    >
                      {a.nama_acara} - {a.tanggal} ({a.lokasi}) {isPast ? '(Sudah Lewat)' : ''}
                    </option>
                  )
                })}
              </select>
            </div>

            {activeAcaraObj && (
              <div className="lg:max-w-xs w-full rounded-xl bg-[#090d16] border border-slate-800/90 px-4 py-3 flex flex-col justify-center">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Sedang Berlangsung</span>
                </div>
                <p className="text-sm font-bold text-white truncate mt-1">
                  {activeAcaraObj.nama_acara}
                </p>
                <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-500" />
                    {activeAcaraObj.tanggal}
                  </span>
                  <span className="flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 text-slate-500" />
                    {activeAcaraObj.lokasi}
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Layout Grid 2 Kolom: Scan QR & Input Manual */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Panel Scan QR */}
          <section className="lg:col-span-6 bg-[#0f172a] p-6 rounded-2xl shadow-xl shadow-black/25 border border-slate-800/80 flex flex-col">
            <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-800/80">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                  <ScanLine className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
                    Pindai QR Generus
                  </h2>
                  <p className="text-xs text-slate-400">
                    Arahkan QR ke kamera atau pilih file gambar QR
                  </p>
                </div>
              </div>

              {selectedAcara && (
                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0 ${
                    isCameraActive
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : 'bg-slate-800/80 text-slate-400 border-slate-700'
                  }`}
                >
                  {isCameraActive ? 'Kamera Aktif' : 'Siap Scan'}
                </span>
              )}
            </div>

            {!selectedAcara ? (
              <div className="min-h-[260px] rounded-xl bg-[#090d16] border border-dashed border-slate-800 flex flex-col items-center justify-center text-slate-400 text-center text-sm p-6">
                <QrCode className="w-10 h-10 text-slate-600 mb-3" />
                <p className="font-medium text-slate-300">Belum ada acara dipilih</p>
                <p className="text-xs text-slate-500 mt-1">
                  Pilih acara presensi terlebih dahulu untuk mengaktifkan pemindai QR.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl overflow-hidden bg-[#090d16] border border-slate-800 min-h-[230px] flex items-center justify-center">
                  <div id="reader" className="w-full" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={requestCameraAccess}
                    disabled={requestingCamera || scanningImage}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 ${
                      isCameraActive
                        ? 'bg-rose-600 hover:bg-rose-500 shadow-lg shadow-rose-950/40'
                        : 'bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-950/40'
                    }`}
                  >
                    {isCameraActive ? (
                      <Square className="h-4 w-4" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                    {requestingCamera
                      ? 'Mengakses...'
                      : isCameraActive
                        ? 'Matikan Kamera'
                        : 'Aktifkan Kamera'}
                  </button>

                  <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-[#090d16] px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-300">
                    <ImageIcon className="h-4 w-4 text-emerald-400" />
                    {scanningImage ? 'Memproses...' : 'Unggah Gambar QR'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageScan}
                      disabled={scanningImage}
                      className="sr-only"
                    />
                  </label>
                </div>

                {cameraError && (
                  <p className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-xs text-rose-300 leading-relaxed">
                    {cameraError}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Panel Input Manual */}
          <section className="lg:col-span-6 bg-[#0f172a] p-6 rounded-2xl shadow-xl shadow-black/25 border border-slate-800/80">
            <div className="flex items-center gap-3 pb-4 mb-5 border-b border-slate-800/80">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
                  Input Presensi Manual
                </h2>
                <p className="text-xs text-slate-400">
                  Pilih generus terdaftar atau tambahkan peserta baru
                </p>
              </div>
            </div>

            {/* Mode Input */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#090d16] border border-slate-800 mb-6 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setActiveTab('ada')}
                className={`py-2.5 px-3 font-medium rounded-lg flex items-center justify-center gap-2 transition ${
                  activeTab === 'ada'
                    ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserCheck className="w-4 h-4" /> Data Terdaftar
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('baru')}
                className={`py-2.5 px-3 font-medium rounded-lg flex items-center justify-center gap-2 transition ${
                  activeTab === 'baru'
                    ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-4 h-4" /> Generus Baru
              </button>
            </div>

            {/* Mode 1: Data Terdaftar */}
            {activeTab === 'ada' && (
              <form onSubmit={handleManualAdaSubmit} className="space-y-4">
                <div>
                  <label className="flex items-center gap-1.5 text-sm font-medium mb-1.5 text-slate-300">
                    <Filter className="w-3.5 h-3.5 text-emerald-400" /> Kelompok
                  </label>
                  <select
                    value={selectedKelompokFilter}
                    onChange={(e) => {
                      setSelectedKelompokFilter(e.target.value)
                      setSelectedGenerusId('')
                    }}
                    className="w-full p-3 border border-slate-700/80 rounded-xl text-xs sm:text-sm bg-[#090d16] text-slate-100 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition"
                    disabled={!selectedAcara}
                  >
                    <option value="">-- Semua Kelompok --</option>
                    {kelompokOptions.map((kel) => (
                      <option key={kel} value={kel}>
                        {kel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1.5 text-slate-300">
                    Nama Generus
                  </label>
                  <select
                    value={selectedGenerusId}
                    onChange={(e) => setSelectedGenerusId(e.target.value)}
                    className="w-full p-3 border border-slate-700/80 rounded-xl text-xs sm:text-sm bg-[#090d16] text-slate-100 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition"
                    disabled={!selectedAcara}
                  >
                    <option value="">-- Pilih Nama Generus --</option>
                    {filteredGenerusList.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.nama} {g.kelompok ? `(${g.kelompok})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={!selectedAcara || !selectedGenerusId}
                  className="w-full py-3 bg-emerald-600 text-white rounded-xl font-semibold hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-xs sm:text-sm transition shadow-lg shadow-emerald-950/40 disabled:shadow-none"
                >
                  Catat Kehadiran
                </button>
              </form>
            )}

            {/* Mode 2: Generus Baru */}
            {activeTab === 'baru' && (
              <form onSubmit={handleManualBaruSubmit} className="space-y-3.5 text-xs sm:text-sm">
                <div>
                  <label className="block font-medium text-slate-300 mb-1.5">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Ahmad Fauzi"
                    value={namaBaru}
                    onChange={(e) => setNamaBaru(e.target.value)}
                    required
                    className="w-full p-3 border border-slate-700/80 rounded-xl bg-[#090d16] text-slate-100 placeholder:text-slate-500 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-300 mb-1.5">Kelompok</label>
                    <select
                      value={kelompokBaru}
                      onChange={(e) => setKelompokBaru(e.target.value)}
                      className="w-full p-3 border border-slate-700/80 rounded-xl outline-none bg-[#090d16] text-slate-100 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                    >
                      <option value="GONJEN 1">GONJEN 1</option>
                      <option value="GONJEN 2">GONJEN 2</option>
                      <option value="KEMBARAN">KEMBARAN</option>
                      <option value="SEMBUNG">SEMBUNG</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-300 mb-1.5">
                      Jenis Kelamin
                    </label>
                    <select
                      value={jkBaru}
                      onChange={(e) =>
                        setJkBaru(e.target.value as 'Laki-laki' | 'Perempuan')
                      }
                      className="w-full p-3 border border-slate-700/80 rounded-xl outline-none bg-[#090d16] text-slate-100 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                    >
                      <option value="Laki-laki">Laki-laki</option>
                      <option value="Perempuan">Perempuan</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-300 mb-1.5">Kelas / Usia</label>
                  <select
                    value={kelasBaru}
                    onChange={(e) => setKelasBaru(e.target.value)}
                    className="w-full p-3 border border-slate-700/80 rounded-xl outline-none bg-[#090d16] text-slate-100 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                  >
                    <option value="Pra Remaja">Pra Remaja</option>
                    <option value="Remaja">Remaja</option>
                    <option value="Pra Nikah">Pra Nikah</option>
                    <option value="Mandiri">Mandiri</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={!selectedAcara}
                  className="w-full py-3 bg-emerald-600 text-white rounded-xl font-semibold hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 transition mt-2 shadow-lg shadow-emerald-950/40 disabled:shadow-none"
                >
                  Daftarkan & Catat Hadir
                </button>
              </form>
            )}
          </section>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-slate-800/60 py-4 text-center text-xs text-slate-500">
        Panel Admin • Generus Tamantirto 2026
      </footer>
    </div>
  )
}
