'use client'

import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Html5Qrcode } from 'html5-qrcode'
import {
  Camera,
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
  Search,
  Clock,
  Users,
} from 'lucide-react'

const LAINNYA_VALUE = '__LAINNYA__'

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
  status_sambung?: 'Mukim' | 'Sambang'
  qr_code_id?: string
}

interface PresensiItem {
  id: string
  generus_id: string
  acara_id: string
  status: string
  metode: 'QR Scan' | 'Manual Admin'
  created_at?: string
  generus?: {
    nama: string
    kelompok: string
  } | null
}

export default function AdminScanPage() {
  const supabase = useMemo(() => createClient(), [])

  const [acaraList, setAcaraList] = useState<Acara[]>([])
  const [selectedAcara, setSelectedAcara] = useState<string>('')
  const [generusList, setGenerusList] = useState<Generus[]>([])
  const [presensiAcara, setPresensiAcara] = useState<PresensiItem[]>([])
  const [cameraError, setCameraError] = useState('')
  const [scanningImage, setScanningImage] = useState(false)
  const [requestingCamera, setRequestingCamera] = useState(false)
  const [isCameraActive, setIsCameraActive] = useState(false)
  const [submittingManual, setSubmittingManual] = useState(false)

  // State Input Manual Terpadu
  const [selectedKelompokFilter, setSelectedKelompokFilter] = useState<string>('')
  const [searchNama, setSearchNama] = useState<string>('')
  const [selectedGenerusId, setSelectedGenerusId] = useState<string>('')

  // State Form Generus Baru (muncul saat memilih "Lainnya")
  const [namaBaru, setNamaBaru] = useState('')
  const [kelompokBaru, setKelompokBaru] = useState('GONJEN 1')
  const [jkBaru, setJkBaru] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki')
  const [kelasBaru, setKelasBaru] = useState('Pra Remaja')
  const [statusSambungBaru, setStatusSambungBaru] = useState<'Mukim' | 'Sambang'>('Mukim')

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

  const isLainnyaSelected = selectedGenerusId === LAINNYA_VALUE

  const showToast = useCallback((text: string, type: 'success' | 'error') => {
    setToast({ show: true, text, type })
    setTimeout(() => {
      setToast({ show: false, text: '', type: 'success' })
    }, 3200)
  }, [])

  const fetchAcara = useCallback(async () => {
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
  }, [supabase])

  const fetchGenerus = useCallback(async () => {
    const { data } = await supabase
      .from('generus')
      .select('*')
      .order('kelompok', { ascending: true })
      .order('nama', { ascending: true })
    if (data) setGenerusList(data)
  }, [supabase])

  const fetchPresensiAcara = useCallback(
    async (acaraId: string) => {
      const { data } = await supabase
        .from('presensi')
        .select('id, generus_id, acara_id, status, metode, created_at, generus(nama, kelompok)')
        .eq('acara_id', acaraId)
        .order('created_at', { ascending: false })

      if (data) {
        setPresensiAcara(data as unknown as PresensiItem[])
      }
    },
    [supabase]
  )

  useEffect(() => {
    void Promise.all([fetchAcara(), fetchGenerus()])
  }, [fetchAcara, fetchGenerus])

  useEffect(() => {
    if (selectedAcara) {
      void fetchPresensiAcara(selectedAcara)
    } else {
      setPresensiAcara([])
    }
  }, [selectedAcara, fetchPresensiAcara])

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
      void stopScanner()
      scannerRef.current = null
      startScannerRef.current = null
      setIsCameraActive(false)
    }
  }, [selectedAcara])

  const kelompokOptions = useMemo(
    () => Array.from(new Set(generusList.map((g) => g.kelompok))).filter(Boolean),
    [generusList]
  )

  const filteredGenerusList = useMemo(() => {
    return generusList.filter((g) => {
      const matchKelompok = !selectedKelompokFilter || g.kelompok === selectedKelompokFilter
      const matchNama =
        !searchNama.trim() || g.nama.toLowerCase().includes(searchNama.trim().toLowerCase())
      return matchKelompok && matchNama
    })
  }, [generusList, selectedKelompokFilter, searchNama])

  const statsPresensi = useMemo(() => {
    const total = presensiAcara.length
    const qrCount = presensiAcara.filter((p) => p.metode === 'QR Scan').length
    const manualCount = presensiAcara.filter((p) => p.metode === 'Manual Admin').length
    return { total, qrCount, manualCount }
  }, [presensiAcara])

  const recentCheckIns = useMemo(() => presensiAcara.slice(0, 5), [presensiAcara])

  const resetForm = () => {
    setSelectedGenerusId('')
    setSearchNama('')
    setNamaBaru('')
    setKelompokBaru(selectedKelompokFilter || 'GONJEN 1')
    setJkBaru('Laki-laki')
    setKelasBaru('Pra Remaja')
    setStatusSambungBaru('Mukim')
  }

  const handleSelectGenerusChange = (value: string) => {
    setSelectedGenerusId(value)
    if (value === LAINNYA_VALUE) {
      setKelompokBaru(selectedKelompokFilter || 'GONJEN 1')
      if (searchNama.trim() && !namaBaru) {
        setNamaBaru(searchNama.trim())
      }
    }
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

  const submitPresensi = useCallback(
    async (generusId: string, nama: string, metode: 'QR Scan' | 'Manual Admin') => {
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
        await fetchPresensiAcara(selectedAcara)
      }
    },
    [supabase, selectedAcara, showToast, fetchPresensiAcara]
  )

  const handleProcessPresensiByQR = useCallback(
    async (rawCode: string) => {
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
    },
    [supabase, selectedAcara, showToast, submitPresensi]
  )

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

  // Submit Manual Satu Alur (Data Terdaftar atau "Lainnya" Generus Baru)
  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedAcara || !selectedGenerusId || submittingManual) return

    setSubmittingManual(true)
    try {
      if (isLainnyaSelected) {
        const trimmedNama = namaBaru.trim()
        if (!trimmedNama) {
          showToast('Isi nama lengkap generus terlebih dahulu.', 'error')
          return
        }

        const duplicate = generusList.find(
          (g) =>
            g.nama.trim().toLowerCase() === trimmedNama.toLowerCase() &&
            g.kelompok.trim().toLowerCase() === kelompokBaru.trim().toLowerCase()
        )

        if (duplicate) {
          showToast(
            `${duplicate.nama} sudah terdaftar di ${duplicate.kelompok}. Pilih langsung dari daftar nama.`,
            'error'
          )
          setSelectedGenerusId(duplicate.id)
          return
        }

        const generatedQr = `GEN-${Math.floor(1000 + Math.random() * 9000)}`

        const { data: newGen, error } = await supabase
          .from('generus')
          .insert({
            nama: trimmedNama,
            kelompok: kelompokBaru,
            jenis_kelamin: jkBaru,
            kelas: kelasBaru,
            status_sambung: statusSambungBaru,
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
      } else {
        const gen = generusList.find((g) => g.id === selectedGenerusId)
        if (gen) {
          await submitPresensi(gen.id, gen.nama, 'Manual Admin')
        }
      }
    } finally {
      setSubmittingManual(false)
    }
  }

  const today = new Date().toISOString().split('T')[0]
  const activeAcaraObj = acaraList.find((a) => a.id === selectedAcara)
  const canSubmitManual =
    Boolean(selectedAcara) &&
    Boolean(selectedGenerusId) &&
    (!isLainnyaSelected || Boolean(namaBaru.trim())) &&
    !submittingManual

  return (
    <div className="min-h-full w-full max-w-none bg-gradient-to-b from-[#F0F9FF] via-[#F4FAFD] to-[#ECFDF5]/60 text-[#0F172A] flex flex-col justify-between">
      <div className="flex-1 w-full max-w-none px-4 sm:px-6 lg:px-8 py-5 space-y-5 relative flex flex-col">
        {/* Toast Popup Notification Floating */}
        {toast.show && (
          <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 w-11/12 max-w-md transition-all duration-300">
            <div
              className={`p-4 rounded-2xl shadow-xl border flex items-center justify-between gap-3 text-white ${
                toast.type === 'success'
                  ? 'bg-[#059669] border-emerald-300/60 shadow-emerald-900/15'
                  : 'bg-rose-600 border-rose-300/60 shadow-rose-900/15'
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
                className="p-1 hover:bg-white/20 rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Bagian Pilihan & Info Acara Aktif */}
        <section className="bg-white p-5 rounded-2xl shadow-sm shadow-sky-900/5 border border-[#BAE6FD] space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-7">
              <label className="flex items-center gap-2 text-sm font-semibold text-[#0F172A] mb-2">
                <Calendar className="w-4 h-4 text-[#059669]" />
                Acara Presensi Aktif
              </label>
              <select
                value={selectedAcara}
                onChange={(e) => setSelectedAcara(e.target.value)}
                className="w-full p-3 border border-[#BAE6FD] rounded-xl bg-[#F0F9FF]/70 text-[#0F172A] focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 font-medium text-sm outline-none transition"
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
                        isPast ? 'text-slate-400 bg-slate-100' : 'bg-white text-[#0F172A]'
                      }
                    >
                      {a.nama_acara} - {a.tanggal} ({a.lokasi}) {isPast ? '(Sudah Lewat)' : ''}
                    </option>
                  )
                })}
              </select>
            </div>

            {activeAcaraObj && (
              <div className="lg:col-span-5 w-full rounded-xl bg-[#ECFDF5] border border-emerald-200 px-4 py-3 flex flex-col justify-center">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#047857]">
                  <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                  <span>Sedang Berlangsung</span>
                </div>
                <p className="text-sm font-bold text-[#0F172A] truncate mt-1">
                  {activeAcaraObj.nama_acara}
                </p>
                <div className="flex items-center gap-3 text-[11px] text-[#475569] mt-1">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-[#059669]" />
                    {activeAcaraObj.tanggal}
                  </span>
                  <span className="flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 text-[#059669]" />
                    {activeAcaraObj.lokasi}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Ringkasan Statistik Kehadiran Acara Aktif */}
          {selectedAcara && (
            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-sky-100">
              <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD]/80 px-3.5 py-2.5">
                <p className="text-[11px] text-[#475569] flex items-center gap-1.5 font-medium">
                  <Users className="w-3.5 h-3.5 text-[#0284C7]" />
                  Total Hadir
                </p>
                <p className="text-lg sm:text-xl font-bold text-[#0F172A] mt-0.5">
                  {statsPresensi.total}
                </p>
              </div>
              <div className="rounded-xl bg-[#ECFDF5] border border-emerald-200 px-3.5 py-2.5">
                <p className="text-[11px] text-[#047857] font-medium">Via QR Scan</p>
                <p className="text-lg sm:text-xl font-bold text-[#059669] mt-0.5">
                  {statsPresensi.qrCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD]/80 px-3.5 py-2.5">
                <p className="text-[11px] text-[#475569] font-medium">Via Manual</p>
                <p className="text-lg sm:text-xl font-bold text-[#1E293B] mt-0.5">
                  {statsPresensi.manualCount}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Layout Grid 2 Kolom: Scan QR & Input Manual Terpadu */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Panel Scan QR */}
          <section className="lg:col-span-6 h-full bg-white p-5 sm:p-6 rounded-2xl shadow-sm shadow-sky-900/5 border border-[#BAE6FD] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-sky-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] border border-emerald-200 flex items-center justify-center text-[#059669] shrink-0">
                    <ScanLine className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-[#0F172A] leading-snug">
                      Pindai QR Generus
                    </h2>
                    <p className="text-xs text-[#475569]">
                      Arahkan QR ke kamera atau pilih file gambar QR
                    </p>
                  </div>
                </div>

                {selectedAcara && (
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0 ${
                      isCameraActive
                        ? 'bg-[#ECFDF5] text-[#047857] border-emerald-300'
                        : 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]'
                    }`}
                  >
                    {isCameraActive ? 'Kamera Aktif' : 'Siap Scan'}
                  </span>
                )}
              </div>

              {!selectedAcara ? (
                <div className="min-h-[210px] rounded-xl bg-[#F0F9FF]/70 border border-dashed border-[#BAE6FD] flex flex-col items-center justify-center text-[#475569] text-center text-sm p-6">
                  <QrCode className="w-10 h-10 text-sky-400 mb-3" />
                  <p className="font-semibold text-[#0F172A]">Belum ada acara dipilih</p>
                  <p className="text-xs text-[#64748B] mt-1">
                    Pilih acara presensi terlebih dahulu untuk mengaktifkan pemindai QR.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl overflow-hidden bg-[#F0F9FF] border border-[#BAE6FD] min-h-[190px] flex items-center justify-center relative">
                  <div id="reader" className="w-full" />
                  {!isCameraActive && !scanningImage && (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                      <QrCode className="w-8 h-8 text-[#0284C7]/70 mb-1.5" />
                      <p className="text-xs font-semibold text-[#0F172A]">
                        Kamera belum diaktifkan
                      </p>
                      <p className="text-[11px] text-[#475569] mt-0.5">
                        Klik tombol Aktifkan Kamera atau unggah file gambar QR di bawah
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {selectedAcara && (
              <div className="space-y-3 pt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={requestCameraAccess}
                    disabled={requestingCamera || scanningImage}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 cursor-pointer ${
                      isCameraActive
                        ? 'bg-rose-600 hover:bg-rose-700 shadow-sm shadow-rose-900/10'
                        : 'bg-[#059669] hover:bg-[#047857] shadow-sm shadow-emerald-900/10'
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

                  <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-3 text-sm font-semibold text-[#0F172A] transition hover:border-emerald-300 hover:bg-[#ECFDF5] hover:text-[#047857]">
                    <ImageIcon className="h-4 w-4 text-[#059669]" />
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
                  <p className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 leading-relaxed">
                    {cameraError}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* Panel Input Manual Terpadu */}
          <section className="lg:col-span-6 h-full bg-white p-5 sm:p-6 rounded-2xl shadow-sm shadow-sky-900/5 border border-[#BAE6FD] flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 pb-4 mb-4 border-b border-sky-100">
                <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] border border-emerald-200 flex items-center justify-center text-[#059669] shrink-0">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#0F172A] leading-snug">
                    Input Presensi Manual
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Pilih generus terdaftar, atau pilih Lainnya jika belum terdaftar
                  </p>
                </div>
              </div>

              <form
                id="manual-presensi-form"
                onSubmit={handleManualSubmit}
                className="space-y-3.5 text-xs sm:text-sm"
              >
                {/* Filter Kelompok */}
                <div>
                  <label className="flex items-center gap-1.5 text-sm font-medium mb-1.5 text-[#1E293B]">
                    <Filter className="w-3.5 h-3.5 text-[#059669]" /> Kelompok
                  </label>
                  <select
                    value={selectedKelompokFilter}
                    onChange={(e) => {
                      const nextKelompok = e.target.value
                      setSelectedKelompokFilter(nextKelompok)
                      if (!isLainnyaSelected) {
                        setSelectedGenerusId('')
                      }
                      if (nextKelompok) {
                        setKelompokBaru(nextKelompok)
                      }
                    }}
                    className="w-full p-2.5 border border-[#BAE6FD] rounded-xl bg-[#F0F9FF]/70 text-[#0F172A] focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 outline-none transition"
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

                {/* Cari & Pilih Nama Generus / Lainnya */}
                <div>
                  <label className="flex items-center gap-1.5 text-sm font-medium mb-1.5 text-[#1E293B]">
                    <Search className="w-3.5 h-3.5 text-[#059669]" /> Nama Generus
                  </label>
                  <input
                    type="text"
                    placeholder="Ketik nama untuk menyaring daftar..."
                    value={searchNama}
                    onChange={(e) => {
                      setSearchNama(e.target.value)
                      if (!isLainnyaSelected) {
                        setSelectedGenerusId('')
                      }
                    }}
                    disabled={!selectedAcara}
                    className="w-full mb-2 p-2.5 border border-[#BAE6FD] rounded-xl bg-[#F0F9FF]/70 text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 outline-none transition"
                  />

                  <select
                    value={selectedGenerusId}
                    onChange={(e) => handleSelectGenerusChange(e.target.value)}
                    className="w-full p-2.5 border border-[#BAE6FD] rounded-xl bg-[#F0F9FF]/70 text-[#0F172A] focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 outline-none transition"
                    disabled={!selectedAcara}
                  >
                    <option value="">
                      -- Pilih Nama Generus ({filteredGenerusList.length} cocok) --
                    </option>
                    {filteredGenerusList.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.nama} {g.kelompok ? `(${g.kelompok})` : ''}
                      </option>
                    ))}
                    <option value={LAINNYA_VALUE}>
                      + Lainnya (Belum Terdaftar / Input Generus Baru)
                    </option>
                  </select>
                </div>

                {/* Field Tambahan Otomatis Muncul Jika Memilih "Lainnya" */}
                {isLainnyaSelected && (
                  <div className="rounded-xl bg-[#ECFDF5]/70 border border-emerald-300 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#047857]">
                      <UserPlus className="w-4 h-4 shrink-0" />
                      <span>Data Generus Baru (Otomatis Tersimpan &amp; Tercatat Hadir)</span>
                    </div>

                    <div>
                      <label className="block font-medium text-[#1E293B] mb-1">
                        Nama Lengkap
                      </label>
                      <input
                        type="text"
                        placeholder="Masukkan nama lengkap generus baru"
                        value={namaBaru}
                        onChange={(e) => setNamaBaru(e.target.value)}
                        required={isLainnyaSelected}
                        className="w-full p-2.5 border border-[#BAE6FD] rounded-xl bg-white text-[#0F172A] placeholder:text-[#64748B] outline-none focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 transition"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium text-[#1E293B] mb-1">Kelompok</label>
                        <select
                          value={kelompokBaru}
                          onChange={(e) => setKelompokBaru(e.target.value)}
                          className="w-full p-2.5 border border-[#BAE6FD] rounded-xl outline-none bg-white text-[#0F172A] focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 transition"
                        >
                          <option value="GONJEN 1">GONJEN 1</option>
                          <option value="GONJEN 2">GONJEN 2</option>
                          <option value="KEMBARAN">KEMBARAN</option>
                          <option value="SEMBUNG">SEMBUNG</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-medium text-[#1E293B] mb-1">
                          Jenis Kelamin
                        </label>
                        <select
                          value={jkBaru}
                          onChange={(e) =>
                            setJkBaru(e.target.value as 'Laki-laki' | 'Perempuan')
                          }
                          className="w-full p-2.5 border border-[#BAE6FD] rounded-xl outline-none bg-white text-[#0F172A] focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 transition"
                        >
                          <option value="Laki-laki">Laki-laki</option>
                          <option value="Perempuan">Perempuan</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium text-[#1E293B] mb-1">
                          Kelas / Usia
                        </label>
                        <select
                          value={kelasBaru}
                          onChange={(e) => setKelasBaru(e.target.value)}
                          className="w-full p-2.5 border border-[#BAE6FD] rounded-xl outline-none bg-white text-[#0F172A] focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 transition"
                        >
                          <option value="Caberawit">Caberawit</option>
                          <option value="Pra Remaja">Pra Remaja</option>
                          <option value="Remaja">Remaja</option>
                          <option value="Pra Nikah">Pra Nikah</option>
                          <option value="Mandiri">Mandiri</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-medium text-[#1E293B] mb-1">
                          Status Sambung
                        </label>
                        <select
                          value={statusSambungBaru}
                          onChange={(e) =>
                            setStatusSambungBaru(e.target.value as 'Mukim' | 'Sambang')
                          }
                          className="w-full p-2.5 border border-[#BAE6FD] rounded-xl outline-none bg-white text-[#0F172A] focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 transition"
                        >
                          <option value="Mukim">Mukim</option>
                          <option value="Sambang">Sambang</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </form>
            </div>

            <div className="pt-4">
              <button
                type="submit"
                form="manual-presensi-form"
                disabled={!canSubmitManual}
                className="w-full py-3 bg-[#059669] text-white rounded-xl font-semibold hover:bg-[#047857] disabled:bg-slate-200 disabled:text-slate-400 text-xs sm:text-sm transition shadow-sm shadow-emerald-900/10 disabled:shadow-none cursor-pointer"
              >
                {submittingManual
                  ? 'Menyimpan...'
                  : isLainnyaSelected
                    ? 'Simpan Generus & Catat Hadir'
                    : 'Catat Kehadiran'}
              </button>
            </div>
          </section>
        </div>

        {/* Log Presensi Terakhir */}
        {selectedAcara && (
          <section className="bg-white p-5 rounded-2xl shadow-sm shadow-sky-900/5 border border-[#BAE6FD] flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-3 mb-3.5">
                <div className="flex items-center gap-2.5">
                  <Clock className="w-4 h-4 text-[#059669]" />
                  <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
                    Kehadiran Terbaru Tercatat
                  </h3>
                </div>
                <span className="text-xs text-[#475569]">Menampilkan 5 data terakhir</span>
              </div>

              {recentCheckIns.length === 0 ? (
                <p className="text-xs sm:text-sm text-[#475569] bg-[#F0F9FF]/70 border border-[#BAE6FD]/80 rounded-xl p-4 text-center">
                  Belum ada kehadiran tercatat untuk acara ini.
                </p>
              ) : (
                <div className="divide-y divide-sky-100 rounded-xl bg-[#F0F9FF]/50 border border-[#BAE6FD] overflow-hidden">
                  {recentCheckIns.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm bg-white/80"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0F172A] truncate">
                          {item.generus?.nama || 'Generus'}
                        </p>
                        <p className="text-[11px] text-[#475569]">
                          {item.generus?.kelompok || '-'}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border shrink-0 ${
                          item.metode === 'QR Scan'
                            ? 'bg-[#ECFDF5] text-[#047857] border-emerald-300'
                            : 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]'
                        }`}
                      >
                        {item.metode}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
