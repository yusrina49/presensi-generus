'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  Calendar,
  Plus,
  Trash2,
  Edit,
  MapPin,
  UserCheck,
  X,
  Check,
  Search,
  Upload,
  Image as ImageIcon,
  Users,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react'

interface Acara {
  id: string
  nama_acara: string
  tanggal: string
  lokasi: string
  koor: string
}

interface Generus {
  id: string
  nama: string
  kelompok: string
}

interface Panitia {
  id: string
  generus_id: string | null
  nama_manual: string | null
  jabatan: string
  generus?: Generus | null
}

type DesignRole = 'participant' | 'panitia'
const STANDARD_JABATAN = [
  'Wakil Koordinator',
  'Bendahara',
  'Acara',
  'Perkab',
  'Konsumsi',
  'PDD',
  'KSK',
]

export default function AdminAcaraPage() {
  const supabase = useMemo(() => createClient(), [])

  const [acaraList, setAcaraList] = useState<Acara[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingAcara, setEditingAcara] = useState<Acara | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    nama_acara: '',
    tanggal: '',
    lokasi: '',
    koor: '',
  })

  const [generusList, setGenerusList] = useState<Generus[]>([])
  const [panitiaList, setPanitiaList] = useState<Panitia[]>([])
  const [panitiaType, setPanitiaType] = useState<'generus' | 'manual'>('generus')
  const [selectedGenerusId, setSelectedGenerusId] = useState('')
  const [namaManual, setNamaManual] = useState('')
  const [jabatan, setJabatan] = useState('')
  const [jabatanPilihan, setJabatanPilihan] = useState('')
  const [designs, setDesigns] = useState<Record<DesignRole, string | null>>({
    participant: null,
    panitia: null,
  })
  const [isLoadingSettings, setIsLoadingSettings] = useState(false)
  const [uploadingRole, setUploadingRole] = useState<DesignRole | null>(null)
  const [settingsError, setSettingsError] = useState('')
  const [settingsSuccess, setSettingsSuccess] = useState('')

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
    }, 3400)
  }, [])

  const fetchGenerus = useCallback(async () => {
    const { data } = await supabase.from('generus').select('id, nama, kelompok').order('nama')
    if (data) setGenerusList(data as Generus[])
  }, [supabase])

  const fetchAcara = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('acara')
      .select('*')
      .order('tanggal', { ascending: true })

    if (error) {
      showToast(`Gagal memuat jadwal acara: ${error.message}`, 'error')
    } else if (data) {
      setAcaraList(data as Acara[])
    }
    setLoading(false)
  }, [supabase, showToast])

  useEffect(() => {
    void (async () => {
      await Promise.all([fetchAcara(), fetchGenerus()])
    })()
  }, [fetchAcara, fetchGenerus])

  const closeModal = useCallback(() => {
    setIsModalOpen(false)
    setEditingAcara(null)
  }, [])

  useEffect(() => {
    if (!isModalOpen) return

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeModal()
      }
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isModalOpen, closeModal])

  const loadEventSettings = useCallback(
    async (acaraId: string) => {
      setIsLoadingSettings(true)
      setSettingsError('')
      const [{ data: committee, error: committeeError }, { data: designRows, error }] =
        await Promise.all([
          supabase
            .from('acara_panitia')
            .select('id, generus_id, nama_manual, jabatan, generus(id, nama, kelompok)')
            .eq('acara_id', acaraId),
          supabase.from('acara_design').select('role, storage_path').eq('acara_id', acaraId),
        ])

      if (committeeError || error) {
        setSettingsError(
          'Pengaturan acara belum tersedia. Jalankan migration Supabase terlebih dahulu.'
        )
      }

      setPanitiaList(
        (committee || []).map((item) => ({
          ...item,
          generus: Array.isArray(item.generus) ? item.generus[0] : item.generus,
        })) as Panitia[]
      )

      const nextDesigns: Record<DesignRole, string | null> = {
        participant: null,
        panitia: null,
      }
      for (const design of designRows || []) {
        if (design.role === 'participant' || design.role === 'panitia') {
          const role = design.role as DesignRole
          nextDesigns[role] = supabase.storage
            .from('acara-designs')
            .getPublicUrl(design.storage_path).data.publicUrl
        }
      }
      setDesigns(nextDesigns)
      setIsLoadingSettings(false)
    },
    [supabase]
  )

  const handleSaveAcara = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    try {
      if (editingAcara) {
        const { error } = await supabase
          .from('acara')
          .update({
            nama_acara: formData.nama_acara.trim(),
            tanggal: formData.tanggal,
            lokasi: formData.lokasi.trim(),
            koor: formData.koor,
          })
          .eq('id', editingAcara.id)

        if (error) {
          showToast(`Gagal memperbarui acara: ${error.message}`, 'error')
          return
        }
        showToast('Acara berhasil diperbarui.', 'success')
      } else {
        const { error } = await supabase.from('acara').insert([
          {
            nama_acara: formData.nama_acara.trim(),
            tanggal: formData.tanggal,
            lokasi: formData.lokasi.trim(),
            koor: formData.koor,
          },
        ])

        if (error) {
          showToast(`Gagal menambahkan acara: ${error.message}`, 'error')
          return
        }
        showToast('Acara baru berhasil dibuat.', 'success')
      }

      closeModal()
      await fetchAcara()
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteAcara = async (id: string, nama: string) => {
    if (
      !confirm(
        `Yakin ingin menghapus acara "${nama}"? Data presensi terkait mungkin akan terpengaruh!`
      )
    ) {
      return
    }

    const { error } = await supabase.from('acara').delete().eq('id', id)
    if (error) {
      showToast(`Gagal menghapus acara: ${error.message}`, 'error')
    } else {
      showToast(`Acara "${nama}" berhasil dihapus.`, 'success')
      await fetchAcara()
    }
  }

  const openAddModal = () => {
    setEditingAcara(null)
    setFormData({ nama_acara: '', tanggal: '', lokasi: '', koor: '' })
    setPanitiaList([])
    setPanitiaType('generus')
    setSelectedGenerusId('')
    setNamaManual('')
    setJabatan('')
    setJabatanPilihan('')
    setDesigns({ participant: null, panitia: null })
    setSettingsError('')
    setSettingsSuccess('')
    setIsModalOpen(true)
  }

  const openEditModal = (item: Acara) => {
    setEditingAcara(item)
    setFormData({
      nama_acara: item.nama_acara,
      tanggal: item.tanggal,
      lokasi: item.lokasi,
      koor: item.koor,
    })
    setSettingsSuccess('')
    void loadEventSettings(item.id)
    setIsModalOpen(true)
  }

  const addPanitia = async () => {
    if (!editingAcara) return
    const normalizedJabatan = jabatan.trim()
    if (!normalizedJabatan) {
      setSettingsError('Pilih atau isi jabatan panitia terlebih dahulu.')
      return
    }

    const normalizedNama = namaManual.trim()
    if (panitiaType === 'generus' && !selectedGenerusId) {
      setSettingsError('Pilih generus yang akan menjadi panitia.')
      return
    }
    if (panitiaType === 'manual' && !normalizedNama) {
      setSettingsError('Masukkan nama panitia manual.')
      return
    }
    if (
      panitiaType === 'manual' &&
      panitiaList.some(
        (panitia) => panitia.nama_manual?.trim().toLowerCase() === normalizedNama.toLowerCase()
      )
    ) {
      setSettingsError('Nama panitia tersebut sudah terdaftar dalam acara ini.')
      return
    }

    const { error } = await supabase.from('acara_panitia').insert({
      acara_id: editingAcara.id,
      generus_id: panitiaType === 'generus' ? selectedGenerusId : null,
      nama_manual: panitiaType === 'manual' ? normalizedNama : null,
      jabatan: normalizedJabatan,
    })
    if (error) {
      setSettingsError(error.message)
      return
    }

    setSelectedGenerusId('')
    setNamaManual('')
    setJabatan('')
    setJabatanPilihan('')
    setSettingsError('')
    setSettingsSuccess('Panitia acara berhasil ditambahkan.')
    await loadEventSettings(editingAcara.id)
  }

  const removePanitia = async (panitiaId: string) => {
    if (!editingAcara) return
    const { error } = await supabase
      .from('acara_panitia')
      .delete()
      .eq('acara_id', editingAcara.id)
      .eq('id', panitiaId)
    if (error) {
      setSettingsError(error.message)
      return
    }
    await loadEventSettings(editingAcara.id)
  }

  const uploadDesign = async (role: DesignRole, file: File) => {
    if (!editingAcara) return
    if (!file.type.startsWith('image/')) {
      setSettingsError('File desain harus berupa gambar.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setSettingsError('Ukuran desain maksimal 5 MB.')
      return
    }

    setUploadingRole(role)
    setSettingsError('')
    setSettingsSuccess('')

    try {
      const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const path = `${editingAcara.id}/${role}-${safeFileName}`
      const { error: uploadError } = await supabase.storage
        .from('acara-designs')
        .upload(path, file, { upsert: true, contentType: file.type })

      if (uploadError) {
        setSettingsError(uploadError.message)
        return
      }

      const { error: rowError } = await supabase.from('acara_design').upsert(
        {
          acara_id: editingAcara.id,
          role,
          storage_path: path,
          mime_type: file.type,
          file_size: file.size,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'acara_id,role' }
      )

      if (rowError) {
        setSettingsError(rowError.message)
        return
      }

      setSettingsSuccess(
        `${role === 'participant' ? 'Twibbon peserta' : 'Twibbon panitia'} berhasil di-upload.`
      )
      await loadEventSettings(editingAcara.id)
    } finally {
      setUploadingRole(null)
    }
  }

  const resetDesign = async (role: DesignRole) => {
    if (!editingAcara || !designs[role]) return
    const designLabel = role === 'participant' ? 'twibbon peserta' : 'twibbon panitia'
    if (!confirm(`Hapus ${designLabel} dari acara ini?`)) return

    setSettingsError('')
    setSettingsSuccess('')

    const { data: design } = await supabase
      .from('acara_design')
      .select('storage_path')
      .eq('acara_id', editingAcara.id)
      .eq('role', role)
      .maybeSingle()

    if (design?.storage_path) {
      const { error: storageError } = await supabase.storage
        .from('acara-designs')
        .remove([design.storage_path])
      if (storageError) {
        setSettingsError(storageError.message)
        return
      }
    }

    const { error } = await supabase
      .from('acara_design')
      .delete()
      .eq('acara_id', editingAcara.id)
      .eq('role', role)
    if (error) {
      setSettingsError(error.message)
      return
    }

    setSettingsSuccess(
      `${role === 'participant' ? 'Twibbon peserta' : 'Twibbon panitia'} berhasil di-reset.`
    )
    await loadEventSettings(editingAcara.id)
  }

  const today = new Date().toISOString().split('T')[0]

  const filteredAcara = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return acaraList
    return acaraList.filter(
      (a) =>
        a.nama_acara.toLowerCase().includes(q) ||
        a.lokasi.toLowerCase().includes(q) ||
        a.koor.toLowerCase().includes(q)
    )
  }, [acaraList, searchQuery])

  const upcomingCount = useMemo(
    () => acaraList.filter((a) => a.tanggal >= today).length,
    [acaraList, today]
  )

  return (
    <div className="min-h-screen w-full bg-[#090d16] text-slate-100 flex flex-col">
      {/* Toast Notification */}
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
              className="p-1 hover:bg-white/20 rounded-lg transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Header Section */}
        <section className="bg-[#0f172a] p-5 sm:p-6 rounded-2xl border border-slate-800/80 shadow-xl shadow-black/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Manajemen Acara
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Atur agenda kegiatan, jadwal presensi generus, kepanitiaan, dan desain QR.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/40 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Buat Acara Baru
          </button>
        </section>

        {/* Ringkasan Jadwal */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-[#0f172a] p-5 rounded-2xl border border-slate-800/80 shadow-xl shadow-black/20 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Total Acara Terdaftar
              </p>
              <p className="text-2xl font-bold text-white mt-1">{acaraList.length}</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-[#0f172a] p-5 rounded-2xl border border-slate-800/80 shadow-xl shadow-black/20 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Acara Aktif / Akan Datang
              </p>
              <p className="text-2xl font-bold text-emerald-400 mt-1">{upcomingCount}</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
        </section>

        {/* Filter & Search Bar */}
        <section className="bg-[#0f172a] p-4 rounded-2xl border border-slate-800/80 shadow-xl shadow-black/20 flex items-center justify-between gap-4">
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Cari acara, lokasi, atau koordinator..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-[#090d16] border border-slate-700/80 rounded-xl text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none transition"
            />
          </div>

          <div className="flex items-center gap-2.5">
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-3 py-2 bg-slate-800/80 hover:bg-slate-800 text-slate-300 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            )}
            <span className="text-xs font-semibold text-slate-400 hidden sm:inline">
              Menampilkan {filteredAcara.length} acara
            </span>
          </div>
        </section>

        {/* Tabel Data Acara */}
        <section className="bg-[#0f172a] rounded-2xl border border-slate-800/80 shadow-xl shadow-black/25 overflow-hidden">
          <div className="max-h-[600px] overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#090d16] border-b border-slate-800 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4 w-12 text-center">No</th>
                  <th className="py-3.5 px-4">Nama Acara</th>
                  <th className="py-3.5 px-4">Tanggal Kegiatan</th>
                  <th className="py-3.5 px-4">Lokasi</th>
                  <th className="py-3.5 px-4">Koordinator</th>
                  <th className="py-3.5 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs sm:text-sm">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400 font-medium">
                      Memuat jadwal acara...
                    </td>
                  </tr>
                ) : filteredAcara.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400 font-medium">
                      Tidak ada acara yang ditemukan.
                    </td>
                  </tr>
                ) : (
                  filteredAcara.map((item, idx) => {
                    const isPast = item.tanggal < today
                    return (
                      <tr key={item.id} className="hover:bg-slate-800/40 transition">
                        <td className="py-3.5 px-4 text-center text-slate-500 font-semibold">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-white">{item.nama_acara}</span>
                            {isPast && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-400 border border-slate-700">
                                Sudah Lewat
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                            <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                            {item.tanggal}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-300 font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-500" />
                            {item.lokasi}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-300 font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-emerald-400/80" />
                            {item.koor}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#090d16] border border-slate-800 p-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="px-2 py-1 text-emerald-400 hover:bg-emerald-500/15 rounded-lg transition flex items-center gap-1 text-xs font-medium cursor-pointer"
                              title="Edit"
                            >
                              <Edit className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAcara(item.id, item.nama_acara)}
                              className="px-2 py-1 text-rose-400 hover:bg-rose-500/15 rounded-lg transition flex items-center gap-1 text-xs font-medium cursor-pointer"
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
      </main>

      {/* Modal CRUD (Tambah / Edit Acara) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="my-2 max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-800 bg-[#0f172a] p-5 text-slate-100 shadow-2xl sm:my-0 sm:max-h-[calc(100dvh-2rem)] sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
              <h3 className="text-base font-bold text-white">
                {editingAcara ? 'Edit Acara' : 'Buat Acara Baru'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAcara} className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">Nama Acara</label>
                <input
                  type="text"
                  required
                  value={formData.nama_acara}
                  onChange={(e) => setFormData({ ...formData, nama_acara: e.target.value })}
                  placeholder="Contoh: Pengajian Sambung Kelompok"
                  className="w-full px-3.5 py-2.5 bg-[#090d16] border border-slate-700/80 text-slate-100 placeholder:text-slate-500 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1.5">
                    Tanggal Kegiatan
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.tanggal}
                    onChange={(e) => setFormData({ ...formData, tanggal: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#090d16] border border-slate-700/80 text-slate-100 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1.5">Lokasi</label>
                  <input
                    type="text"
                    required
                    value={formData.lokasi}
                    onChange={(e) => setFormData({ ...formData, lokasi: e.target.value })}
                    placeholder="Contoh: Masjid Utama"
                    className="w-full px-3.5 py-2.5 bg-[#090d16] border border-slate-700/80 text-slate-100 placeholder:text-slate-500 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Koordinator (Koor)
                </label>
                <select
                  required
                  value={formData.koor}
                  onChange={(e) => setFormData({ ...formData, koor: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#090d16] border border-slate-700/80 text-slate-100 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
                >
                  <option value="">Pilih koordinator dari data generus</option>
                  {formData.koor &&
                    !generusList.some((generus) => generus.nama === formData.koor) && (
                      <option value={formData.koor}>
                        {formData.koor} (data sebelumnya)
                      </option>
                    )}
                  {generusList.map((generus) => (
                    <option key={generus.id} value={generus.nama}>
                      {generus.nama} {generus.kelompok ? `- ${generus.kelompok}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {editingAcara ? (
                <div className="border-t border-slate-800 pt-4 space-y-4">
                  <div>
                    <h4 className="font-bold text-white flex items-center gap-2">
                      <Users className="w-4 h-4 text-emerald-400" /> Panitia Acara
                    </h4>
                    <div className="mt-2.5 flex flex-col sm:flex-row gap-2">
                      <select
                        value={panitiaType}
                        onChange={(e) => {
                          setPanitiaType(e.target.value as 'generus' | 'manual')
                          setSelectedGenerusId('')
                          setNamaManual('')
                        }}
                        className="w-full sm:w-32 px-3 py-2 bg-[#090d16] border border-slate-700/80 text-slate-100 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                      >
                        <option value="generus">Generus</option>
                        <option value="manual">Manual</option>
                      </select>

                      {panitiaType === 'generus' ? (
                        <select
                          value={selectedGenerusId}
                          onChange={(e) => setSelectedGenerusId(e.target.value)}
                          className="min-w-0 flex-1 px-3 py-2 bg-[#090d16] border border-slate-700/80 text-slate-100 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                        >
                          <option value="">Pilih generus</option>
                          {generusList
                            .filter(
                              (generus) =>
                                !panitiaList.some((panitia) => panitia.generus_id === generus.id)
                            )
                            .map((generus) => (
                              <option key={generus.id} value={generus.id}>
                                {generus.nama} {generus.kelompok ? `- ${generus.kelompok}` : ''}
                              </option>
                            ))}
                        </select>
                      ) : (
                        <input
                          value={namaManual}
                          onChange={(e) => setNamaManual(e.target.value)}
                          placeholder="Nama panitia non-generus"
                          className="min-w-0 flex-1 px-3 py-2 bg-[#090d16] border border-slate-700/80 text-slate-100 placeholder:text-slate-500 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                        />
                      )}

                      <div className="min-w-0 flex-1 space-y-2">
                        <select
                          value={jabatanPilihan}
                          onChange={(e) => {
                            const value = e.target.value
                            setJabatanPilihan(value)
                            setJabatan(value === 'Custom' ? '' : value)
                          }}
                          className="w-full px-3 py-2 bg-[#090d16] border border-slate-700/80 text-slate-100 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                        >
                          <option value="">Pilih jabatan</option>
                          {STANDARD_JABATAN.map((role) => (
                            <option key={role} value={role}>
                              {role}
                            </option>
                          ))}
                          <option value="Custom">Custom</option>
                        </select>
                        {jabatanPilihan === 'Custom' && (
                          <input
                            value={jabatan}
                            onChange={(e) => setJabatan(e.target.value)}
                            placeholder="Masukkan jabatan custom"
                            className="w-full px-3 py-2 bg-[#090d16] border border-slate-700/80 text-slate-100 placeholder:text-slate-500 rounded-xl outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                          />
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={addPanitia}
                        className="px-3.5 py-2 bg-emerald-600 text-white rounded-xl font-semibold hover:bg-emerald-500 transition cursor-pointer shrink-0"
                      >
                        Tambah
                      </button>
                    </div>

                    {isLoadingSettings ? (
                      <p className="text-xs text-slate-400 mt-2">Memuat pengaturan...</p>
                    ) : panitiaList.length > 0 ? (
                      <div className="mt-2.5 space-y-1.5">
                        {panitiaList.map((panitia) => (
                          <div
                            key={panitia.id}
                            className="flex items-center justify-between gap-2 rounded-xl bg-[#090d16] border border-slate-800 px-3 py-2"
                          >
                            <span className="truncate text-xs font-medium text-slate-200">
                              {panitia.generus?.nama || panitia.nama_manual || 'Panitia'} -{' '}
                              <span className="text-emerald-400 font-semibold">
                                {panitia.jabatan}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => removePanitia(panitia.id)}
                              title="Hapus panitia"
                              className="shrink-0 p-1 text-rose-400 hover:bg-rose-500/15 rounded-lg transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 mt-2">
                        Belum ada panitia yang dipilih.
                      </p>
                    )}
                  </div>

                  <div>
                    <h4 className="font-bold text-white flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-emerald-400" /> Desain QR per kategori
                    </h4>
                    <div className="grid grid-cols-1 gap-2.5 mt-2.5 sm:grid-cols-2">
                      {(['participant', 'panitia'] as DesignRole[]).map((role) => (
                        <div key={role} className="space-y-2">
                          <div className="relative flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-[#090d16] p-3 text-center">
                            {designs[role] ? (
                              <div
                                className="absolute inset-0 rounded-xl bg-cover bg-center opacity-20"
                                style={{ backgroundImage: `url(${designs[role]})` }}
                              />
                            ) : null}
                            <label className="relative z-10 flex cursor-pointer flex-col items-center justify-center gap-1.5">
                              <Upload className="w-4 h-4 text-emerald-400" />
                              <span className="text-xs font-semibold text-slate-200">
                                {uploadingRole === role
                                  ? 'Mengupload...'
                                  : designs[role]
                                    ? `Ganti ${role === 'participant' ? 'Twibbon Peserta' : 'Twibbon Panitia'}`
                                    : `Upload ${role === 'participant' ? 'Twibbon Peserta' : 'Twibbon Panitia'}`}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                disabled={uploadingRole === role}
                                className="sr-only"
                                onChange={(e) => {
                                  const file = e.target.files?.[0]
                                  if (file) void uploadDesign(role, file)
                                  e.target.value = ''
                                }}
                              />
                            </label>
                          </div>
                          {designs[role] && (
                            <button
                              type="button"
                              onClick={() => void resetDesign(role)}
                              className="w-full rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
                            >
                              Reset desain
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {settingsError && <p className="text-xs text-rose-400">{settingsError}</p>}
                  {settingsSuccess && (
                    <p className="text-xs font-semibold text-emerald-400">{settingsSuccess}</p>
                  )}
                </div>
              ) : (
                <p className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 text-xs text-emerald-300">
                  Simpan acara terlebih dahulu untuk mengatur panitia dan desain QR.
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-semibold transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-xl font-semibold transition flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {isSubmitting ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <footer className="border-t border-slate-800/60 py-4 text-center text-xs text-slate-500">
        Panel Admin • Generus Tamantirto 2026
      </footer>
    </div>
  )
}
