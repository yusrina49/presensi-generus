'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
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

const supabase = createClient()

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

  useEffect(() => {
    const loadData = async () => {
      await Promise.all([fetchAcara(), fetchGenerus()])
    }

    loadData()
  }, [])

  useEffect(() => {
    if (selectedAcara) {
      fetchPresensiAcara(selectedAcara)
    } else {
      setPresensiAcara([])
    }
  }, [selectedAcara])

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

  async function fetchPresensiAcara(acaraId: string) {
    const { data } = await supabase
      .from('presensi')
      .select('id, generus_id, acara_id, status, metode, created_at, generus(nama, kelompok)')
      .eq('acara_id', acaraId)
      .order('created_at', { ascending: false })

    if (data) {
      setPresensiAcara(data as unknown as PresensiItem[])
    }
  }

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
      await fetchPresensiAcara(selectedAcara)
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
    Boolean(selectedGenerus
