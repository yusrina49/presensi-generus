'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import {
  ArrowLeft,
  Search,
  Download,
  Printer,
  CalendarDays,
  TableProperties,
  Filter,
  Users,
  FileSpreadsheet,
} from 'lucide-react'
import * as XLSX from 'xlsx'

type AcaraItem = {
  id: string
  nama_acara: string
  tanggal: string
  lokasi?: string
  koor?: string
}

type GenerusItem = {
  id: string
  nama: string
  kelas: string
  kelompok: string
  jenis_kelamin: string
}

type PresensiEntry = {
  status: 'Hadir' | 'Izin' | 'Alpa / Belum Presensi'
  alasan: string
  metode: string
}

type PresensiRow = {
  [acaraId: string]: 'H' | 'I' | 'A'
}

export default function RekapPage() {
  const supabase = useMemo(() => createClient(), [])
  const [viewMode, setViewMode] = useState<'acara' | 'tahunan'>('acara')

  const [acaraList, setAcaraList] = useState<AcaraItem[]>([])
  const [selectedAcara, setSelectedAcara] = useState<string>('')
  const [generusList, setGenerusList] = useState<GenerusItem[]>([])
  const [presensiMap, setPresensiMap] = useState<Record<string, PresensiEntry>>({})
  const [presensiGrid, setPresensiGrid] = useState<Record<string, PresensiRow>>({})

  const [selectedKelompok, setSelectedKelompok] = useState<string>('Semua')
  const [selectedJK, setSelectedJK] = useState<string>('Semua')
  const [selectedStatus, setSelectedStatus] = useState<string>('Semua')
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(false)

  const selectedAcaraObj = useMemo(
    () => acaraList.find((acara) => acara.id === selectedAcara) ?? null,
    [acaraList, selectedAcara],
  )

  const fetchAcara = useCallback(async () => {
    const { data } = await supabase
      .from('acara')
      .select('*')
      .order('tanggal', { ascending: true })

    if (data) {
      setAcaraList(data as AcaraItem[])
      if (data.length > 0 && !selectedAcara) {
        setSelectedAcara(data[0].id)
      }
    }
  }, [supabase, selectedAcara])

  // Ambil data untuk Mode Per Acara
  const fetchRekapData = useCallback(async () => {
    if (!selectedAcara) return

    setLoading(true)

    const { data: generusData } = await supabase
      .from('generus')
      .select('*')
      .order('kelompok', { ascending: true })
      .order('nama', { ascending: true })

    const { data: presensiData } = await supabase
      .from('presensi')
      .select('*')
      .eq('acara_id', selectedAcara)

    if (generusData) {
      setGenerusList(generusData as GenerusItem[])

      const nextMap: Record<string, PresensiEntry> = {}
      generusData.forEach((generus) => {
        nextMap[generus.id] = {
          status: 'Alpa / Belum Presensi',
          alasan: '-',
          metode: '-',
        }
      })

      if (presensiData) {
        presensiData.forEach((entry) => {
          let currentStatus: PresensiEntry['status'] = 'Alpa / Belum Presensi'

          if (
            entry.status === 'sakit' ||
            entry.status === 'Sakit' ||
            entry.status === 'izin' ||
            entry.status === 'Izin'
          ) {
            currentStatus = 'Izin'
          } else if (entry.status === 'hadir' || entry.status === 'Hadir') {
            currentStatus = 'Hadir'
          }

          nextMap[entry.generus_id] = {
            status: currentStatus,
            alasan: entry.alasan || '-',
            metode: entry.metode || 'Manual',
          }
        })
      }

      setPresensiMap(nextMap)
    }

    setLoading(false)
  }, [selectedAcara, supabase])

  // Ambil data untuk Mode Tahunan (Matriks Semua Acara)
  const fetchDataTahunan = useCallback(async () => {
    setLoading(true)

    const { data: acaraData } = await supabase
      .from('acara')
      .select('id, nama_acara, tanggal')
      .order('tanggal', { ascending: true })

    const { data: generusData } = await supabase
      .from('generus')
      .select('*')
      .order('kelompok', { ascending: true })
      .order('nama', { ascending: true })

    const { data: semuaPresensi } = await supabase
      .from('presensi')
      .select('generus_id, acara_id, status')

    if (acaraData) setAcaraList(acaraData as AcaraItem[])
    if (generusData) setGenerusList(generusData as GenerusItem[])

    if (generusData && semuaPresensi) {
      const gridMap: Record<string, PresensiRow> = {}

      generusData.forEach((g) => {
        gridMap[g.id] = {}
      })

      semuaPresensi.forEach((p) => {
        if (!gridMap[p.generus_id]) {
          gridMap[p.generus_id] = {}
        }

        let shortStatus: 'H' | 'I' | 'A' = 'A'
        const st = (p.status || '').toLowerCase()
        if (st === 'hadir') {
          shortStatus = 'H'
        } else if (st === 'izin' || st === 'sakit') {
          shortStatus = 'I'
        }

        gridMap[p.generus_id][p.acara_id] = shortStatus
      })

      setPresensiGrid(gridMap)
    }

    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchAcara()
  }, [fetchAcara])

  useEffect(() => {
    if (viewMode === 'acara' && selectedAcara) {
      fetchRekapData()
    } else if (viewMode === 'tahunan') {
      fetchDataTahunan()
    }
  }, [viewMode, selectedAcara, fetchRekapData, fetchDataTahunan])

  // Filter Generus
  const filteredGenerus = generusList.filter((generus) => {
    const statusGenerus = presensiMap[generus.id]?.status || 'Alpa / Belum Presensi'
    const matchKelompok = selectedKelompok === 'Semua' || generus.kelompok === selectedKelompok
    const matchJK = selectedJK === 'Semua' || generus.jenis_kelamin === selectedJK
    const matchStatus = viewMode === 'tahunan' || selectedStatus === 'Semua' || statusGenerus === selectedStatus
    const matchSearch =
      generus.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (generus.kelas || '').toLowerCase().includes(searchQuery.toLowerCase())

    return matchKelompok && matchJK && matchStatus && matchSearch
  })

  // Statistik Mode Acara
  const totalGenerus = filteredGenerus.length
  let totalHadir = 0
  let totalIzin = 0
  let totalAlpa = 0

  filteredGenerus.forEach((generus) => {
    const status = presensiMap[generus.id]?.status
    if (status === 'Hadir') totalHadir += 1
    else if (status === 'Izin') totalIzin += 1
    else totalAlpa += 1
  })

  const persentaseHadir = totalGenerus > 0 ? ((totalHadir / totalGenerus) * 100).toFixed(1) : '0'

  // Export Excel
  const handleExportExcel = () => {
    if (viewMode === 'acara') {
      if (!selectedAcaraObj) {
        alert('Pilih acara terlebih dahulu!')
        return
      }

      const dataToExport = filteredGenerus.map((generus, index) => {
        const pData = presensiMap[generus.id] || {
          status: 'Alpa / Belum Presensi',
          alasan: '-',
          metode: '-',
        }

        return {
          No: index + 1,
          'Nama Lengkap': generus.nama,
          'Jenis Kelamin': generus.jenis_kelamin,
          Kelompok: generus.kelompok,
          'Kelas / Tingkat': generus.kelas,
          'Status Kehadiran': pData.status,
          'Alasan (Izin)': pData.alasan,
          'Metode Presensi': pData.metode,
        }
      })

      const worksheet = XLSX.utils.json_to_sheet(dataToExport)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap Presensi')

      const namaAcaraClean = selectedAcaraObj.nama_acara.replace(/[^a-zA-Z0-9]/g, '_')
      XLSX.writeFile(workbook, `Rekap_Presensi_${namaAcaraClean}_${selectedAcaraObj.tanggal}.xlsx`)
    } else {
      const dataToExport = filteredGenerus.map((generus, index) => {
        const rowData: Record<string, any> = {
          No: index + 1,
          'Nama Lengkap': generus.nama,
          'Jenis Kelamin': generus.jenis_kelamin,
          Kelompok: generus.kelompok,
          'Kelas / Tingkat': generus.kelas,
        }

        let hadirCount = 0
        acaraList.forEach((acara) => {
          const st = presensiGrid[generus.id]?.[acara.id] || 'A'
          rowData[acara.nama_acara] = st
          if (st === 'H') hadirCount += 1
        })

        const totalAcara = acaraList.length
        rowData['Persentase Kehadiran'] =
          totalAcara > 0 ? `${((hadirCount / totalAcara) * 100).toFixed(1)}%` : '0%'

        return rowData
      })

      const worksheet = XLSX.utils.json_to_sheet(dataToExport)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap Tahunan')
      XLSX.writeFile(workbook, `Rekap_Presensi_Tahunan.xlsx`)
    }
  }

  const handlePrintPDF = () => {
    window.print()
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-emerald-50/30 to-slate-100 print:bg-white print:p-0">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-5 pb-12 space-y-5 print:max-w-none print:p-0 print:m-0">
        <style jsx global>{`
          @media print {
            @page {
              size: A4 ${viewMode === 'tahunan' ? 'landscape' : 'portrait'};
              margin: 10mm;
            }
            body {
              background-color: white !important;
              color: black !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            body * {
              visibility: hidden;
            }
            #print-area,
            #print-area * {
              visibility: visible;
            }
            #print-area {
              position: absolute;
              left: 0;
              top: 0;
              width: 100%;
            }
            .no-print {
              display: none !important;
            }
            .print-border-table th,
            .print-border-table td {
              border: 1px solid #d1d5db !important;
            }
          }
        `}</style>

        {/* Top Bar Selaras dengan Panel Admin */}
        <div className="no-print bg-white/95 backdrop-blur border border-slate-200/80 rounded-2xl px-4 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-emerald-700 transition"
          >
            <ArrowLeft className="w-4 h-4" /> Kembali ke Beranda
          </Link>

          <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            <button
              onClick={() => setViewMode('acara')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                viewMode === 'acara'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-4 h-4" /> Rekap Per Acara
            </button>
            <button
              onClick={() => setViewMode('tahunan')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                viewMode === 'tahunan'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <TableProperties className="w-4 h-4" /> Rekap Matriks Tahunan (H/I/A)
            </button>
          </div>
        </div>

        {/* Header & Filter Card */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200/80 space-y-5 no-print">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-700 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {viewMode === 'acara'
                    ? 'Rekap Presensi Per Acara'
                    : 'Rekap Kehadiran Tahunan (Semua Acara)'}
                </h1>
                <p className="text-sm text-slate-500">
                  {viewMode === 'acara'
                    ? 'Laporan ringkasan dan persentase kehadiran generus per acara.'
                    : 'Matriks kehadiran seluruh generus (H = Hadir, I = Izin/Sakit, A = Alpa).'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleExportExcel}
                className="px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-xs sm:text-sm font-semibold hover:bg-emerald-700 transition flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Download className="w-4 h-4" /> Export Excel
              </button>
              <button
                onClick={handlePrintPDF}
                className="px-4 py-2.5 bg-white text-slate-700 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold hover:bg-slate-50 transition flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" /> Cetak / PDF
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 pt-1">
            {viewMode === 'acara' && (
              <div className="sm:col-span-2 lg:col-span-12">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-emerald-600" /> Pilih Acara
                </label>
                <select
                  value={selectedAcara}
                  onChange={(e) => setSelectedAcara(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50/70 text-xs sm:text-sm outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 font-medium text-slate-800 cursor-pointer"
                >
                  <option value="">-- Pilih Acara --</option>
                  {acaraList.map((acara) => (
                    <option key={acara.id} value={acara.id}>
                      {acara.nama_acara} - {acara.tanggal}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={viewMode === 'acara' ? 'lg:col-span-4' : 'lg:col-span-4'}>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1.5">
                <Filter className="w-3.5 h-3.5 text-emerald-600" /> Kelompok
              </label>
              <select
                value={selectedKelompok}
                onChange={(e) => setSelectedKelompok(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50/70 text-xs sm:text-sm outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-slate-800 cursor-pointer"
              >
                <option value="Semua">Semua Kelompok</option>
                <option value="GONJEN 1">GONJEN 1</option>
                <option value="GONJEN 2">GONJEN 2</option>
                <option value="KEMBARAN">KEMBARAN</option>
                <option value="SEMBUNG">SEMBUNG</option>
              </select>
            </div>

            <div className={viewMode === 'acara' ? 'lg:col-span-4' : 'lg:col-span-4'}>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-1.5">
                <Users className="w-3.5 h-3.5 text-emerald-600" /> Jenis Kelamin
              </label>
              <select
                value={selectedJK}
                onChange={(e) => setSelectedJK(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50/70 text-xs sm:text-sm outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-slate-800 cursor-pointer"
              >
                <option value="Semua">Semua Jenis Kelamin</option>
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>

            {viewMode === 'acara' && (
              <div className="lg:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Status Kehadiran
                </label>
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50/70 text-xs sm:text-sm outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-slate-800 cursor-pointer font-medium"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Hadir">Hadir</option>
                  <option value="Izin">Izin</option>
                  <option value="Alpa / Belum Presensi">Alpa / Belum Presensi</option>
                </select>
              </div>
            )}

            <div className={viewMode === 'acara' ? 'sm:col-span-2 lg:col-span-12' : 'sm:col-span-2 lg:col-span-4'}>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Cari Generus / Kelas
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari nama atau kelas generus..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 border border-slate-200 rounded-xl bg-slate-50/70 text-xs sm:text-sm outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-slate-800"
                />
              </div>
            </div>
          </div>
        </div>

        {/* AREA TAMPILAN PRINT / KONTEN UTAMA */}
        <div id="print-area" className="space-y-4">
          {viewMode === 'acara' ? (
            <>
              {selectedAcaraObj && (
                <div className="hidden print:block mb-4">
                  <div className="border-t-2 border-b-2 border-gray-800 py-3 mb-4 text-center">
                    <h1 className="text-xl font-black tracking-wide text-gray-900 uppercase">
                      LAPORAN REKAPITULASI PRESENSI
                    </h1>
                  </div>

                  <div className="grid grid-cols-2 gap-y-1.5 text-xs text-gray-800 font-medium mb-4">
                    <div>
                      <span className="font-bold">Nama Acara:</span>{' '}
                      {selectedAcaraObj.nama_acara?.toUpperCase()}
                    </div>
                    <div>
                      <span className="font-bold">Tanggal:</span> {selectedAcaraObj.tanggal}
                    </div>
                    <div>
                      <span className="font-bold">Lokasi:</span> {selectedAcaraObj.lokasi || '-'}
                    </div>
                    <div>
                      <span className="font-bold">Koordinator:</span> {selectedAcaraObj.koor || '-'}
                    </div>
                  </div>
                </div>
              )}

              {selectedAcara && (
                <div className="space-y-4 mb-4">
                  {/* Statistik Utama */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 print:grid-cols-5 print:gap-2">
                    <div className="bg-white p-3.5 rounded-2xl print:rounded-lg shadow-sm border border-slate-200/80 flex flex-col justify-between">
                      <p className="text-[11px] text-slate-500 font-semibold leading-tight">
                        Total Generus
                      </p>
                      <p className="text-xl print:text-base font-bold text-slate-900 mt-1">
                        {totalGenerus}
                      </p>
                    </div>

                    <div className="bg-white p-3.5 rounded-2xl print:rounded-lg shadow-sm border border-emerald-200/70 flex flex-col justify-between">
                      <p className="text-[11px] text-emerald-700 font-semibold leading-tight">Hadir</p>
                      <p className="text-xl print:text-base font-bold text-emerald-600 mt-1">
                        {totalHadir}
                      </p>
                    </div>

                    <div className="bg-white p-3.5 rounded-2xl print:rounded-lg shadow-sm border border-amber-200/70 flex flex-col justify-between">
                      <p className="text-[11px] text-amber-700 font-semibold leading-tight">Izin</p>
                      <p className="text-xl print:text-base font-bold text-amber-600 mt-1">
                        {totalIzin}
                      </p>
                    </div>

                    <div className="bg-white p-3.5 rounded-2xl print:rounded-lg shadow-sm border border-rose-200/70 flex flex-col justify-between">
                      <p className="text-[11px] text-rose-700 font-semibold leading-tight">Alpa</p>
                      <p className="text-xl print:text-base font-bold text-rose-600 mt-1">
                        {totalAlpa}
                      </p>
                    </div>

                    <div className="col-span-2 sm:col-span-1 bg-white p-3.5 rounded-2xl print:rounded-lg shadow-sm border border-sky-200/70 flex flex-col justify-between">
                      <p className="text-[11px] text-sky-700 font-semibold leading-tight">
                        Persentase
                      </p>
                      <p className="text-xl print:text-base font-bold text-sky-600 mt-1">
                        {persentaseHadir}%
                      </p>
                    </div>
                  </div>

                  {/* Rincian L, P & Kelompok */}
                  {(() => {
                    const listL = filteredGenerus.filter(
                      (g) => g.jenis_kelamin?.toLowerCase() === 'laki-laki',
                    )
                    const totalL = listL.length
                    const hadirL = listL.filter((g) => presensiMap[g.id]?.status === 'Hadir').length
                    const izinL = listL.filter((g) => presensiMap[g.id]?.status === 'Izin').length
                    const alpaL = listL.filter(
                      (g) => presensiMap[g.id]?.status === 'Alpa / Belum Presensi',
                    ).length
                    const persentaseL = totalL > 0 ? ((hadirL / totalL) * 100).toFixed(1) : '0'

                    const listP = filteredGenerus.filter(
                      (g) => g.jenis_kelamin?.toLowerCase() === 'perempuan',
                    )
                    const totalP = listP.length
                    const hadirP = listP.filter((g) => presensiMap[g.id]?.status === 'Hadir').length
                    const izinP = listP.filter((g) => presensiMap[g.id]?.status === 'Izin').length
                    const alpaP = listP.filter(
                      (g) => presensiMap[g.id]?.status === 'Alpa / Belum Presensi',
                    ).length
                    const persentaseP = totalP > 0 ? ((hadirP / totalP) * 100).toFixed(1) : '0'

                    const daftarKelompok = Array.from(
                      new Set(generusList.map((g) => g.kelompok)),
                    ).filter(Boolean)

                    return (
                      <div className="space-y-3 pt-0.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-2.5">
                            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                              <span className="text-xs font-bold text-slate-800 uppercase">
                                Laki-laki (L)
                              </span>
                              <span className="text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-100 px-2.5 py-0.5 rounded-full">
                                {persentaseL}% (Total: {totalL})
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-2 text-center text-xs">
                              <div className="bg-emerald-50/70 p-2 rounded-xl border border-emerald-100">
                                <span className="text-emerald-700 block text-[10px]">Hadir</span>
                                <span className="font-bold text-emerald-700">{hadirL}</span>
                              </div>
                              <div className="bg-amber-50/70 p-2 rounded-xl border border-amber-100">
                                <span className="text-amber-700 block text-[10px]">Izin</span>
                                <span className="font-bold text-amber-700">{izinL}</span>
                              </div>
                              <div className="bg-rose-50/70 p-2 rounded-xl border border-rose-100">
                                <span className="text-rose-700 block text-[10px]">Alpa</span>
                                <span className="font-bold text-rose-700">{alpaL}</span>
                              </div>
                              <div className="bg-sky-50/70 p-2 rounded-xl border border-sky-100">
                                <span className="text-sky-700 block text-[10px] font-semibold">
                                  Persen
                                </span>
                                <span className="font-bold text-sky-700">{persentaseL}%</span>
                              </div>
                            </div>
                          </div>

                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-2.5">
                            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
                              <span className="text-xs font-bold text-slate-800 uppercase">
                                Perempuan (P)
                              </span>
                              <span className="text-xs font-semibold text-pink-700 bg-pink-50 border border-pink-100 px-2.5 py-0.5 rounded-full">
                                {persentaseP}% (Total: {totalP})
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-2 text-center text-xs">
                              <div className="bg-emerald-50/70 p-2 rounded-xl border border-emerald-100">
                                <span className="text-emerald-700 block text-[10px]">Hadir</span>
                                <span className="font-bold text-emerald-700">{hadirP}</span>
                              </div>
                              <div className="bg-amber-50/70 p-2 rounded-xl border border-amber-100">
                                <span className="text-amber-700 block text-[10px]">Izin</span>
                                <span className="font-bold text-amber-700">{izinP}</span>
                              </div>
                              <div className="bg-rose-50/70 p-2 rounded-xl border border-rose-100">
                                <span className="text-rose-700 block text-[10px]">Alpa</span>
                                <span className="font-bold text-rose-700">{alpaP}</span>
                              </div>
                              <div className="bg-pink-50/70 p-2 rounded-xl border border-pink-100">
                                <span className="text-pink-700 block text-[10px] font-semibold">
                                  Persen
                                </span>
                                <span className="font-bold text-pink-700">{persentaseP}%</span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {selectedKelompok === 'Semua' && (
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
                            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide border-b border-slate-100 pb-2">
                              Rincian Per Kelompok
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                              {daftarKelompok.map((kelompok) => {
                                const listKeluarga = generusList.filter(
                                  (g) =>
                                    g.kelompok === kelompok &&
                                    (selectedJK === 'Semua' || g.jenis_kelamin === selectedJK),
                                )
                                const totalK = listKeluarga.length
                                const hadirK = listKeluarga.filter(
                                  (g) => presensiMap[g.id]?.status === 'Hadir',
                                ).length
                                const izinK = listKeluarga.filter(
                                  (g) => presensiMap[g.id]?.status === 'Izin',
                                ).length
                                const alpaK = listKeluarga.filter(
                                  (g) => presensiMap[g.id]?.status === 'Alpa / Belum Presensi',
                                ).length
                                const persentaseK =
                                  totalK > 0 ? ((hadirK / totalK) * 100).toFixed(1) : '0'

                                return (
                                  <div
                                    key={kelompok}
                                    className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/70 space-y-2"
                                  >
                                    <div className="flex justify-between items-center">
                                      <span className="text-xs font-bold text-slate-800">
                                        {kelompok}
                                      </span>
                                      <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-md">
                                        {persentaseK}%
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-600 grid grid-cols-2 gap-y-1 pt-1.5 border-t border-slate-200/70">
                                      <div>
                                        Total:{' '}
                                        <span className="font-semibold text-slate-800">
                                          {totalK}
                                        </span>
                                      </div>
                                      <div>
                                        Hadir:{' '}
                                        <span className="font-semibold text-emerald-600">
                                          {hadirK}
                                        </span>
                                      </div>
                                      <div>
                                        Izin:{' '}
                                        <span className="font-semibold text-amber-600">
                                          {izinK}
                                        </span>
                                      </div>
                                      <div>
                                        Alpa:{' '}
                                        <span className="font-semibold text-rose-600">
                                          {alpaK}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })()}
                </div>
              )}

              {/* Tabel Detail Acara */}
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
                {!selectedAcara ? (
                  <div className="p-10 text-center text-slate-500 text-sm">
                    Silakan pilih acara terlebih dahulu untuk melihat rekap kehadiran.
                  </div>
                ) : loading ? (
                  <div className="p-10 text-center text-slate-500 text-sm">
                    Memuat data rekap...
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[68vh]">
                    <table className="w-full text-left text-sm print:text-xs print-border-table border-collapse">
                      <thead className="bg-slate-50 print:bg-white border-b border-slate-200 text-xs uppercase text-slate-700 font-bold sticky top-0 z-10">
                        <tr>
                          <th className="p-3.5 border-slate-200 w-2/5">NAMA GENERUS</th>
                          <th className="p-3.5 border-slate-200 w-1/4">KELOMPOK / KELAS</th>
                          <th className="p-3.5 border-slate-200 w-1/5">STATUS KEHADIRAN</th>
                          <th className="p-3.5 border-slate-200">ALASAN (IZIN / SAKIT)</th>
                          <th className="p-3.5 border-slate-200 text-center no-print">METODE</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredGenerus.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-10 text-center text-slate-400 text-sm">
                              Tidak ada data generus yang sesuai dengan filter.
                            </td>
                          </tr>
                        ) : (
                          filteredGenerus.map((generus) => {
                            const pData = presensiMap[generus.id] || {
                              status: 'Alpa / Belum Presensi',
                              alasan: '-',
                              metode: '-',
                            }

                            return (
                              <tr key={generus.id} className="hover:bg-emerald-50/30 transition">
                                <td className="p-3.5 border-slate-200">
                                  <div className="font-bold text-slate-900 uppercase tracking-wide">
                                    {generus.nama}
                                  </div>
                                  <div className="text-xs text-slate-500 capitalize">
                                    {generus.jenis_kelamin}
                                  </div>
                                </td>
                                <td className="p-3.5 border-slate-200 text-slate-700 font-medium">
                                  <div>{generus.kelompok}</div>
                                  <div className="text-xs text-slate-500">{generus.kelas}</div>
                                </td>
                                <td className="p-3.5 border-slate-200">
                                  <span
                                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                                      pData.status === 'Hadir'
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : pData.status === 'Izin'
                                          ? 'bg-amber-100 text-amber-700'
                                          : 'bg-rose-50 text-rose-600 border border-rose-200/70'
                                    }`}
                                  >
                                    {pData.status}
                                  </span>
                                </td>
                                <td className="p-3.5 border-slate-200 text-slate-700 text-xs">
                                  {pData.alasan}
                                </td>
                                <td className="p-3.5 border-slate-200 text-center text-xs text-slate-400 font-mono no-print">
                                  {pData.metode}
                                </td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="hidden print:block mb-4 text-center">
                <h1 className="text-lg font-black tracking-wide text-gray-900 uppercase">
                  LAPORAN REKAPITULASI PRESENSI TAHUNAN
                </h1>
                <p className="text-xs text-gray-600">
                  Keterangan: H = Hadir, I = Izin/Sakit, A = Alpa/Belum Presensi
                </p>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
                {loading ? (
                  <div className="p-10 text-center text-slate-500 text-sm">
                    Memuat data rekap tahunan...
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[68vh]">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-700 font-bold sticky top-0 z-20">
                        <tr>
                          <th className="p-3 border-r border-slate-200 sticky left-0 bg-slate-50 z-30">
                            Nama Generus
                          </th>
                          <th className="p-3 border-r border-slate-200">Kelompok</th>
                          {acaraList.map((acara) => (
                            <th
                              key={acara.id}
                              className="p-3 border-r border-slate-200 text-center min-w-[100px]"
                              title={acara.nama_acara}
                            >
                              <div className="truncate max-w-[120px]">{acara.nama_acara}</div>
                              <div className="text-[10px] text-slate-400 font-normal">
                                {acara.tanggal}
                              </div>
                            </th>
                          ))}
                          <th className="p-3 text-center bg-emerald-50 text-emerald-800 min-w-[90px]">
                            Persentase
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredGenerus.length === 0 ? (
                          <tr>
                            <td
                              colSpan={3 + acaraList.length}
                              className="p-10 text-center text-slate-400"
                            >
                              Tidak ada data generus.
                            </td>
                          </tr>
                        ) : (
                          filteredGenerus.map((generus) => {
                            const totalAcara = acaraList.length
                            let hadirCount = 0
                            acaraList.forEach((acara) => {
                              const st = presensiGrid[generus.id]?.[acara.id]
                              if (st === 'H') hadirCount += 1
                            })
                            const persentaseIndividu =
                              totalAcara > 0 ? ((hadirCount / totalAcara) * 100).toFixed(1) : '0'

                            return (
                              <tr key={generus.id} className="hover:bg-emerald-50/30 transition">
                                <td className="p-3 border-r border-slate-200 font-bold text-slate-900 sticky left-0 bg-white z-10 uppercase">
                                  {generus.nama}
                                  <div className="text-[10px] font-normal text-slate-500">
                                    {generus.kelas}
                                  </div>
                                </td>
                                <td className="p-3 border-r border-slate-200 text-slate-700">
                                  {generus.kelompok}
                                </td>
                                {acaraList.map((acara) => {
                                  const status = presensiGrid[generus.id]?.[acara.id] || 'A'
                                  return (
                                    <td
                                      key={acara.id}
                                      className="p-3 border-r border-slate-200 text-center font-bold"
                                    >
                                      <span
                                        className={`inline-block px-2 py-0.5 rounded text-[11px] ${
                                          status === 'H'
                                            ? 'bg-emerald-100 text-emerald-700'
                                            : status === 'I'
                                              ? 'bg-amber-100 text-amber-700'
                                              : 'bg-rose-50 text-rose-600'
                                        }`}
                                      >
                                        {status}
                                      </span>
                                    </td>
                                  )
                                })}
                                <td className="p-3 text-center font-bold text-emerald-700 bg-emerald-50/40">
                                  {persentaseIndividu}%
                                </td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
