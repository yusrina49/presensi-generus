'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  Search,
  Download,
  Save,
  CheckCheck,
  UserX,
  RotateCcw,
  ClipboardList,
  Calendar,
  Filter,
  Users,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
} from 'lucide-react'
import * as XLSX from 'xlsx'

type AcaraItem = {
  id: string
  nama_acara: string
  tanggal: string
}

type GenerusItem = {
  id: string
  nama: string
  kelas: string | null
  kelompok: string
  jenis_kelamin: string
}

type PresensiStatus = 'Hadir' | 'Izin' | 'Alpa / Belum Presensi'

type PresensiEntry = {
  status: PresensiStatus
  alasan: string
  id?: string
}

type PresensiMap = Record<string, PresensiEntry>

function normalizeDbStatus(raw?: string | null): PresensiStatus {
  const val = (raw || '').trim().toLowerCase()
  if (val === 'hadir') return 'Hadir'
  if (val === 'izin' || val === 'sakit') return 'Izin'
  return 'Alpa / Belum Presensi'
}

function clonePresensiMap(source: PresensiMap): PresensiMap {
  const copy: PresensiMap = {}
  for (const [key, val] of Object.entries(source)) {
    copy[key] = { ...val }
  }
  return copy
}

export default function AdminRekapEditPage() {
  const supabase = useMemo(() => createClient(), [])

  const [acaraList, setAcaraList] = useState<AcaraItem[]>([])
  const [selectedAcara, setSelectedAcara] = useState<string>('')
  const [generusList, setGenerusList] = useState<GenerusItem[]>([])

  const [presensiMap, setPresensiMap] = useState<PresensiMap>({})
  const [savedPresensiMap, setSavedPresensiMap] = useState<PresensiMap>({})

  const [selectedKelompok, setSelectedKelompok] = useState<string>('Semua')
  const [selectedJK, setSelectedJK] = useState<string>('Semua')
  const [selectedStatus, setSelectedStatus] = useState<string>('Semua')
  const [searchQuery, setSearchQuery] = useState('')

  const [loading, setLoading] = useState(false)
  const [savingAll, setSavingAll] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  )

  const fetchAcara = useCallback(async () => {
    const { data, error } = await supabase
      .from('acara')
      .select('id, nama_acara, tanggal')
      .order('tanggal', { ascending: true })

    if (!error && data) {
      setAcaraList(data as AcaraItem[])
    }
  }, [supabase])

  const fetchRekapData = useCallback(async () => {
    if (!selectedAcara) return
    setLoading(true)
    setFeedbackMsg(null)

    const [{ data: generusData }, { data: presensiData }] = await Promise.all([
      supabase
        .from('generus')
        .select('id, nama, kelas, kelompok, jenis_kelamin')
        .order('kelompok', { ascending: true })
        .order('nama', { ascending: true }),
      supabase
        .from('presensi')
        .select('id, generus_id, status, alasan')
        .eq('acara_id', selectedAcara),
    ])

    if (generusData) {
      const typedGenerus = generusData as GenerusItem[]
      setGenerusList(typedGenerus)

      const pMap: PresensiMap = {}
      typedGenerus.forEach((g) => {
        pMap[g.id] = { status: 'Alpa / Belum Presensi', alasan: '' }
      })

      if (presensiData) {
        presensiData.forEach((p) => {
          pMap[p.generus_id] = {
            id: p.id,
            status: normalizeDbStatus(p.status),
            alasan: p.alasan || '',
          }
        })
      }

      setPresensiMap(clonePresensiMap(pMap))
      setSavedPresensiMap(clonePresensiMap(pMap))
    }

    setLoading(false)
  }, [selectedAcara, supabase])

  useEffect(() => {
    void fetchAcara()
  }, [fetchAcara])

  useEffect(() => {
    if (selectedAcara) {
      void fetchRekapData()
    }
  }, [selectedAcara, fetchRekapData])

  const unsavedIds = useMemo(() => {
    return Object.keys(presensiMap).filter((id) => {
      const draft = presensiMap[id]
      const saved = savedPresensiMap[id] || { status: 'Alpa / Belum Presensi', alasan: '' }
      return draft.status !== saved.status || (draft.alasan || '') !== (saved.alasan || '')
    })
  }, [presensiMap, savedPresensiMap])

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (unsavedIds.length > 0) {
        e.preventDefault()
        e.returnValue = ''
      }
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [unsavedIds.length])

  const handleAcaraChange = (nextAcaraId: string) => {
    if (nextAcaraId === selectedAcara) return

    if (unsavedIds.length > 0) {
      const confirmed = window.confirm(
        `Masih ada ${unsavedIds.length} perubahan belum disimpan. Yakin ingin pindah acara dan mengabaikan perubahan tersebut?`
      )
      if (!confirmed) return
    }

    setSelectedAcara(nextAcaraId)
  }

  const handleStatusChange = (generusId: string, status: PresensiStatus) => {
    setPresensiMap((prev) => ({
      ...prev,
      [generusId]: {
        ...prev[generusId],
        status,
        alasan: status === 'Izin' ? prev[generusId]?.alasan || '' : '',
      },
    }))
  }

  const handleAlasanChange = (generusId: string, alasan: string) => {
    setPresensiMap((prev) => ({
      ...prev,
      [generusId]: {
        ...prev[generusId],
        alasan,
      },
    }))
  }

  const hasActiveFilters =
    selectedKelompok !== 'Semua' ||
    selectedJK !== 'Semua' ||
    selectedStatus !== 'Semua' ||
    searchQuery.trim() !== ''

  const handleResetFilters = () => {
    setSelectedKelompok('Semua')
    setSelectedJK('Semua')
    setSelectedStatus('Semua')
    setSearchQuery('')
  }

  const filteredGenerus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return generusList.filter((g) => {
      const matchKelompok = selectedKelompok === 'Semua' || g.kelompok === selectedKelompok
      const matchJK = selectedJK === 'Semua' || g.jenis_kelamin === selectedJK
      const currentStatus = savedPresensiMap[g.id]?.status || 'Alpa / Belum Presensi'
      const matchStatus = selectedStatus === 'Semua' || currentStatus === selectedStatus
      const matchSearch =
        !q ||
        (g.nama || '').toLowerCase().includes(q) ||
        (g.kelas || '').toLowerCase().includes(q)

      return matchKelompok && matchJK && matchStatus && matchSearch
    })
  }, [generusList, savedPresensiMap, selectedKelompok, selectedJK, selectedStatus, searchQuery])

  const handleBulkStatus = (targetStatus: PresensiStatus) => {
    if (filteredGenerus.length === 0) return

    setPresensiMap((prev) => {
      const next = clonePresensiMap(prev)
      filteredGenerus.forEach((g) => {
        next[g.id] = {
          ...next[g.id],
          status: targetStatus,
          alasan: targetStatus === 'Izin' ? next[g.id]?.alasan || '' : '',
        }
      })
      return next
    })

    setFeedbackMsg({
      type: 'success',
      text: `${filteredGenerus.length} generus diatur ke "${targetStatus}" (belum disimpan).`,
    })
  }

  const handleResetDraft = () => {
    setPresensiMap(clonePresensiMap(savedPresensiMap))
    setFeedbackMsg(null)
  }

  const handleSaveAllChanges = async () => {
    if (!selectedAcara) return
    if (unsavedIds.length === 0) {
      setFeedbackMsg({ type: 'error', text: 'Tidak ada perubahan data yang perlu disimpan.' })
      return
    }

    setSavingAll(true)
    setFeedbackMsg(null)

    try {
      const upsertList: Array<{
        generus_id: string
        acara_id: string
        status: PresensiStatus
        alasan: string | null
        metode: string
      }> = []
      const deleteIds: string[] = []

      unsavedIds.forEach((generusId) => {
        const item = presensiMap[generusId]
        if (!item) return

        if (item.status === 'Alpa / Belum Presensi') {
          if (item.id) deleteIds.push(item.id)
        } else {
          upsertList.push({
            generus_id: generusId,
            acara_id: selectedAcara,
            status: item.status,
            alasan: item.status === 'Izin' ? item.alasan.trim() || null : null,
            metode: 'Manual Admin',
          })
        }
      })

      if (deleteIds.length > 0) {
        const { error: delError } = await supabase.from('presensi').delete().in('id', deleteIds)
        if (delError) throw new Error(delError.message)
      }

      if (upsertList.length > 0) {
        const { error: upsError } = await supabase
          .from('presensi')
          .upsert(upsertList, { onConflict: 'generus_id, acara_id' })
        if (upsError) throw new Error(upsError.message)
      }

      setFeedbackMsg({
        type: 'success',
        text: `${unsavedIds.length} perubahan berhasil disimpan.`,
      })
      await fetchRekapData()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.'
      setFeedbackMsg({ type: 'error', text: `Gagal menyimpan semua perubahan: ${msg}` })
    } finally {
      setSavingAll(false)
    }
  }

  const stats = useMemo(() => {
    let hadir = 0
    let izin = 0
    let alpa = 0

    filteredGenerus.forEach((g) => {
      const st = savedPresensiMap[g.id]?.status
      if (st === 'Hadir') hadir += 1
      else if (st === 'Izin') izin += 1
      else alpa += 1
    })

    const total = filteredGenerus.length
    const persentase = total > 0 ? ((hadir / total) * 100).toFixed(1) : '0.0'
    return { total, hadir, izin, alpa, persentase }
  }, [filteredGenerus, savedPresensiMap])

  const currentAcaraInfo = acaraList.find((a) => a.id === selectedAcara)

  const handleExportExcel = () => {
    if (!selectedAcara) return

    const namaAcaraStr = currentAcaraInfo
      ? `${currentAcaraInfo.nama_acara}_${currentAcaraInfo.tanggal}`
      : 'Acara'

    const exportData = filteredGenerus.map((g, index) => {
      const pData = savedPresensiMap[g.id] || { status: 'Alpa / Belum Presensi', alasan: '' }
      return {
        No: index + 1,
        'Nama Lengkap': g.nama,
        'Jenis Kelamin': g.jenis_kelamin,
        Kelompok: g.kelompok,
        'Kelas / Tingkat': g.kelas || '-',
        'Status Presensi': pData.status,
        'Alasan / Keterangan': pData.alasan || '-',
      }
    })

    const worksheet = XLSX.utils.json_to_sheet(exportData)
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap Presensi')

    const maxWidth = exportData.reduce((w, r) => Math.max(w, String(r['Nama Lengkap']).length), 10)
    worksheet['!cols'] = [
      { wch: 5 },
      { wch: maxWidth + 5 },
      { wch: 15 },
      { wch: 15 },
      { wch: 15 },
      { wch: 25 },
      { wch: 25 },
    ]

    const filename = `Rekap_Presensi_${namaAcaraStr.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`
    XLSX.writeFile(workbook, filename)
  }

  return (
    <div
      className={`min-h-full w-full max-w-none bg-gradient-to-b from-[#F0F9FF] via-[#F4FAFD] to-[#ECFDF5]/60 text-[#0F172A] ${
        selectedAcara && unsavedIds.length > 0 ? 'pb-24' : 'pb-6'
      }`}
    >
      <div className="w-full max-w-none px-4 sm:px-6 lg:px-8 py-5 space-y-5">
        {/* Panel Kontrol & Filter */}
        <section className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm shadow-sky-900/5 border border-[#BAE6FD] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-sky-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] border border-emerald-200 flex items-center justify-center text-[#059669] shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
                    Edit Rekap Presensi
                  </h2>
                  {unsavedIds.length > 0 && (
                    <span className="text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-300 px-2.5 py-0.5 rounded-full">
                      {unsavedIds.length} perubahan belum disimpan
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#475569]">
                  Kelola dan perbarui status presensi generus secara massal maupun per individu
                </p>
              </div>
            </div>

            {selectedAcara && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleBulkStatus('Hadir')}
                  disabled={filteredGenerus.length === 0 || loading}
                  className="px-3 py-2 bg-[#ECFDF5] text-[#047857] border border-emerald-300 rounded-xl text-xs font-semibold hover:bg-emerald-100/80 transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <CheckCheck className="w-4 h-4 shrink-0" />
                  <span>Set Semua Hadir</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkStatus('Alpa / Belum Presensi')}
                  disabled={filteredGenerus.length === 0 || loading}
                  className="px-3 py-2 bg-[#F0F9FF] text-[#1E293B] border border-[#BAE6FD] rounded-xl text-xs font-semibold hover:bg-sky-100/70 transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <UserX className="w-4 h-4 shrink-0 text-[#475569]" />
                  <span>Set Semua Alpa</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveAllChanges}
                  disabled={savingAll || unsavedIds.length === 0}
                  className="px-3.5 py-2 bg-[#059669] hover:bg-[#047857] text-white rounded-xl text-xs font-semibold transition inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4 shrink-0" />
                  <span>{savingAll ? 'Menyimpan...' : `Simpan (${unsavedIds.length})`}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3.5 py-2 bg-white hover:bg-[#F0F9FF] text-[#0369A1] border border-[#BAE6FD] rounded-xl text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4 shrink-0 text-[#059669]" />
                  <span>Export Excel</span>
                </button>
              </div>
            )}
          </div>

          {feedbackMsg && (
            <div
              className={`px-4 py-3 rounded-xl text-xs sm:text-sm font-medium border flex items-center justify-between gap-3 ${
                feedbackMsg.type === 'success'
                  ? 'bg-[#ECFDF5] text-[#047857] border-emerald-300'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedbackMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedbackMsg.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackMsg(null)}
                className="p-1 rounded-lg hover:bg-black/5 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Grid Filter */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1E293B] mb-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#059669]" />
                Pilih Acara
              </label>
              <select
                value={selectedAcara}
                onChange={(e) => handleAcaraChange(e.target.value)}
                className="w-full p-2.5 border border-[#BAE6FD] rounded-xl bg-[#F0F9FF]/70 text-[#0F172A] focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 text-xs sm:text-sm outline-none font-medium transition cursor-pointer"
              >
                <option value="">-- Pilih Acara --</option>
                {acaraList.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nama_acara} - {a.tanggal}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1E293B] mb-1.5">
                <Filter className="w-3.5 h-3.5 text-[#059669]" />
                Kelompok
              </label>
              <select
                value={selectedKelompok}
                onChange={(e) => setSelectedKelompok(e.target.value)}
                className="w-full p-2.5 border border-[#BAE6FD] rounded-xl bg-[#F0F9FF]/70 text-[#0F172A] focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 text-xs sm:text-sm outline-none transition cursor-pointer"
              >
                <option value="Semua">Semua Kelompok</option>
                <option value="GONJEN 1">GONJEN 1</option>
                <option value="GONJEN 2">GONJEN 2</option>
                <option value="KEMBARAN">KEMBARAN</option>
                <option value="SEMBUNG">SEMBUNG</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Jenis Kelamin
              </label>
              <select
                value={selectedJK}
                onChange={(e) => setSelectedJK(e.target.value)}
                className="w-full p-2.5 border border-[#BAE6FD] rounded-xl bg-[#F0F9FF]/70 text-[#0F172A] focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 text-xs sm:text-sm outline-none transition cursor-pointer"
              >
                <option value="Semua">Semua Jenis Kelamin</option>
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E293B] mb-1.5">
                Status Kehadiran
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full p-2.5 border border-[#BAE6FD] rounded-xl bg-[#F0F9FF]/70 text-[#0F172A] focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 text-xs sm:text-sm outline-none transition cursor-pointer font-medium"
              >
                <option value="Semua">Semua Status</option>
                <option value="Hadir">Hadir</option>
                <option value="Izin">Izin</option>
                <option value="Alpa / Belum Presensi">Alpa / Belum Presensi</option>
              </select>
            </div>
          </div>

          {/* Search Bar + Reset Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                placeholder="Cari nama atau kelas generus..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 border border-[#BAE6FD] rounded-xl bg-[#F0F9FF]/70 text-[#0F172A] placeholder:text-[#64748B] focus:bg-white focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20 text-xs sm:text-sm outline-none transition"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-3.5 py-2.5 rounded-xl border border-[#BAE6FD] bg-white hover:bg-[#F0F9FF] text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filter</span>
              </button>
            )}
          </div>

          {/* Ringkasan Statistik */}
          {selectedAcara && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 border-t border-sky-100">
              <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD]/80 px-3.5 py-2.5">
                <p className="text-[11px] text-[#475569] flex items-center gap-1.5 font-medium">
                  <Users className="w-3.5 h-3.5 text-[#0284C7]" />
                  Total Generus
                </p>
                <p className="text-lg sm:text-xl font-bold text-[#0F172A] mt-0.5">{stats.total}</p>
              </div>
              <div className="rounded-xl bg-[#ECFDF5] border border-emerald-200 px-3.5 py-2.5">
                <p className="text-[11px] text-[#047857] font-medium">Hadir</p>
                <p className="text-lg sm:text-xl font-bold text-[#059669] mt-0.5">{stats.hadir}</p>
              </div>
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-3.5 py-2.5">
                <p className="text-[11px] text-amber-800 font-medium">Izin</p>
                <p className="text-lg sm:text-xl font-bold text-amber-700 mt-0.5">{stats.izin}</p>
              </div>
              <div className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD]/80 px-3.5 py-2.5">
                <p className="text-[11px] text-[#475569] font-medium">Alpa</p>
                <p className="text-lg sm:text-xl font-bold text-[#334155] mt-0.5">{stats.alpa}</p>
              </div>
              <div className="rounded-xl bg-[#ECFDF5]/60 border border-emerald-200 px-3.5 py-2.5 col-span-2 sm:col-span-1">
                <p className="text-[11px] text-[#047857] font-medium">Persentase Hadir</p>
                <p className="text-lg sm:text-xl font-bold text-[#059669] mt-0.5">
                  {stats.persentase}%
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Daftar / Tabel Edit Presensi */}
        <section className="bg-white rounded-2xl shadow-sm shadow-sky-900/5 border border-[#BAE6FD] overflow-hidden">
          {selectedAcara && (
            <div className="px-5 py-3.5 border-b border-sky-100 bg-[#F0F9FF]/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#0F172A]">
                <Clock className="w-4 h-4 text-[#059669]" />
                <span>
                  {currentAcaraInfo
                    ? `${currentAcaraInfo.nama_acara} (${currentAcaraInfo.tanggal})`
                    : 'Daftar Kehadiran Generus'}
                </span>
              </div>
              <span className="text-xs text-[#475569] shrink-0">
                {loading ? 'Memuat...' : `${filteredGenerus.length} data`}
              </span>
            </div>
          )}

          {!selectedAcara ? (
            <div className="p-10 text-center text-[#475569] text-sm">
              Silakan pilih acara terlebih dahulu untuk melihat dan mengedit rekap presensi.
            </div>
          ) : loading ? (
            <div className="p-10 text-center text-[#475569] text-sm">
              Sedang memuat data presensi...
            </div>
          ) : (
            <>
              {/* Mobile Cards (< sm) */}
              <div className="sm:hidden divide-y divide-sky-100">
                {filteredGenerus.length === 0 ? (
                  <div className="p-8 text-center text-[#475569] text-sm">
                    Tidak ada data generus yang sesuai dengan filter.
                  </div>
                ) : (
                  filteredGenerus.map((g) => {
                    const pData = presensiMap[g.id] || {
                      status: 'Alpa / Belum Presensi',
                      alasan: '',
                    }
                    const savedData = savedPresensiMap[g.id] || {
                      status: 'Alpa / Belum Presensi',
                      alasan: '',
                    }
                    const isEdited =
                      pData.status !== savedData.status ||
                      (pData.alasan || '') !== (savedData.alasan || '')

                    return (
                      <div
                        key={g.id}
                        className={`p-4 space-y-2.5 transition ${
                          isEdited ? 'bg-amber-50/70' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-[#0F172A] uppercase">
                              {g.nama}
                            </div>
                            <div className="text-xs text-[#475569] mt-0.5">
                              {g.kelompok} · {g.kelas || '-'} ·{' '}
                              <span className="capitalize">{g.jenis_kelamin}</span>
                            </div>
                          </div>
                          {isEdited && (
                            <span className="shrink-0 text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-300 font-semibold">
                              Belum Disimpan
                            </span>
                          )}
                        </div>

                        <select
                          value={pData.status}
                          onChange={(e) =>
                            handleStatusChange(g.id, e.target.value as PresensiStatus)
                          }
                          className={`w-full p-2.5 border rounded-xl text-xs font-semibold outline-none cursor-pointer transition ${
                            pData.status === 'Hadir'
                              ? 'bg-[#ECFDF5] text-[#047857] border-emerald-300'
                              : pData.status === 'Izin'
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-[#F0F9FF] text-[#475569] border-[#BAE6FD]'
                          }`}
                        >
                          <option value="Hadir">Hadir</option>
                          <option value="Izin">Izin</option>
                          <option value="Alpa / Belum Presensi">Alpa / Belum Presensi</option>
                        </select>

                        {pData.status === 'Izin' && (
                          <input
                            type="text"
                            placeholder="Tulis alasan izin / sakit..."
                            value={pData.alasan}
                            onChange={(e) => handleAlasanChange(g.id, e.target.value)}
                            className="w-full p-2.5 border border-[#BAE6FD] rounded-xl bg-white text-xs text-[#0F172A] placeholder:text-[#64748B] outline-none focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20"
                          />
                        )}
                      </div>
                    )
                  })
                )}
              </div>

              {/* Desktop Table (>= sm) */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead className="bg-[#F0F9FF] border-b border-[#BAE6FD] text-xs uppercase text-[#1E293B] font-bold">
                    <tr>
                      <th className="py-3 px-4 w-[32%]">NAMA GENERUS</th>
                      <th className="py-3 px-4 w-[20%]">KELOMPOK / KELAS</th>
                      <th className="py-3 px-4 w-[23%] min-w-[200px]">STATUS PRESENSI</th>
                      <th className="py-3 px-4 w-[25%] min-w-[180px]">ALASAN (JIKA IZIN)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-100">
                    {filteredGenerus.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-[#475569] text-sm">
                          Tidak ada data generus yang sesuai dengan filter.
                        </td>
                      </tr>
                    ) : (
                      filteredGenerus.map((g) => {
                        const pData = presensiMap[g.id] || {
                          status: 'Alpa / Belum Presensi',
                          alasan: '',
                        }
                        const savedData = savedPresensiMap[g.id] || {
                          status: 'Alpa / Belum Presensi',
                          alasan: '',
                        }
                        const isEdited =
                          pData.status !== savedData.status ||
                          (pData.alasan || '') !== (savedData.alasan || '')

                        return (
                          <tr
                            key={g.id}
                            className={`hover:bg-[#F0F9FF]/60 transition ${
                              isEdited ? 'bg-amber-50/60' : 'bg-white'
                            }`}
                          >
                            <td className="py-3 px-4">
                              <div className="font-bold text-[#0F172A] uppercase tracking-wide flex flex-wrap items-center gap-1.5">
                                <span>{g.nama}</span>
                                {isEdited && (
                                  <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-300 font-semibold">
                                    Belum Disimpan
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-[#475569] capitalize mt-0.5">
                                {g.jenis_kelamin}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-[#1E293B] font-medium whitespace-nowrap">
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F0F9FF] text-[#0369A1] border border-[#BAE6FD]">
                                {g.kelompok}
                              </span>
                              <div className="text-xs text-[#475569] mt-1">{g.kelas || '-'}</div>
                            </td>
                            <td className="py-3 px-4">
                              <select
                                value={pData.status}
                                onChange={(e) =>
                                  handleStatusChange(g.id, e.target.value as PresensiStatus)
                                }
                                className={`w-full p-2 border rounded-xl text-xs font-semibold outline-none cursor-pointer transition ${
                                  pData.status === 'Hadir'
                                    ? 'bg-[#ECFDF5] text-[#047857] border-emerald-300'
                                    : pData.status === 'Izin'
                                      ? 'bg-amber-50 text-amber-800 border-amber-300'
                                      : 'bg-[#F0F9FF] text-[#475569] border-[#BAE6FD]'
                                }`}
                              >
                                <option value="Hadir">Hadir</option>
                                <option value="Izin">Izin</option>
                                <option value="Alpa / Belum Presensi">Alpa / Belum Presensi</option>
                              </select>
                            </td>
                            <td className="py-3 px-4">
                              {pData.status === 'Izin' ? (
                                <input
                                  type="text"
                                  placeholder="Alasan izin..."
                                  value={pData.alasan}
                                  onChange={(e) => handleAlasanChange(g.id, e.target.value)}
                                  className="w-full p-2 border border-[#BAE6FD] rounded-xl bg-white text-xs text-[#0F172A] placeholder:text-[#64748B] outline-none focus:border-[#059669] focus:ring-2 focus:ring-emerald-500/20"
                                />
                              ) : (
                                <span className="text-xs text-[#94A3B8] italic">-</span>
                              )}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Sticky Save Bar saat ada perubahan belum disimpan */}
      {selectedAcara && unsavedIds.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 max-w-4xl mx-auto bg-[#0F172A]/95 text-white border border-slate-700 shadow-2xl rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 z-40 backdrop-blur">
          <div className="text-xs sm:text-sm">
            <span className="font-bold text-emerald-400">{unsavedIds.length} perubahan</span> belum
            disimpan ke database.
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={handleResetDraft}
              disabled={savingAll}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Batal
            </button>
            <button
              type="button"
              onClick={handleSaveAllChanges}
              disabled={savingAll}
              className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#059669] hover:bg-[#047857] text-white transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingAll ? 'Menyimpan...' : 'Simpan Semua Perubahan'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
