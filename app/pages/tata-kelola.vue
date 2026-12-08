<script setup lang="ts">
import { onMounted } from 'vue'
import { CheckCircle2, FileCheck2, Lock, ShieldCheck } from 'lucide-vue-next'
import BrandArrowIcon from '~/components/common/BrandArrowIcon.vue'
import {
  isBrowserReloadNavigation,
  useScrollCheckpoint,
} from '~/composables/usePageCheckpoint'

useSeoMeta({
  title: 'Tata Kelola, UU PDP & Prosedur Pengajuan CSR — PT. Digital Teknologi Perkasa',
  description:
    'Pelajari standar akuntabilitas penyaluran dana CSR internal, perlindungan data pribadi sesuai UU PDP, dan prosedur empat tahap pengajuan bantuan PT. Digital Teknologi Perkasa.',
  ogTitle: 'Tata Kelola & Prosedur Pengajuan CSR — PT. Digital Teknologi Perkasa',
  ogDescription:
    'Standar verifikasi, perlindungan privasi penerima, kewajiban bukti serah terima, serta alur pengajuan bantuan CSR tanpa biaya pengurusan.',
  ogImage: 'https://csr.digitalteknologiperkasa.com/images/digitek.webp',
  ogType: 'website',
})

const { restoreScrollCheckpoint } = useScrollCheckpoint(() => '/tata-kelola')

onMounted(() => {
  if (isBrowserReloadNavigation()) {
    restoreScrollCheckpoint()
  }
})

const governancePillars = [
  {
    icon: ShieldCheck,
    title: 'Murni dari anggaran internal perusahaan',
    description:
      'Seluruh dana CSR berasal dari alokasi internal PT. Digital Teknologi Perkasa. Perusahaan tidak menggalang donasi, tidak membuka rekening sumbangan umum, dan tidak memungut biaya apa pun dari pemohon.',
  },
  {
    icon: Lock,
    title: 'Perlindungan data pribadi sesuai UU PDP',
    description:
      'Nama penerima perorangan pada subsidi pengajar dan beasiswa ditampilkan dalam bentuk inisial pada laporan publik. Proposal, KTP pengurus, dan bukti transaksi tersimpan privat dengan akses tautan sementara berbatas 15 menit.',
  },
  {
    icon: FileCheck2,
    title: 'Wajib bukti pencairan dan serah terima',
    description:
      'Bantuan tidak dicatat sebagai tersalurkan sebelum Tim CSR mengunggah bukti pencairan dana ke akun pemohon dan pemohon melampirkan bukti penyerahan bantuan di lapangan untuk diverifikasi ulang.',
  },
  {
    icon: CheckCircle2,
    title: 'Jejak audit dan publikasi terverifikasi',
    description:
      'Setiap perubahan status pengajuan mencatat waktu, pelaksana, dan catatan pemeriksaan. Penyaluran melalui lembaga amil zakat resmi disertai nomor tanda terima yang disamarkan sebagian demi menjaga kerahasiaan arsip.',
  },
]

const procedureSteps = [
  {
    step: '01',
    title: 'Daftarkan akun pemohon',
    description:
      'Buat akun atas nama sekolah, pesantren, pengurus masjid, yayasan, komunitas, atau perorangan. Akun ini menjadi ruang pantau resmi dari awal pengajuan hingga pencairan.',
  },
  {
    step: '02',
    title: 'Lengkapi proposal dan dokumen pendukung',
    description:
      'Pilih kategori bantuan yang sesuai, uraikan kondisi dan urgensi di lapangan, lalu unggah proposal singkat (PDF/DOCX), foto kondisi lokasi, serta identitas penanggung jawab.',
  },
  {
    step: '03',
    title: 'Pemeriksaan Tim CSR dan pencairan dana',
    description:
      'Tim CSR memeriksa kelengkapan berkas maksimal 7 hari kerja. Jika ada dokumen kurang, catatan perbaikan dikirim langsung ke akun Anda. Setelah disetujui, bukti pencairan dana diunggah ke akun pemohon.',
  },
  {
    step: '04',
    title: 'Unggah bukti serah terima dan pencatatan publik',
    description:
      'Setelah bantuan diterima di lapangan, pemohon mengunggah foto atau berita acara penyerahan. Tim CSR memverifikasi bukti tersebut dan memilih dokumentasi yang layak tampil di laporan publik dengan tetap menjaga privasi penerima.',
  },
]

