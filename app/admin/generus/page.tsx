'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import * as XLSX from 'xlsx'
import {
  Users,
  Search,
  Plus,
  Upload,
  Edit,
  Trash2,
  X,
  Check,
  FileSpreadsheet,
  Filter,
  Download,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  UserCheck,
} from 'lucide-react'

interface Generus {
  id?: string
  nama: string
  kelompok: string
  jenis_kelamin: string
  kelas?: string
  status_sambung?: 'Mukim' | 'Sambang'
  qr_code?: string
  qr_code_id?: string
  created_at?: string
}

const KELOMPOK_ORDER = ['GONJEN 1', 'GONJEN 2', 'KEMBARAN', 'SEMBUNG']
const KELOMPOK_OPTIONS = ['GONJEN 1', 'GONJEN 2', 'KEMBARAN', 'SEMBUNG']
const KELAS_OPTIONS = ['Caberawit', 'Pra Remaja', 'Remaja', 'Pra Nikah', 'Mandiri']
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

const normalizeExcelKey = (key: unknown) =>
  String(key ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

const toExcelText = (value: unknown, fallback = '') => {
  if (value === null || value === undefined) return fallback
  return String(value)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const normalizeJenisKelamin = (value: unknown): 'Laki-laki' | 'Perempuan' => {
  const normalized = toExcelText(value).toLowerCase()
  if (/^(p|pr|perempuan|wanita|female|f)$/.test(normalized)) return 'Perempuan'
  return 'Laki-laki'
}

const normalizeStatusSambung = (value: unknown): 'Mukim' | 'Sambang' => {
  const normalized = toExcelText(value).toLowerCase()
  if (/^sambang$/.test(normalized)) return 'Sambang'
  return 'Mukim'
}

const makeDuplicateKey = (nama: string, kelompok: string) =>
  `${toExcelText(nama).toLowerCase()}||${toExcelText(kelompok).toUpperCase()}`

const generateQrCode = () =>
  `GEN-${Math.floor(1000 + Math.random() * 9000)}-${Math.random().toString(36).substring(2, 4).toUpperCase()}`

const sortGenerus = (data: Generus[]) => {
  return [...data].sort((a, b) => {
    const kelA = (a.kelompok || '').trim().toUpperCase()
    const kelB = (b.kelompok || '').trim().toUpperCase()
    const orderA = KELOMPOK_ORDER.indexOf(kelA)
    const orderB = KELOMPOK_ORDER.indexOf(kelB)

    if (orderA !== -1 && orderB !== -1) {
      if (orderA !== orderB) return orderA - orderB
    } else if (orderA !== -1) {
      return -1
    } else if (orderB !== -1) {
      return 1
    } else {
      const kelCompare = kelA.localeCompare(kelB)
      if (kelCompare !== 0) return kelCompare
    }

    return (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' })
  })
}

export default function AdminGenerusPage() {
  const supabase = useMemo(() => createClient(), [])

  const [generusList, setGenerusList] = useState<Generus[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedKelompok, setSelectedKelompok] = useState('Semua Kelompok')
  const [selectedJenisKelamin, setSelectedJenisKelamin] = useState('Semua Gender')
  const [selectedKelasChip, setSelectedKelasChip] = useState<string>('')

  // Seleksi banyak data untuk hapus massal
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [deletingBulk, setDeletingBulk] = useState(false)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [savingManual, setSavingManual] = useState(false)
  const [editingData, setEditingData] = useState<Generus | null>(null)
  const [formData, setFormData] = useState<Generus>({
    nama: '',
    kelompok: 'GONJEN 1',
    jenis_kelamin: 'Laki-laki',
    kelas: 'Pra Remaja',
    status_sambung: 'Mukim',
  })

  const [importFile, setImportFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)

  const [toast, setToast] = useState<{
    show: boolean
    text: string
    type: 'success' | 'error'
  }>({
    show: false,
    text: '',
    type: 'success',
  })

  const showToast = useCallback((text: string, type: 'success' | 'error') => {
    setToast({ show: true, text, type })
    setTimeout(() => {
      setToast({ show: false, text: '', type: 'success' })
    }, 3600)
  }, [])

  const purgeExpiredSambang = useCallback(async () => {
    const cutoffIso = new Date(Date.now() - SEVEN_DAYS_MS).toISOString()
    const { error } = await supabase
      .from('generus')
      .delete()
      .eq('status_sambung', 'Sambang')
      .lte('created_at', cutoffIso)

    if (error) {
      // Abaikan jika kolom created_at belum ada atau RLS memblokir delete otomatis di client
      console.warn('Auto-purge sambang:', error.message)
    }
  }, [supabase])

  const fetchGenerus = useCallback(async () => {
    setLoading(true)
    await purgeExpiredSambang()
    const { data, error } = await supabase.from('generus').select('*')
    if (error) {
      showToast(`Gagal memuat data generus: ${error.message}`, 'error')
    } else if (data) {
      const sorted = sortGenerus(data as Generus[])
      setGenerusList(sorted)
      const validIds = new Set(sorted.map((item) => item.id).filter(Boolean) as string[])
      setSelectedIds((prev) => prev.filter((id) => validIds.has(id)))
    }
    setLoading(false)
  }, [supabase, purgeExpiredSambang, showToast])

  useEffect(() => {
    void fetchGenerus()
  }, [fetchGenerus])

  const closeModal = useCallback(() => {
    setIsModalOpen(false)
    setEditingData(null)
  }, [])

  useEffect(() => {
    if (!isModalOpen && !isImportModalOpen) return

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isModalOpen) closeModal()
        if (isImportModalOpen) {
          setIsImportModalOpen(false)
          setImportFile(null)
        }
      }
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isModalOpen, isImportModalOpen, closeModal])

  const handleSaveManual = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanNama = toExcelText(formData.nama)
    if (!cleanNama) {
      showToast('Nama lengkap wajib diisi!', 'error')
      return
    }

    setSavingManual(true)
    try {
      if (editingData?.id) {
        const { error } = await supabase
          .from('generus')
          .update({
            nama: cleanNama,
            kelompok: formData.kelompok,
            jenis_kelamin: formData.jenis_kelamin,
            kelas: formData.kelas,
            status_sambung: formData.status_sambung,
          })
          .eq('id', editingData.id)

        if (error) {
          showToast(`Gagal memperbarui data: ${error.message}`, 'error')
        } else {
          showToast('Data generus berhasil diperbarui.', 'success')
          closeModal()
          await fetchGenerus()
        }
      } else {
        const { error } = await supabase.from('generus').insert([
          {
            nama: cleanNama,
            kelompok: formData.kelompok,
            jenis_kelamin: formData.jenis_kelamin,
            kelas: formData.kelas,
            status_sambung: formData.status_sambung,
            qr_code_id: generateQrCode(),
          },
        ])

        if (error) {
          showToast(`Gagal menambah data: ${error.message}`, 'error')
        } else {
          showToast('Data generus baru berhasil ditambahkan.', 'success')
          closeModal()
          await fetchGenerus()
        }
      }
    } finally {
      setSavingManual(false)
    }
  }

  const handleDelete = async (id: string, nama: string) => {
    if (!confirm(`Apakah Anda yakin ingin menghapus data ${nama}?`)) return

    const { error } = await supabase.from('generus').delete().eq('id', id)
    if (error) {
      showToast(`Gagal menghapus data: ${error.message}`, 'error')
    } else {
      showToast(`${nama} berhasil dihapus.`, 'success')
      setSelectedIds((prev) => prev.filter((item) => item !== id))
      await fetchGenerus()
    }
  }

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0 || deletingBulk) return
    if (!confirm(`Hapus ${selectedIds.length} data generus yang dipilih sekaligus?`)) return

    setDeletingBulk(true)
    try {
      const { error } = await supabase.from('generus').delete().in('id', selectedIds)
      if (error) {
        showToast(`Gagal menghapus data terpilih: ${error.message}`, 'error')
      } else {
        showToast(`${selectedIds.length} data generus berhasil dihapus.`, 'success')
        setSelectedIds([])
        await fetchGenerus()
      }
    } finally {
      setDeletingBulk(false)
    }
  }

  const handleDownloadTemplate = () => {
    const templateData = [
      {
        nama: 'Contoh Nama Generus 1',
        kelompok: 'GONJEN 1',
        jenis_kelamin: 'Laki-laki',
        kelas: 'Pra Remaja',
        status_sambung: 'Mukim',
      },
      {
        nama: 'Contoh Nama Generus 2',
        kelompok: 'GONJEN 2',
        jenis_kelamin: 'Perempuan',
        kelas: 'Remaja',
        status_sambung: 'Sambang',
      },
    ]
    const worksheet = XLSX.utils.json_to_sheet(templateData)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Generus')
    XLSX.writeFile(workbook, 'Template_Import_Generus.xlsx')
    showToast('Template Excel berhasil diunduh.', 'success')
  }

  const kelompokList = useMemo(() => {
    const unique = Array.from(
      new Set(generusList.map((g) => toExcelText(g.kelompok).toUpperCase()).filter(Boolean))
    )
    return sortGenerus(
      unique.map((kelompok) => ({ nama: '', kelompok, jenis_kelamin: 'Laki-laki' }))
    ).map((item) => item.kelompok)
  }, [generusList])

  const filteredGenerus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return generusList.filter((g) => {
      const kel = toExcelText(g.kelompok).toUpperCase()
      const gender = normalizeJenisKelamin(g.jenis_kelamin)
      const kelas = toExcelText(g.kelas)

      const matchKelompok = selectedKelompok === 'Semua Kelompok' || kel === selectedKelompok
      const matchGender =
        selectedJenisKelamin === 'Semua Gender' || gender === selectedJenisKelamin
      const matchKelasChip = !selectedKelasChip || (kelas || 'Lainnya') === selectedKelasChip
      const matchSearch =
        !q ||
        (g.nama || '').toLowerCase().includes(q) ||
        kelas.toLowerCase().includes(q) ||
        kel.toLowerCase().includes(q)

      return matchKelompok && matchGender && matchKelasChip && matchSearch
    })
  }, [generusList, selectedKelompok, selectedJenisKelamin, selectedKelasChip, searchQuery])

  const visibleSelectableIds = useMemo(
    () => filteredGenerus.map((item) => item.id).filter(Boolean) as string[],
    [filteredGenerus]
  )

  const allVisibleSelected =
    visibleSelectableIds.length > 0 &&
    visibleSelectableIds.every((id) => selectedIds.includes(id))

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleSelectableIds.includes(id)))
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleSelectableIds])))
    }
  }

  const toggleSelectOne = (id?: string) => {
    if (!id) return
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleExportExcel = () => {
    if (filteredGenerus.length === 0) {
      showToast('Tidak ada data generus yang sesuai untuk diekspor.', 'error')
      return
    }

    const exportData = filteredGenerus.map((item, index) => ({
      No: index + 1,
      'Nama Lengkap': item.nama,
      Kelompok: item.kelompok || '-',
      'Jenis Kelamin': normalizeJenisKelamin(item.jenis_kelamin),
      'Kelas / Tingkat': item.kelas || '-',
      'Status Sambung': item.status_sambung || 'Mukim',
      'Kode QR / ID': item.qr_code_id || item.qr_code || item.id || '-',
    }))

    const worksheet = XLSX.utils.json_to_sheet(exportData)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Generus')

    worksheet['!cols'] = [
      { wch: 5 },
      { wch: 30 },
      { wch: 15 },
      { wch: 15 },
      { wch: 18 },
      { wch: 15 },
      { wch: 25 },
    ]

    const filename =
      selectedKelompok === 'Semua Kelompok'
        ? 'Data_Seluruh_Generus.xlsx'
        : `Data_Generus_${selectedKelompok.replace(/\s+/g, '_')}.xlsx`

    XLSX.writeFile(workbook, filename)
    showToast(`Berhasil mengekspor ${filteredGenerus.length} data generus.`, 'success')
  }

  const handleImportExcel = async () => {
    if (!importFile) {
      showToast('Pilih berkas Excel/CSV terlebih dahulu.', 'error')
      return
    }
    setUploading(true)

    const reader = new FileReader()
    reader.onload = async (e) => {
      try {
        const buffer = e.target?.result
        const workbook = XLSX.read(buffer, { type: 'array' })
        const sheetName = workbook.SheetNames[0]
        const sheet = workbook.Sheets[sheetName]
        const parsedData = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
          defval: '',
        })

        if (parsedData.length === 0) {
          showToast('File kosong atau format kolom tidak sesuai.', 'error')
          setUploading(false)
          return
        }

        const { data: latestGenerus } = await supabase
          .from('generus')
          .select('nama, kelompok')

        const existingKeys = new Set(
          (latestGenerus || generusList).map((item) =>
            makeDuplicateKey(item.nama || '', item.kelompok || '')
          )
        )

        let skippedCount = 0
        const newRecords: Array<{
          nama: string
          kelompok: string
          jenis_kelamin: 'Laki-laki' | 'Perempuan'
          kelas: string
          status_sambung: 'Mukim' | 'Sambang'
          qr_code_id: string
        }> = []

        for (const row of parsedData) {
          const normalizedRow = Object.fromEntries(
            Object.entries(row).map(([key, value]) => [normalizeExcelKey(key), value])
          )
          const nama = toExcelText(normalizedRow.nama || normalizedRow.namalengkap)
          if (!nama) continue

          const kelompok = toExcelText(normalizedRow.kelompok, 'GONJEN 1').toUpperCase()
          const key = makeDuplicateKey(nama, kelompok)

          if (existingKeys.has(key)) {
            skippedCount += 1
            continue
          }

          existingKeys.add(key)

          const jenisKelamin =
            normalizedRow.jeniskelamin ||
            normalizedRow.jeniskelaminlp ||
            normalizedRow.jk ||
            normalizedRow.gender
          const statusSambung =
            normalizedRow.statussambung || normalizedRow.status || normalizedRow.sambung
          const rawQr = toExcelText(
            normalizedRow.qrcodeid || normalizedRow.qrcode || normalizedRow.kodeqr
          )

          newRecords.push({
            nama,
            kelompok,
            jenis_kelamin: normalizeJenisKelamin(jenisKelamin),
            kelas: toExcelText(
              normalizedRow.kelas || normalizedRow.kelastingkat,
              'Pra Remaja'
            ),
            status_sambung: normalizeStatusSambung(statusSambung),
            qr_code_id: rawQr || generateQrCode(),
          })
        }

        if (newRecords.length === 0) {
          showToast(
            skippedCount > 0
              ? `Semua ${skippedCount} data sudah ada. Tidak ada data baru yang ditambahkan.`
              : 'Tidak ada baris dengan nama generus yang valid.',
            skippedCount > 0 ? 'success' : 'error'
          )
          setIsImportModalOpen(false)
          setImportFile(null)
          setUploading(false)
          return
        }

        const { error } = await supabase.from('generus').insert(newRecords)

        if (error) {
          showToast(`Gagal mengimpor data: ${error.message}`, 'error')
        } else {
          const skipInfo = skippedCount > 0 ? ` (${skippedCount} data duplikat dilewati)` : ''
          showToast(
            `Berhasil menambah ${newRecords.length} data baru${skipInfo}.`,
            'success'
          )
          setIsImportModalOpen(false)
          setImportFile(null)
          await fetchGenerus()
        }
      } catch {
        showToast('Terjadi kesalahan saat membaca file Excel/CSV.', 'error')
      } finally {
        setUploading(false)
      }
    }
    reader.readAsArrayBuffer(importFile)
  }

  const openAddModal = () => {
    setEditingData(null)
    setFormData({
      nama: '',
      kelompok: selectedKelompok !== 'Semua Kelompok' ? selectedKelompok : 'GONJEN 1',
      jenis_kelamin:
        selectedJenisKelamin !== 'Semua Gender' ? selectedJenisKelamin : 'Laki-laki',
      kelas: 'Pra Remaja',
      status_sambung: 'Mukim',
    })
    setIsModalOpen(true)
  }

  const openEditModal = (item: Generus) => {
    setEditingData(item)
    setFormData({
      nama: item.nama,
      kelompok: toExcelText(item.kelompok).toUpperCase() || 'GONJEN 1',
      jenis_kelamin: normalizeJenisKelamin(item.jenis_kelamin),
      kelas: item.kelas || 'Pra Remaja',
      status_sambung: item.status_sambung || 'Mukim',
    })
    setIsModalOpen(true)
  }

  const resetFilters = () => {
    setSearchQuery('')
    setSelectedKelompok('Semua Kelompok')
    setSelectedJenisKelamin('Semua Gender')
    setSelectedKelasChip('')
  }

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    selectedKelompok !== 'Semua Kelompok' ||
    selectedJenisKelamin !== 'Semua Gender' ||
    Boolean(selectedKelasChip)

  const totalGenerus = filteredGenerus.length
  const totalLakiLaki = filteredGenerus.filter(
    (g) => normalizeJenisKelamin(g.jenis_kelamin) === 'Laki-laki'
  ).length
  const totalPerempuan = filteredGenerus.filter(
    (g) => normalizeJenisKelamin(g.jenis_kelamin) === 'Perempuan'
  ).length

  const rekapKelas = useMemo(() => {
    const baseList = generusList.filter((g) => {
      const kel = toExcelText(g.kelompok).toUpperCase()
      const gender = normalizeJenisKelamin(g.jenis_kelamin)
      const matchKelompok = selectedKelompok === 'Semua Kelompok' || kel === selectedKelompok
      const matchGender =
        selectedJenisKelamin === 'Semua Gender' || gender === selectedJenisKelamin
      return matchKelompok && matchGender
    })

    return baseList.reduce((acc, curr) => {
      const k = toExcelText(curr.kelas) || 'Lainnya'
      acc[k] = (acc[k] || 0) + 1
      return acc
    }, {} as Record<string, number>)
  }, [generusList, selectedKelompok, selectedJenisKelamin])

  return (
    <div className="min-h-full w-full max-w-none bg-gradient-to-b from-[#F0F9FF] via-[#F4FAFD] to-[#ECFDF5]/60 text-[#0F172A] flex flex-col">
      {/* Toast Notification */}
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

      <div className="flex-1 w-full max-w-none px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Header & Action Bar */}
        <section className="bg-white p-5 sm:p-6 rounded-2xl border border-[#BAE6FD] shadow-sm shadow-sky-900/5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
              Data Generus
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-1">
              Kelola data anggota generus, komposisi laki-laki &amp; perempuan, serta kode QR presensi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2.5 bg-[#F0F9FF] hover:bg-[#ECFDF5] text-[#0F172A] hover:text-[#047857] border border-[#BAE6FD] hover:border-emerald-300 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#059669]" /> Export Data
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3.5 py-2.5 bg-[#F0F9FF] hover:bg-[#ECFDF5] text-[#0F172A] hover:text-[#047857] border border-[#BAE6FD] hover:border-emerald-300 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#059669]" /> Template Excel
            </button>
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="px-3.5 py-2.5 bg-[#F0F9FF] hover:bg-[#ECFDF5] text-[#0F172A] hover:text-[#047857] border border-[#BAE6FD] hover:border-emerald-300 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#059669]" /> Import Data
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2.5 bg-[#059669] hover:bg-[#047857] text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 shadow-sm shadow-emerald-900/10 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Tambah Manual
            </button>
          </div>
        </section>

        {/* Ringkasan Statistik: Total, Laki-laki, Perempuan */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-[#BAE6FD] shadow-sm shadow-sky-900/5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider">
                Total Generus{' '}
                {selectedKelompok !== 'Semua Kelompok' ? `(${selectedKelompok})` : ''}
              </p>
              <p className="text-2xl font-bold text-[#0F172A] mt-1">{totalGenerus}</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] border border-emerald-200 text-[#059669] flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#BAE6FD] shadow-sm shadow-sky-900/5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider">
                Laki-laki
              </p>
              <p className="text-2xl font-bold text-[#0284C7] mt-1">{totalLakiLaki}</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] text-[#0284C7] flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-[#BAE6FD] shadow-sm shadow-sky-900/5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-[#475569] uppercase tracking-wider">
                Perempuan
              </p>
              <p className="text-2xl font-bold text-[#059669] mt-1">{totalPerempuan}</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] border border-emerald-200 text-[#059669] flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
        </section>

        {/* Filter Jenjang Kelas (Klik untuk Filter) */}
        <section className="bg-white px-5 py-3.5 rounded-2xl border border-[#BAE6FD] shadow-sm shadow-sky-900/5 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#475569] mr-2 uppercase tracking-wider">
            <GraduationCap className="w-4 h-4 text-[#059669]" />
            <span>Jenjang Kelas:</span>
          </div>
          {Object.keys(rekapKelas).length === 0 ? (
            <span className="text-xs text-[#64748B] font-medium">Tidak ada data</span>
          ) : (
            Object.entries(rekapKelas).map(([kelasName, count]) => {
              const active = selectedKelasChip === kelasName
              return (
                <button
                  key={kelasName}
                  type="button"
                  onClick={() => setSelectedKelasChip(active ? '' : kelasName)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-[#ECFDF5] text-[#047857] border-emerald-400 font-semibold'
                      : 'bg-[#F0F9FF] hover:bg-[#ECFDF5]/70 border-[#BAE6FD] text-[#1E293B]'
                  }`}
                >
                  <span>{kelasName}</span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full min-w-[20px] text-center ${
                      active
                        ? 'bg-[#059669] text-white'
                        : 'bg-white text-[#047857] border border-emerald-200'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              )
            })
          )}
        </section>

        {/* Filter & Search Bar */}
        <section className="bg-white p-4 rounded-2xl border border-[#BAE6FD] shadow-sm shadow-sky-900/5 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-[#64748B]" />
            <input
              type="text"
              placeholder="Cari nama, kelompok, atau kelas..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-[#F0F9FF]/70 border border-[#BAE6FD] rounded-xl text-xs sm:text-sm text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 outline-none transition"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 flex-1 sm:flex-initial">
              <Filter className="w-4 h-4 text-[#059669] shrink-0" />
              <select
                value={selectedKelompok}
                onChange={(e) => setSelectedKelompok(e.target.value)}
                className="w-full sm:w-auto px-3 py-2.5 bg-[#F0F9FF]/70 border border-[#BAE6FD] rounded-xl text-xs sm:text-sm font-medium text-[#0F172A] outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
              >
                <option value="Semua Kelompok">Semua Kelompok</option>
                {kelompokList.map((kel) => (
                  <option key={kel} value={kel}>
                    {kel}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={selectedJenisKelamin}
              onChange={(e) => setSelectedJenisKelamin(e.target.value)}
              className="flex-1 sm:flex-initial px-3 py-2.5 bg-[#F0F9FF]/70 border border-[#BAE6FD] rounded-xl text-xs sm:text-sm font-medium text-[#0F172A] outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
            >
              <option value="Semua Gender">Semua Gender</option>
              <option value="Laki-laki">Laki-laki</option>
              <option value="Perempuan">Perempuan</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-2.5 bg-[#F0F9FF] hover:bg-sky-100/70 text-[#1E293B] border border-[#BAE6FD] rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#0284C7]" /> Reset
              </button>
            )}
          </div>
        </section>

        {/* Bar Aksi Massal Saat Ada Data Terpilih */}
        {selectedIds.length > 0 && (
          <section className="bg-rose-50 border border-rose-200 px-4 py-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm font-semibold text-rose-800">
              {selectedIds.length} data generus dipilih
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50/60 text-[#1E293B] border border-rose-200 text-xs font-semibold transition cursor-pointer"
              >
                Batal Pilih
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={deletingBulk}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-xs cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingBulk ? 'Menghapus...' : `Hapus Terpilih (${selectedIds.length})`}
              </button>
            </div>
          </section>
        )}

        {/* Tabel Data Generus dengan Sticky Header */}
        <section className="bg-white rounded-2xl border border-[#BAE6FD] shadow-sm shadow-sky-900/5 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-sky-100 flex items-center justify-between text-xs text-[#475569]">
            <span className="font-semibold text-[#0F172A]">Daftar Anggota Generus</span>
            <span>Menampilkan {filteredGenerus.length} data</span>
          </div>

          <div className="max-h-[600px] overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#F0F9FF] border-b border-[#BAE6FD] text-[11px] font-bold text-[#1E293B] uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Pilih semua data yang tampil"
                      className="w-4 h-4 rounded border-[#BAE6FD] bg-white text-[#059669] focus:ring-emerald-500 accent-[#059669] cursor-pointer"
                    />
                  </th>
                  <th className="py-3.5 px-4">Nama Lengkap</th>
                  <th className="py-3.5 px-4">Kelompok</th>
                  <th className="py-3.5 px-4">Jenis Kelamin</th>
                  <th className="py-3.5 px-4">Kelas / Tingkat</th>
                  <th className="py-3.5 px-4">Status Sambung</th>
                  <th className="py-3.5 px-4 text-center">Kode QR</th>
                  <th className="py-3.5 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100 text-xs sm:text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#475569] font-medium">
                      Memuat data generus...
                    </td>
                  </tr>
                ) : filteredGenerus.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[#475569] font-medium">
                      Data tidak ditemukan.
                    </td>
                  </tr>
                ) : (
                  filteredGenerus.map((item) => {
                    const isFemale = normalizeJenisKelamin(item.jenis_kelamin) === 'Perempuan'
                    const isSambang = item.status_sambung === 'Sambang'
                    const isChecked = Boolean(item.id && selectedIds.includes(item.id))

                    return (
                      <tr
                        key={item.id || `${item.nama}-${item.kelompok}`}
                        className={`transition ${
                          isChecked ? 'bg-[#ECFDF5]/80' : 'hover:bg-[#F0F9FF]/60'
                        }`}
                      >
                        <td className="py-3.5 pl-4 pr-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={!item.id}
                            onChange={() => toggleSelectOne(item.id)}
                            aria-label={`Pilih ${item.nama}`}
                            className="w-4 h-4 rounded border-[#BAE6FD] bg-white text-[#059669] focus:ring-emerald-500 accent-[#059669] cursor-pointer disabled:opacity-40"
                          />
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#0F172A]">{item.nama}</td>
                        <td className="py-3.5 px-4 text-[#1E293B] font-medium">
                          <span className="px-2.5 py-1 bg-[#F0F9FF] text-[#0369A1] border border-[#BAE6FD] rounded-lg text-xs font-semibold">
                            {item.kelompok || '-'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                              isFemale
                                ? 'bg-pink-50 text-pink-700 border-pink-200'
                                : 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]'
                            }`}
                          >
                            {normalizeJenisKelamin(item.jenis_kelamin)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-[#475569] font-medium">
                          {item.kelas || '-'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                              isSambang
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-[#ECFDF5] text-[#047857] border-emerald-200'
                            }`}
                          >
                            {item.status_sambung || 'Mukim'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-block px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#047857] border border-emerald-200 font-mono font-semibold text-xs">
                            {item.qr_code_id ||
                              item.qr_code ||
                              (item.id ? item.id.slice(0, 6).toUpperCase() : '-')}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="px-2 py-1 text-[#047857] hover:bg-[#ECFDF5] rounded-lg transition flex items-center gap-1 text-xs font-medium cursor-pointer"
                              title="Edit"
                            >
                              <Edit className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => item.id && handleDelete(item.id, item.nama)}
                              className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded-lg transition flex items-center gap-1 text-xs font-medium cursor-pointer"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Hapus</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Modal CRUD Manual */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#BAE6FD] shadow-2xl max-w-md w-full p-6 space-y-4 text-[#0F172A]">
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <h3 className="text-base font-bold text-[#0F172A]">
                {editingData ? 'Edit Data Generus' : 'Tambah Generus Manual'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-[#F0F9FF] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveManual} className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-[#1E293B] mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={formData.nama}
                  onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                  placeholder="Masukkan nama lengkap..."
                  className="w-full px-3.5 py-2.5 bg-[#F0F9FF]/70 border border-[#BAE6FD] text-[#0F172A] placeholder:text-[#64748B] rounded-xl outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 transition"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1.5">
                    Kelompok
                  </label>
                  <select
                    value={formData.kelompok}
                    onChange={(e) => setFormData({ ...formData, kelompok: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-[#BAE6FD] rounded-xl outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 bg-[#F0F9FF]/70 text-[#0F172A] transition"
                  >
                    {KELOMPOK_OPTIONS.map((kel) => (
                      <option key={kel} value={kel}>
                        {kel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1.5">
                    Status Sambung
                  </label>
                  <select
                    value={formData.status_sambung}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        status_sambung: e.target.value as 'Mukim' | 'Sambang',
                      })
                    }
                    className="w-full px-3.5 py-2.5 border border-[#BAE6FD] rounded-xl outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 bg-[#F0F9FF]/70 text-[#0F172A] transition"
                  >
                    <option value="Mukim">Mukim</option>
                    <option value="Sambang">Sambang</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1.5">
                    Jenis Kelamin
                  </label>
                  <select
                    value={formData.jenis_kelamin}
                    onChange={(e) =>
                      setFormData({ ...formData, jenis_kelamin: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-[#BAE6FD] rounded-xl outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 bg-[#F0F9FF]/70 text-[#0F172A] transition"
                  >
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#1E293B] mb-1.5">
                    Kelas / Tingkat
                  </label>
                  <select
                    value={formData.kelas}
                    onChange={(e) => setFormData({ ...formData, kelas: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-[#BAE6FD] rounded-xl outline-none focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 bg-[#F0F9FF]/70 text-[#0F172A] transition"
                  >
                    {KELAS_OPTIONS.map((kelas) => (
                      <option key={kelas} value={kelas}>
                        {kelas}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 bg-[#F0F9FF] hover:bg-sky-100/70 text-[#1E293B] border border-[#BAE6FD] rounded-xl font-semibold transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingManual}
                  className="px-4 py-2 bg-[#059669] hover:bg-[#047857] disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl font-semibold transition flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-4 h-4" /> {savingManual ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Import Data Excel */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#BAE6FD] shadow-2xl max-w-md w-full p-6 space-y-4 text-[#0F172A]">
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <h3 className="text-base font-bold text-[#0F172A]">
                Import Data Generus (.xlsx / .csv)
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsImportModalOpen(false)
                  setImportFile(null)
                }}
                className="p-1 text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-[#F0F9FF] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs sm:text-sm">
              <p className="text-[#475569]">
                Data dengan nama dan kelompok yang sudah terdaftar akan dilewati otomatis agar
                tidak ganda. Data berstatus Sambang akan otomatis terhapus setelah 7 hari.
              </p>

              <div className="border-2 border-dashed border-[#BAE6FD] p-6 rounded-2xl text-center bg-[#F0F9FF]/60">
                <input
                  type="file"
                  accept=".xlsx, .csv"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-[#475569] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border file:border-emerald-200 file:text-xs file:font-semibold file:bg-[#ECFDF5] file:text-[#047857] hover:file:bg-emerald-100 cursor-pointer"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsImportModalOpen(false)
                    setImportFile(null)
                  }}
                  className="px-4 py-2 bg-[#F0F9FF] hover:bg-sky-100/70 text-[#1E293B] border border-[#BAE6FD] rounded-xl font-semibold transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleImportExcel}
                  disabled={uploading || !importFile}
                  className="px-4 py-2 bg-[#059669] hover:bg-[#047857] disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl font-semibold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4" /> {uploading ? 'Mengunggah...' : 'Unggah Data'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
