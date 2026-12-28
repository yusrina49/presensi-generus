'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import Image from 'next/image'
import { QRCodeSVG } from 'qrcode.react'
import { toPng, toJpeg } from 'html-to-image'
import JSZip from 'jszip'
import {
  ArrowLeft,
  Search,
  Download,
  Folder,
  Users,
  Image as ImageIcon,
  Sparkles,
  ShieldCheck,
} from 'lucide-react'

interface Generus {
  id: string
  qr_code_id?: string
  nama: string
  kelompok: string
  kelas?: string
  jenis_kelamin?: string
  jabatan?: string
}

interface ManualPanitia {
  id: string
  nama_manual: string
  jabatan: string
}

interface Acara {
  id: string
  nama_acara: string
  tanggal: string
}

type DesignRole = 'participant' | 'panitia'

export default function QRCodePage() {
  const supabase = useMemo(() => createClient(), [])

  const [generusList, setGenerusList] = useState<Generus[]>([])
  const [activeKelompok, setActiveKelompok] = useState<string>('Semua')
  const [searchQuery, setSearchQuery] = useState('')
  const [downloadFormat, setDownloadFormat] = useState<'png' | 'jpg'>('png')
  const [downloadingZip, setDownloadingZip] = useState(false)
  const [downloadingPanitiaZip, setDownloadingPanitiaZip] = useState(false)
  const [loading, setLoading] = useState(true)
  const [acaraList, setAcaraList] = useState<Acara[]>([])
  const [selectedAcaraId, setSelectedAcaraId] = useState('')
  const [panitiaJabatan, setPanitiaJabatan] = useState>(new Map())
  const [manualPanitia, setManualPanitia] = useState<ManualPanitia[]>([])
  const [panitiaDesign, setPanitiaDesign] = useState<string | null>(null)
  const [participantDesign, setParticipantDesign] = useState<string | null>(null)
  const [eventSettingsLoading, setEventSettingsLoading] = useState(false)
  const [eventSettingsError, setEventSettingsError] = useState('')

  const cardRefs = useRef<{ [key: string]: HTMLDivElement | null }>({})

  useEffect(() => {
    const loadGenerus = async () => {
      setLoading(true)
      const { data } = await supabase
        .from('generus')
        .select('*')
        .order('kelompok', { ascending: true })
        .order('nama', { ascending: true })

      if (data) {
        setGenerusList(data as Generus[])
      }
      setLoading(false)
    }

    void loadGenerus()
  }, [supabase])

  useEffect(() => {
    const loadAcara = async () => {
      const { data } = await supabase
        .from('acara')
        .select('id, nama_acara, tanggal')
        .order('tanggal', { ascending: false })
      if (data) {
        const items = data as Acara[]
        setAcaraList(items)
        if (items.length > 0) setSelectedAcaraId(items[0].id)
      }
    }
    void loadAcara()
  }, [supabase])

  useEffect(() => {
    const loadEventSettings = async () => {
      if (!selectedAcaraId) {
        setPanitiaJabatan(new Map())
        setManualPanitia([])
        setPanitiaDesign(null)
        setParticipantDesign(null)
        setEventSettingsError('')
        setEventSettingsLoading(false)
        return
      }

      setEventSettingsLoading(true)
      setEventSettingsError('')
      const [{ data: committee, error: committeeError }, { data: designRows, error: designError }] =
        await Promise.all([
          supabase
            .from('acara_panitia')
            .select('id, generus_id, nama_manual, jabatan')
            .eq('acara_id', selectedAcaraId),
          supabase.from('acara_design').select('role, storage_path').eq('acara_id', selectedAcaraId),
        ])

      if (committeeError || designError) {
        setPanitiaJabatan(new Map())
        setManualPanitia([])
        setPanitiaDesign(null)
        setParticipantDesign(null)
        setEventSettingsError(
          'Pengaturan acara belum tersedia. Jalankan migration Supabase terlebih dahulu.',
        )
        setEventSettingsLoading(false)
        return
      }

      const nextPanitiaJabatan = new Map<string, string>()
      const nextManualPanitia: ManualPanitia[] = []
      for (const item of committee || []) {
        if (item.generus_id && item.jabatan) {
          nextPanitiaJabatan.set(item.generus_id, item.jabatan)
        }
        if (!item.generus_id && item.id && item.nama_manual && item.jabatan) {
          nextPanitiaJabatan.set(item.id, item.jabatan)
          nextManualPanitia.push({
            id: item.id,
            nama_manual: item.nama_manual,
            jabatan: item.jabatan,
          })
        }
      }
      setPanitiaJabatan(nextPanitiaJabatan)
      setManualPanitia(nextManualPanitia)

      const nextDesigns: Record<DesignRole, string | null> = { participant: null, panitia: null }
      for (const design of designRows || []) {
        if (design.role === 'participant' || design.role === 'panitia') {
          const role = design.role as DesignRole
          nextDesigns[role] = supabase.storage
            .from('acara-designs')
            .getPublicUrl(design.storage_path).data.publicUrl
        }
      }
      setParticipantDesign(nextDesigns.participant)
      setPanitiaDesign(nextDesigns.panitia)
      setEventSettingsLoading(false)
    }

    void loadEventSettings()
  }, [selectedAcaraId, supabase])

  const isPanitia = (id: string) => panitiaJabatan.has(id)
  const isManualPanitia = (generusId: string) =>
    manualPanitia.some((panitia) => panitia.id === generusId)

  const getDesignForGenerus = (generusId: string) => {
    if (!selectedAcaraId) return null
    return isPanitia(generusId) ? panitiaDesign : participantDesign
  }

  const getCardDetails = (generus: Generus) => {
    const jabatanPanitia = generus.jabatan || panitiaJabatan.get(generus.id)
    if (jabatanPanitia) return jabatanPanitia.replace(/\s+#[0-9a-f]{8}$/i, '')
    return `${generus.kelas ? `Kelas ${generus.kelas}` : '-'} ${
      generus.jenis_kelamin ? `• ${generus.jenis_kelamin}` : ''
    }`.trim()
  }

  const qrGenerusList: Generus[] = useMemo(
    () => [
      ...generusList,
      ...manualPanitia.map((panitia) => ({
        id: panitia.id,
        qr_code_id: panitia.id,
        nama: panitia.nama_manual,
        kelompok: 'Panitia Manual',
        jabatan: panitia.jabatan,
      })),
    ],
    [generusList, manualPanitia],
  )

  const totalPanitiaCount = useMemo(
    () => qrGenerusList.filter((g) => isPanitia(g.id)).length,
    [qrGenerusList, panitiaJabatan],
  )

  const kelompokList = useMemo(
    () => Array.from(new Set(qrGenerusList.map((g) => g.kelompok || 'Lainnya'))).sort(),
    [qrGenerusList],
  )

  const filteredGenerus = useMemo(
    () =>
      qrGenerusList.filter((g) => {
        const matchPanitia = activeKelompok !== 'Panitia' || isPanitia(g.id)
        const matchKelompok =
          activeKelompok === 'Semua' ||
          activeKelompok === 'Panitia' ||
          (g.kelompok || 'Lainnya') === activeKelompok
        const q = searchQuery.toLowerCase()
        const matchSearch =
          g.nama.toLowerCase().includes(q) ||
          (g.kelas ? g.kelas.toLowerCase().includes(q) : false)
        return matchPanitia && matchKelompok && matchSearch
      }),
    [qrGenerusList, activeKelompok, searchQuery, panitiaJabatan],
  )

  const groupedGenerus = useMemo(
    () =>
      filteredGenerus.reduce<Record<string, Generus[]>>((acc, curr) => {
        const k = curr.kelompok || 'Lainnya'
        if (!acc[k]) acc[k] = []
        acc[k].push(curr)
        return acc
      }, {}),
    [filteredGenerus],
  )

  const downloadSingleCard = async (id: string, nama: string, format: 'png' | 'jpg') => {
    const node = cardRefs.current[id]
    if (!node) return

    try {
      const options = { quality: 0.95, pixelRatio: 3, backgroundColor: '#ffffff' }
      const dataUrl = format === 'png' ? await toPng(node, options) : await toJpeg(node, options)

      const link = document.createElement('a')
      const safeName = nama.replace(/[^a-zA-Z0-9]/g, '_')
      link.download = `QRCode_${safeName}.${format}`
      link.href = dataUrl
      link.click()
    } catch (err) {
      console.error('Gagal mengunduh gambar QR Code:', err)
      alert('Gagal mengunduh gambar QR Code.')
    }
  }

  const buildZipFromItems = async (
    items: Generus[],
    folderName: string,
    zipFileName: string,
  ) => {
    const zip = new JSZip()
    const folder = zip.folder(folderName)
    let downloadedCount = 0
    let missingDomCount = 0

    for (const g of items) {
      const node = cardRefs.current[g.id]
      if (!node) {
        missingDomCount += 1
        continue
      }
      const options = { quality: 0.95, pixelRatio: 3, backgroundColor: '#ffffff' }
      const dataUrl =
        downloadFormat === 'png' ? await toPng(node, options) : await toJpeg(node, options)

      const base64Data = dataUrl.replace(/^data:image\/(png|jpeg);base64,/, '')
      const safeNama = g.nama.replace(/[^a-zA-Z0-9]/g, '_')
      folder?.file(`${safeNama}_${g.id}.${downloadFormat}`, base64Data, { base64: true })
      downloadedCount += 1
    }

    if (downloadedCount === 0) {
      throw new Error(
        'Kartu QR Code belum tampil di layar. Pilih tab "Semua Kelompok" atau "Panitia" terlebih dahulu.',
      )
    }

    const content = await zip.generateAsync({ type: 'blob' })
    const objectUrl = URL.createObjectURL(content)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = zipFileName
    link.click()
    URL.revokeObjectURL(objectUrl)

    if (missingDomCount > 0) {
      alert(
        `ZIP berhasil diunduh (${downloadedCount} kartu). ${missingDomCount} kartu dilewati karena tidak sedang tampil di tab aktif.`,
      )
    }
  }

  const downloadKelompokZip = async (kelompokName: string) => {
    const allInGroup = groupedGenerus[kelompokName] || []
    // Kecualikan panitia agar ZIP kelompok hanya berisi peserta
    const pesertaOnly = allInGroup.filter((g) => !isPanitia(g.id))

    if (pesertaOnly.length === 0) {
      alert('Tidak ada peserta non-panitia untuk diunduh di kelompok ini.')
      return
    }

    setDownloadingZip(true)
    try {
      const safeKelompok = kelompokName.replace(/[^a-zA-Z0-9]/g, '_')
      await buildZipFromItems(
        pesertaOnly,
        `QRCode_Peserta_${safeKelompok}`,
        `QR_Peserta_${safeKelompok}_${downloadFormat.toUpperCase()}.zip`,
      )
    } catch (err) {
      console.error('Gagal membuat ZIP peserta:', err)
      alert(err instanceof Error ? err.message : 'Terjadi kesalahan saat mengunduh file ZIP.')
    } finally {
      setDownloadingZip(false)
    }
  }

  const downloadAllPanitiaZip = async () => {
    const panitiaItems = qrGenerusList.filter((g) => isPanitia(g.id))
    if (panitiaItems.length === 0) {
      alert('Belum ada data panitia pada acara yang dipilih.')
      return
    }

    setDownloadingPanitiaZip(true)
    try {
      await buildZipFromItems(
        panitiaItems,
        'QRCode_Full_Panitia',
        `QR_Full_Panitia_${downloadFormat.toUpperCase()}.zip`,
      )
    } catch (err) {
      console.error('Gagal membuat ZIP panitia:', err)
      alert(err instanceof Error ? err.message : 'Terjadi kesalahan saat mengunduh file ZIP panitia.')
    } finally {
      setDownloadingPanitiaZip(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-900">
      <div className="max-w-7xl mx-auto px-3 pt-10 pb-8 sm:px-4 lg:px-6 space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-emerald-300 transition"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Beranda
        </Link>

        {/* Header & Format + Full Panitia ZIP */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200/90 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold border border-emerald-200/70 mb-2">
              <Sparkles className="w-3.5 h-3.5" /> Studio QR Code
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              Generasi QR Code Co-Card
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Unduh QR Code peserta per kelompok (tanpa panitia) atau unduh seluruh panitia dalam satu paket ZIP.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-emerald-50/70 border border-emerald-200/70 p-1.5 rounded-xl">
              <span className="text-xs font-semibold text-emerald-800 px-2 flex items-center gap-1">
                <ImageIcon className="w-3.5 h-3.5" /> Format:
              </span>
              <button
                onClick={() => setDownloadFormat('png')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  downloadFormat === 'png'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-emerald-100/70'
                }`}
              >
                PNG
              </button>
              <button
                onClick={() => setDownloadFormat('jpg')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  downloadFormat === 'jpg'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-emerald-100/70'
                }`}
              >
                JPG
              </button>
            </div>

            <button
              onClick={downloadAllPanitiaZip}
              disabled={downloadingPanitiaZip || totalPanitiaCount === 0}
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold transition flex items-center gap-2 shadow-sm disabled:bg-slate-300 disabled:text-slate-500 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {downloadingPanitiaZip
                ? 'Proses ZIP Panitia...'
                : `Download Full Panitia (${totalPanitiaCount})`}
            </button>
          </div>
        </div>

        {/* Selector Acara */}
        <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200/90">
          <label htmlFor="qrcode-acara" className="block text-xs font-bold text-slate-700 mb-2">
            Acara QR Code
          </label>
          <select
            id="qrcode-acara"
            value={selectedAcaraId}
            onChange={(e) => setSelectedAcaraId(e.target.value)}
            className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50 text-xs sm:text-sm text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          >
            <option value="">Tanpa acara / desain global</option>
            {acaraList.map((acara) => (
              <option key={acara.id} value={acara.id}>
                {acara.nama_acara} - {acara.tanggal}
              </option>
            ))}
          </select>
          {eventSettingsError && <p className="text-xs text-amber-600 mt-2">{eventSettingsError}</p>}
        </div>

        {/* Tabs Filter & Search */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 overflow-x-auto rounded-2xl border border-slate-700/90 bg-slate-800/90 p-2 pb-3 scrollbar-none">
            <button
              onClick={() => setActiveKelompok('Semua')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition flex items-center gap-2 cursor-pointer ${
                activeKelompok === 'Semua'
                  ? 'bg-emerald-600 text-white border border-emerald-400/70 shadow-sm'
                  : 'bg-slate-700/90 text-slate-100 hover:bg-slate-600 border border-slate-600'
              }`}
            >
              <Users className="w-4 h-4" /> Semua Kelompok ({qrGenerusList.length})
            </button>

            <button
              onClick={() => setActiveKelompok('Panitia')}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition flex items-center gap-2 cursor-pointer ${
                activeKelompok === 'Panitia'
                  ? 'bg-emerald-600 text-white border border-emerald-400/70 shadow-sm'
                  : 'bg-slate-700/90 text-emerald-200 hover:bg-slate-600 border border-emerald-500/40'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-emerald-300" /> Panitia ({totalPanitiaCount})
            </button>

            {kelompokList.map((kel) => {
              const count = qrGenerusList.filter((g) => (g.kelompok || 'Lainnya') === kel).length
              return (
                <button
                  key={kel}
                  onClick={() => setActiveKelompok(kel)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition flex items-center gap-2 cursor-pointer ${
                    activeKelompok === kel
                      ? 'bg-emerald-600 text-white border border-emerald-400/70 shadow-sm'
                      : 'bg-slate-700/90 text-slate-100 hover:bg-slate-600 border border-slate-600'
                  }`}
                >
                  <Folder className="w-4 h-4 text-emerald-300" /> {kel} ({count})
                </button>
              )
            })}
          </div>

          <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200/90 relative">
            <Search className="w-4 h-4 absolute left-6 top-6 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama atau kelas generus..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl bg-slate-50 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Konten Kartu */}
        {loading || eventSettingsLoading ? (
          <div className="bg-white p-12 text-center rounded-2xl text-slate-400 text-sm border border-slate-200/90">
            Memuat data QR Code...
          </div>
        ) : Object.keys(groupedGenerus).length === 0 ? (
          <div className="bg-white p-12 text-center rounded-2xl text-slate-400 text-sm border border-slate-200/90">
            Tidak ada data generus yang ditemukan.
          </div>
        ) : (
          <div className="space-y-8">
            {Object.entries(groupedGenerus).map(([kelompokName, items]) => {
              const pesertaItems = items.filter((g) => !isPanitia(g.id))
              const excludedPanitiaCount = items.length - pesertaItems.length
              const isPanitiaGroup = kelompokName === 'Panitia Manual' || activeKelompok === 'Panitia'

              return (
                <div
                  key={kelompokName}
                  className="bg-emerald-50/50 p-4 sm:p-6 rounded-2xl shadow-sm border border-emerald-200/80 space-y-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-200/60 pb-4">
                    <div className="flex items-center gap-3">
                      <span className="w-3 h-8 bg-emerald-600 rounded-full" />
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">{kelompokName}</h2>
                        <p className="text-xs text-slate-600">
                          {items.length} Kartu
                          {!isPanitiaGroup && excludedPanitiaCount > 0
                            ? ` (${pesertaItems.length} peserta, ${excludedPanitiaCount} panitia dikecualikan dari ZIP kelompok)`
                            : ''}
                        </p>
                      </div>
                    </div>

                    {isPanitiaGroup ? (
                      <button
                        onClick={downloadAllPanitiaZip}
                        disabled={downloadingPanitiaZip}
                        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 shadow-sm disabled:bg-slate-300 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        {downloadingPanitiaZip ? 'Proses ZIP...' : 'Download Full Panitia (.ZIP)'}
                      </button>
                    ) : (
                      <button
                        onClick={() => downloadKelompokZip(kelompokName)}
                        disabled={downloadingZip || pesertaItems.length === 0}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 shadow-sm disabled:bg-slate-300 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        {downloadingZip
                          ? 'Proses ZIP...'
                          : `Download Peserta ${kelompokName} (${pesertaItems.length}) (.ZIP)`}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                    {items.map((g) => {
                      const gIsPanitia = isPanitia(g.id)
                      return (
                        <div
                          key={g.id}
                          className="flex flex-col items-center bg-white/90 p-4 rounded-xl border border-emerald-200/80 space-y-4 transition shadow-xs"
                        >
                          <div
                            ref={(el) => {
                              cardRefs.current[g.id] = el
                            }}
                            className={`relative isolate w-full max-w-55 overflow-hidden border border-slate-200 shadow-sm ${
                              getDesignForGenerus(g.id)
                                ? 'aspect-[990/1600] border-0 bg-transparent shadow-none'
                                : 'bg-white p-4 sm:p-5 rounded-2xl flex flex-col items-center text-center space-y-3'
                            }`}
                          >
                            {getDesignForGenerus(g.id) ? (
                              <>
                                <div className="absolute left-[15%] top-[35.6%] z-20 h-[calc(55%+16px)] w-[70%] overflow-hidden rounded-[8%] bg-white p-2 shadow-[0_2px_8px_rgba(0,0,0,0.12)]">
                                  {!isManualPanitia(g.id) && (
                                    <p className="absolute left-[5%] top-[6%] w-[90%] truncate text-center text-[clamp(8px,2.4vw,14px)] font-extrabold uppercase leading-none text-emerald-700">
                                      {gIsPanitia ? 'PANITIA' : g.kelompok || 'GENERUS'}
                                    </p>
                                  )}
                                  <div className="absolute left-[18.5%] top-[19%] flex aspect-square w-[63%] items-center justify-center rounded-[5%] bg-white p-[3%] shadow-[0_1px_8px_rgba(0,0,0,0.1)]">
                                    <QRCodeSVG
                                      value={g.qr_code_id || g.id}
                                      size={1000}
                                      level="H"
                                      includeMargin={false}
                                      style={{ width: '100%', height: '100%' }}
                                    />
                                  </div>
                                  <div className="absolute left-[5%] top-[72.5%] w-[90%] text-center opacity-100">
                                    <p className="line-clamp-2 text-[clamp(8px,2.4vw,14px)] font-extrabold uppercase leading-tight text-black">
                                      {g.nama}
                                    </p>
                                    <p className="truncate text-[clamp(6px,1.6vw,10px)] font-semibold leading-none text-slate-500">
                                      {getCardDetails(g)}
                                    </p>
                                  </div>
                                </div>
                                <Image
                                  src={getDesignForGenerus(g.id) as string}
                                  alt="Desain name tag"
                                  fill
                                  unoptimized
                                  className="z-0 object-cover"
                                />
                              </>
                            ) : (
                              <>
                                {!isManualPanitia(g.id) && (
                                  <span
                                    className={`relative z-10 px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest border ${
                                      gIsPanitia
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-100'
                                    }`}
                                  >
                                    {gIsPanitia ? `PANITIA • ${g.kelompok}` : g.kelompok || 'GENERUS'}
                                  </span>
                                )}

                                <div className="relative z-10 p-2.5 bg-white border border-slate-100 rounded-xl shadow-inner">
                                  <QRCodeSVG
                                    value={g.qr_code_id || g.id}
                                    size={135}
                                    level="H"
                                    includeMargin={false}
                                  />
                                </div>

                                <div className="relative z-10 w-full space-y-0.5 pt-1">
                                  <h3 className="font-extrabold text-slate-900 text-base leading-tight tracking-tight line-clamp-2 uppercase">
                                    {g.nama}
                                  </h3>
                                  <p className="text-xs font-semibold text-slate-500">
                                    {getCardDetails(g)}
                                  </p>
                                </div>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-2 w-full max-w-55">
                            <button
                              onClick={() => downloadSingleCard(g.id, g.nama, downloadFormat)}
                              className="w-full py-2 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Download {downloadFormat.toUpperCase()}
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