const requiredDocuments = [
  'Proposal singkat berisi latar belakang kebutuhan, rincian barang atau kegiatan, dan estimasi penerima manfaat (PDF atau DOCX, maks. 5 MB).',
  'Foto kondisi lokasi, sarana belajar, atau kegiatan saat ini sebagai bahan verifikasi lapangan (JPG, PNG, atau WebP).',
  'Identitas penanggung jawab atau legalitas lembaga (KTP pengurus / SK yayasan / surat keterangan sekolah) yang tersimpan privat sesuai UU PDP.',
]

const faqs = [
  {
    q: 'Apakah ada biaya administrasi atau potongan bantuan?',
    a: 'Tidak ada. Seluruh proses pengajuan, pemeriksaan, hingga penyaluran tidak dipungut biaya dan tidak melalui perantara.',
  },
  {
    q: 'Siapa saja yang dapat mengajukan permohonan bantuan CSR?',
    a: 'Sekolah, madrasah, pesantren, pengurus masjid, yayasan sosial, komunitas masyarakat, maupun perorangan (misalnya pengajar non-ASN atau mahasiswa) yang membutuhkan dukungan sesuai enam kategori program.',
  },
  {
    q: 'Berapa lama waktu pemeriksaan pengajuan?',
    a: 'Tim CSR memeriksa setiap berkas masuk maksimal 7 hari kerja. Status pengajuan dapat dipantau langsung dari halaman Pengajuan CSR kapan saja.',
  },
  {
    q: 'Apakah data KTP dan proposal kami bisa dilihat publik?',
    a: 'Tidak. Proposal, identitas pengurus, dan bukti pencairan disimpan pada penyimpanan privat dan hanya dapat dibuka oleh pemohon terkait serta Admin Tim CSR melalui tautan sementara berbatas 15 menit.',
  },
]
</script>

