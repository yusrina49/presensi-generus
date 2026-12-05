'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import {
  ArrowLeft,
  Search,
  Download,
  Save,
  CheckCheck,
  UserX,
  RotateCcw,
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
  const [savingId, setSavingId] = useState<string | null>(null)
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
    fetchAcara()
  }, [fetchAcara])

  useEffect(() => {
    if (selectedAcara) {
      fetchRekapData()
    }
  }, [selectedAcara, fetchRekapData])

  const unsavedIds = useMemo(() => {
    return Object.keys(presensiMap).filter((id) => {
      const draft = presensiMap[id]
      const saved = savedPresensiMap[id] || { status: 'Alpa / Belum Presensi', alasan: '' }
      return draft.status !== saved.status || (draft.alasan || '') !== (saved.alasan || '')
    })
  }, [presensiMap, savedPresensiMap])

  // Peringatan saat menutup / me-refresh tab jika ada perubahan belum disimpan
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

  const handleSavePresensi = async (generusId: string) => {
    if (!selectedAcara) return
    setSavingId(generusId)
    setFeedbackMsg(null)

    const item = presensiMap[generusId]
    if (!item) {
      setSavingId(null)
      return
    }

    if (item.status === 'Alpa / Belum Presensi') {
      if (item.id) {
        const { error } = await supabase.from('presensi').delete().eq('id', item.id)
        if (error) {
          setFeedbackMsg({ type: 'error', text: `Gagal menghapus presensi: ${error.message}` })
        } else {
          setFeedbackMsg({ type: 'success', text: 'Status dikembalikan ke Alpa / Belum Presensi.' })
          await fetchRekapData()
        }
      }
    } else {
      const { error } = await supabase.from('presensi').upsert(
        {
          generus_id: generusId,
          acara_id: selectedAcara,
          status: item.status,
          alasan: item.status === 'Izin' ? item.alasan.trim() || null : null,
          metode: 'Manual Admin',
        },
        { onConflict: 'generus_id, acara_id' }
      )

      if (error) {
        setFeedbackMsg({ type: 'error', text: `Gagal menyimpan presensi: ${error.message}` })
      } else {
        setFeedbackMsg({ type: 'success', text: 'Data presensi berhasil disimpan.' })
        await fetchRekapData()
      }
    }

    setSavingId(null)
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
    <div className="min-h-screen bg-slate-900 text-stone-800 p-4 sm:p-6 pb-24">
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" /> Kembali ke Panel Admin
          </Link>

          {unsavedIds.length > 0 && (
            <span className="text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-400/40 px-3 py-1 rounded-full">
              {unsavedIds.length} perubahan belum disimpan
            </span>
          )}
        </div>

        {/* Header & Filter Controls */}
        <div className="bg-white p-4 sm:p-5 rounded-xl shadow-sm border border-gray-100 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-gray-800">Edit Rekap Presensi</h1>
              <p className="text-xs sm:text-sm text-gray-500">
                Kelola dan ubah status presensi generus secara manual.
              </p>
            </div>

            {selectedAcara && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleBulkStatus('Hadir')}
                  disabled={filteredGenerus.length === 0 || loading}
                  className="px-3 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs sm:text-sm font-medium hover:bg-emerald-100 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCheck className="w-4 h-4" />
                  Set Semua Hadir
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkStatus('Alpa / Belum Presensi')}
                  disabled={filteredGenerus.length === 0 || loading}
                  className="px-3 py-2 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs sm:text-sm font-medium hover:bg-slate-200 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <UserX className="w-4 h-4" />
                  Set Semua Alpa
                </button>
                <button
                  type="button"
                  onClick={handleSaveAllChanges}
                  disabled={savingAll || unsavedIds.length === 0}
                  className="px-3.5 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-blue-700 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingAll ? 'Menyimpan...' : `Simpan (${unsavedIds.length})`}
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3.5 py-2 bg-emerald-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-emerald-700 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Export Excel
                </button>
              </div>
            )}
          </div>

          {feedbackMsg && (
            <div
              className={`px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-medium border ${
                feedbackMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-800 border-red-200'
              }`}
            >
              {feedbackMsg.text}
            </div>
          )}

          {/* Filter Dropdowns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">Pilih Acara</label>
              <select
                value={selectedAcara}
                onChange={(e) => handleAcaraChange(e.target.value)}
                className="w-full p-2.5 border rounded-lg bg-gray-50 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500 font-medium cursor-pointer"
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
              <label className="block text-xs font-semibold text-gray-500 mb-1">Filter Kelompok</label>
              <select
                value={selectedKelompok}
                onChange={(e) => setSelectedKelompok(e.target.value)}
                className="w-full p-2.5 border rounded-lg bg-gray-50 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="Semua">Semua Kelompok</option>
                <option value="GONJEN 1">GONJEN 1</option>
                <option value="GONJEN 2">GONJEN 2</option>
                <option value="KEMBARAN">KEMBARAN</option>
                <option value="SEMBUNG">SEMBUNG</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">
                Filter Jenis Kelamin
              </label>
              <select
                value={selectedJK}
                onChange={(e) => setSelectedJK(e.target.value)}
                className="w-full p-2.5 border rounded-lg bg-gray-50 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="Semua">Semua Jenis Kelamin</option>
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">
                Filter Status Kehadiran
              </label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full p-2.5 border rounded-lg bg-gray-50 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer font-medium"
              >
                <option value="Semua">Semua Status</option>
                <option value="Hadir">Hadir</option>
                <option value="Izin">Izin</option>
                <option value="Alpa / Belum Presensi">Alpa / Belum Presensi</option>
              </select>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Cari nama atau kelas..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border rounded-lg text-xs sm:text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Stats Cards */}
        {selectedAcara && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white p-3 rounded-xl border border-gray-100">
              <p className="text-xs text-gray-500 font-medium">Total Generus</p>
              <p className="text-lg font-bold text-gray-900 mt-0.5">{stats.total}</p>
            </div>
            <div className="bg-white p-3 rounded-xl border border-gray-100">
              <p className="text-xs text-gray-500 font-medium">Hadir</p>
              <p className="text-lg font-bold text-green-600 mt-0.5">{stats.hadir}</p>
            </div>
            <div className="bg-white p-3 rounded-xl border border-gray-100">
              <p className="text-xs text-gray-500 font-medium">Izin</p>
              <p className="text-lg font-bold text-amber-600 mt-0.5">{stats.izin}</p>
            </div>
            <div className="bg-white p-3 rounded-xl border border-gray-100">
              <p className="text-xs text-gray-500 font-medium">Alpa</p>
              <p className="text-lg font-bold text-gray-500 mt-0.5">{stats.alpa}</p>
            </div>
            <div className="bg-white p-3 rounded-xl border border-gray-100 col-span-2 sm:col-span-1">
              <p className="text-xs text-gray-500 font-medium">Persentase</p>
              <p className="text-lg font-bold text-blue-600 mt-0.5">{stats.persentase}%</p>
            </div>
          </div>
        )}

        {/* Data List: Kartu di Mobile (< sm), Tabel di Desktop (>= sm) */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          {!selectedAcara ? (
            <div className="p-8 text-center text-gray-400 text-sm">
              Silakan pilih acara terlebih dahulu untuk mengedit presensi.
            </div>
          ) : loading ? (
            <div className="p-8 text-center text-gray-500 text-sm">Memuat data presensi...</div>
          ) : (
            <>
              {/* Mobile Cards (< sm) */}
              <div className="sm:hidden divide-y divide-gray-100">
                {filteredGenerus.length === 0 ? (
                  <div className="p-8 text-center text-gray-400 text-sm">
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
                        className={`p-4 space-y-3 ${isEdited ? 'bg-amber-50/60' : 'bg-white'}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-gray-900 uppercase">{g.nama}</div>
                            <div className="text-xs text-gray-500">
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
                          className={`w-full p-2.5 border rounded-lg text-xs font-semibold outline-none ${
                            pData.status === 'Hadir'
                              ? 'bg-green-50 text-green-700 border-green-200'
                              : pData.status === 'Izin'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-gray-50 text-gray-600 border-gray-200'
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
                            className="w-full p-2.5 border rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        )}

                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleSavePresensi(g.id)}
                            disabled={savingId === g.id || !isEdited}
                            className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingId === g.id ? 'Menyimpan...' : 'Simpan Baris'}
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Desktop Table (>= sm) */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-gray-50 border-b text-xs uppercase text-gray-700 font-bold">
                    <tr>
                      <th className="p-3">NAMA GENERUS</th>
                      <th className="p-3">KELOMPOK / KELAS</th>
                      <th className="p-3 min-w-[200px]">STATUS PRESENSI</th>
                      <th className="p-3 min-w-[180px]">ALASAN (JIKA IZIN)</th>
                      <th className="p-3 text-center">AKSI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredGenerus.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-gray-400 text-sm">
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
                            className={`hover:bg-gray-50/60 transition ${
                              isEdited ? 'bg-amber-50/50' : ''
                            }`}
                          >
                            <td className="p-3">
                              <div className="font-bold text-gray-900 uppercase tracking-wide flex flex-wrap items-center gap-1.5">
                                <span>{g.nama}</span>
                                {isEdited && (
                                  <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded border border-amber-300 font-semibold">
                                    Belum Disimpan
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-gray-500 capitalize">
                                {g.jenis_kelamin}
                              </div>
                            </td>
                            <td className="p-3 text-gray-700 font-medium whitespace-nowrap">
                              <div>{g.kelompok}</div>
                              <div className="text-xs text-gray-500">{g.kelas || '-'}</div>
                            </td>
                            <td className="p-3">
                              <select
                                value={pData.status}
                                onChange={(e) =>
                                  handleStatusChange(g.id, e.target.value as PresensiStatus)
                                }
                                className={`w-full p-2 border rounded-lg text-xs font-semibold outline-none cursor-pointer ${
                                  pData.status === 'Hadir'
                                    ? 'bg-green-50 text-green-700 border-green-200'
                                    : pData.status === 'Izin'
                                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                                      : 'bg-gray-50 text-gray-600 border-gray-200'
                                }`}
                              >
                                <option value="Hadir">Hadir</option>
                                <option value="Izin">Izin</option>
                                <option value="Alpa / Belum Presensi">Alpa / Belum Presensi</option>
                              </select>
                            </td>
                            <td className="p-3">
                              {pData.status === 'Izin' ? (
                                <input
                                  type="text"
                                  placeholder="Alasan izin..."
                                  value={pData.alasan}
                                  onChange={(e) => handleAlasanChange(g.id, e.target.value)}
                                  className="w-full p-2 border rounded-lg text-xs outline-none focus:ring-1 focus:ring-blue-500"
                                />
                              ) : (
                                <span className="text-xs text-gray-400 italic">-</span>
                              )}
                            </td>
                            <td className="p-3 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleSavePresensi(g.id)}
                                disabled={savingId === g.id || !isEdited}
                                className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-40 inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                                title={isEdited ? 'Simpan Baris Ini' : 'Tidak Ada Perubahan'}
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>{savingId === g.id ? 'Menyimpan...' : 'Simpan'}</span>
                              </button>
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
        </div>
      </div>

      {/* Sticky Save Bar saat ada perubahan belum disimpan */}
      {selectedAcara && unsavedIds.length > 0 && (
        <div className="fixed bottom-4 inset-x-4 max-w-4xl mx-auto bg-slate-950/95 text-white border border-slate-700 shadow-2xl rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 z-40 backdrop-blur">
          <div className="text-xs sm:text-sm">
            <span className="font-bold text-amber-400">{unsavedIds.length} perubahan</span> belum
            disimpan ke database.
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={handleResetDraft}
              disabled={savingAll}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Batal
            </button>
            <button
              type="button"
              onClick={handleSaveAllChanges}
              disabled={savingAll}
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingAll ? 'Menyimpan...' : 'Simpan Semua Perubahan'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