<template>
  <div>
    <!-- Full-Width Navy Hero -->
    <section class="border-b border-white/10 bg-navy-900 text-white">
      <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        <div class="max-w-3xl reveal-left">
          <p class="reveal-top text-sm font-medium text-cyan">
            Tata Kelola &amp; Kepatuhan UU PDP
          </p>
          <h1 class="mt-3 font-display text-3xl font-black tracking-tight text-white sm:text-5xl sm:leading-[1.1]">
            Tata Kelola Terbuka, Data Pribadi Terlindungi
          </h1>
          <p class="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
            Tanggung jawab sosial perusahaan menuntut akuntabilitas yang dapat diperiksa publik sekaligus penghormatan penuh atas martabat dan privasi penerima manfaat. Halaman ini menjelaskan prinsip kerja dan prosedur resmi penyaluran CSR PT. Digital Teknologi Perkasa.
          </p>
          <div class="mt-7 flex flex-wrap items-center gap-3">
            <NuxtLink
              to="/pengajuan"
              class="inline-flex items-center gap-2 rounded-lg bg-cyan px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors hover:bg-cyan/90"
            >
              <span>Mulai pengajuan bantuan</span>
              <BrandArrowIcon direction="right" variant="navy" class="h-4 w-4" />
            </NuxtLink>
            <NuxtLink
              to="/program-csr"
              class="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-navy-950/50 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:border-cyan/50 hover:text-cyan"
            >
              <span>Lihat laporan penyaluran</span>
            </NuxtLink>
          </div>
        </div>
      </div>
    </section>

    <!-- 4 Pillars of Governance -->
    <section class="border-b border-border bg-surface py-14 sm:py-16">
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="max-w-2xl reveal-top">
          <p class="text-xs font-semibold uppercase tracking-wider text-cyan-ink">
            Prinsip Penyaluran
          </p>
          <h2 class="mt-2 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Empat standar akuntabilitas yang kami jaga
          </h2>
          <p class="mt-2 text-sm leading-relaxed text-ink-muted">
            Setiap keputusan penyaluran mengikuti aturan verifikasi yang sama agar anggaran sosial perusahaan benar-benar sampai kepada pihak yang membutuhkan.
          </p>
        </div>

        <div class="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          <article
            v-for="(pillar, idx) in governancePillars"
            :key="pillar.title"
            class="rounded-xl border border-border border-t-2 border-t-navy-800 bg-canvas p-6"
            :class="[idx % 2 === 0 ? 'reveal-left' : 'reveal-right', `reveal-delay-${(idx % 2) + 1}`]"
          >
            <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-cyan">
              <component :is="pillar.icon" class="h-5 w-5" />
            </div>
            <h3 class="mt-4 font-display text-base font-bold text-navy-900">
              {{ pillar.title }}
            </h3>
            <p class="mt-2 text-sm leading-relaxed text-ink-muted">
              {{ pillar.description }}
            </p>
          </article>
        </div>
      </div>
    </section>

    <!-- 4-Step Procedure + Document Checklist -->
    <section class="py-14 sm:py-16">
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <!-- Left: 4 Steps -->
          <div class="lg:col-span-7 reveal-left">
            <p class="reveal-top text-xs font-semibold uppercase tracking-wider text-cyan-ink">
              Alur Resmi
            </p>
            <h2 class="mt-2 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
              Prosedur pengajuan hingga pencatatan publik
            </h2>
            <p class="mt-2 text-sm leading-relaxed text-ink-muted">
              Seluruh tahapan berjalan transparan melalui akun pemohon dan dapat dipantau secara langsung.
            </p>

            <ol class="mt-8 divide-y divide-border border-y border-border">
              <li
                v-for="(item, idx) in procedureSteps"
                :key="item.step"
                class="flex gap-4 py-5 reveal"
                :class="`reveal-delay-${idx + 1}`"
              >
                <span class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-navy-900 font-mono text-xs font-bold text-white tabular-nums">
                  {{ item.step }}
                </span>
                <div>
                  <h3 class="font-display text-sm font-bold text-navy-900 sm:text-base">
                    {{ item.title }}
                  </h3>
                  <p class="mt-1 text-sm leading-relaxed text-ink-muted">
                    {{ item.description }}
                  </p>
                </div>
              </li>
            </ol>
          </div>

          <!-- Right: Checklist & SLA Card -->
          <div class="lg:col-span-5 reveal-right">
            <div class="rounded-2xl border border-navy-800 bg-navy-900 p-6 text-white sm:p-7">
              <p class="text-xs font-semibold uppercase tracking-wider text-cyan">
                Persiapan Berkas
              </p>
              <h3 class="mt-2 font-display text-lg font-bold text-white">
                Dokumen yang perlu disiapkan pemohon
              </h3>
              <p class="mt-2 text-xs leading-relaxed text-slate-300">
                Foto berukuran besar dan PDF di atas 1 MB akan dioptimasi otomatis saat diunggah agar ringan dan cepat diperiksa Tim CSR.
              </p>

              <ul class="mt-5 space-y-3.5 border-t border-white/10 pt-5 text-sm text-slate-200">
                <li
                  v-for="(doc, i) in requiredDocuments"
                  :key="i"
                  class="flex items-start gap-2.5"
                >
                  <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan" />
                  <span class="leading-relaxed">{{ doc }}</span>
                </li>
              </ul>

              <div class="mt-6 rounded-xl border border-white/10 bg-navy-950/70 p-4 text-xs text-slate-300">
                <p class="font-semibold text-white">Komitmen waktu pemeriksaan</p>
                <p class="mt-1 leading-relaxed">
                  Maksimal <strong class="text-cyan">7 hari kerja</strong> sejak berkas dikirim lengkap. Layanan pengajuan tidak dipungut biaya apa pun.
                </p>
              </div>

              <div class="mt-6">
                <NuxtLink
                  to="/pengajuan"
                  class="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors hover:bg-cyan/90"
                >
                  <span>Ajukan permohonan sekarang</span>
                  <BrandArrowIcon direction="right" variant="navy" class="h-4 w-4" />
                </NuxtLink>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- FAQ -->
    <section class="border-t border-border bg-surface py-14 sm:py-16">
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="max-w-2xl reveal-top">
          <p class="text-xs font-semibold uppercase tracking-wider text-cyan-ink">
            Pertanyaan Umum
          </p>
          <h2 class="mt-2 font-display text-2xl font-extrabold text-navy-900">
            Hal yang sering ditanyakan pemohon
          </h2>
        </div>

        <dl class="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div
            v-for="(item, idx) in faqs"
            :key="item.q"
            class="rounded-xl border border-border bg-canvas p-5"
            :class="[idx % 2 === 0 ? 'reveal-left' : 'reveal-right', `reveal-delay-${(idx % 2) + 1}`]"
          >
            <dt class="font-display text-sm font-bold text-navy-900">
              {{ item.q }}
            </dt>
            <dd class="mt-2 text-sm leading-relaxed text-ink-muted">
              {{ item.a }}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  </div>
</template>
