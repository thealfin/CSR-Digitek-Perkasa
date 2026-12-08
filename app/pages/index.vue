<script setup lang="ts">
import { computed, onMounted, type Component } from 'vue'
import {
  Award,
  Code2,
  Compass,
  ExternalLink,
  GraduationCap,
  HeartHandshake,
  Landmark,
  Megaphone,
  Monitor,
  Utensils,
} from 'lucide-vue-next'
import {
  CSR_CATEGORIES,
  CSR_CATEGORY_CODES,
  type CsrCategoryCode,
  type PublicImpactMetrics,
} from '#shared/types/csr'
import { formatNumberID, formatRupiah } from '#shared/utils/formatters'
import BrandArrowIcon from '~/components/common/BrandArrowIcon.vue'
import {
  isBrowserReloadNavigation,
  loadPageCheckpoint,
  savePageCheckpoint,
  useScrollCheckpoint,
} from '~/composables/usePageCheckpoint'
import { usePublicCsrStore } from '~/stores/publicCsr'

useSeoMeta({
  title: 'CSR Digitek Perkasa — Laporan Penyaluran & Pengajuan Bantuan | PT. Digital Teknologi Perkasa',
  description:
    'Laporan resmi penyaluran dana CSR internal PT. Digital Teknologi Perkasa beserta layanan pengajuan bantuan langsung untuk pendidikan, rumah ibadah, dan masyarakat.',
  ogTitle: 'CSR Digitek Perkasa — Laporan Penyaluran & Pengajuan Bantuan',
  ogDescription:
    'Data penyaluran CSR PT. Digital Teknologi Perkasa: Subsidi Tenaga Pengajar, Beasiswa Mahasiswa, Sarana & Prasarana Pendidikan, Pembagian Nasi Kotak, Hewan Qurban, dan Penyaluran LAZIS.',
  ogImage: 'https://csr.digitalteknologiperkasa.com/images/digitek.webp',
  ogType: 'website',
})

const HOME_SUMMARY_CHECKPOINT_KEY = 'public-home-summary'
const publicStore = usePublicCsrStore()
const { restoreScrollCheckpoint } = useScrollCheckpoint(() => '/')

const categoryIconMap: Record<CsrCategoryCode, Component> = {
  TEACHER_SUBSIDY: GraduationCap,
  STUDENT_SCHOLARSHIP: Award,
  SARPRAS_ASSET: Monitor,
  MEAL_SCHEDULE: Utensils,
  QURBAN_ANIMAL: HeartHandshake,
  LAZIS_CONTRIBUTION: Landmark,
}

await useAsyncData('public-csr-home-init', async () => {
  await publicStore.fetchSummary()
  return true
})

onMounted(() => {
  const saved = loadPageCheckpoint<{ metrics: PublicImpactMetrics | null }>(
    HOME_SUMMARY_CHECKPOINT_KEY,
  )
  if (saved?.metrics && !publicStore.metrics) {
    publicStore.metrics = saved.metrics
  } else if (publicStore.metrics) {
    savePageCheckpoint(HOME_SUMMARY_CHECKPOINT_KEY, { metrics: publicStore.metrics })
  }

  if (isBrowserReloadNavigation()) {
    restoreScrollCheckpoint()
  }
})

const impactMetrics = computed(() => {
  const m = publicStore.metrics
  return [
    {
      label: 'Tenaga pengajar',
      value: formatNumberID(m?.totalSubsidizedTeachers ?? 0),
      unit: 'penerima subsidi',
    },
    {
      label: 'Beasiswa mahasiswa',
      value: formatNumberID(m?.totalScholarshipRecipients ?? 0),
      unit: 'mahasiswa (D3–S3)',
    },
    {
      label: 'Sarana pendidikan',
      value: formatNumberID(m?.totalSarprasUnits ?? 0),
      unit: 'unit diserahkan',
    },
    {
      label: 'Nasi kotak',
      value: formatNumberID(m?.totalMealPortions ?? 0),
      unit: 'porsi tersalur',
    },
    {
      label: 'Hewan qurban',
      value: formatNumberID(m?.totalQurbanAnimals ?? 0),
      unit: 'ekor disalurkan',
    },
    {
      label: 'Penyaluran LAZIS',
      value: formatRupiah(m?.totalLazisContributionIdr ?? 0),
      unit: 'terverifikasi',
    },
  ]
})

const programCards = computed(() => {
  const m = publicStore.metrics
  const statMap: Record<CsrCategoryCode, string> = {
    TEACHER_SUBSIDY: `${formatNumberID(m?.totalSubsidizedTeachers ?? 0)} pengajar dibantu`,
    STUDENT_SCHOLARSHIP: `${formatNumberID(m?.totalScholarshipRecipients ?? 0)} penerima beasiswa`,
    SARPRAS_ASSET: `${formatNumberID(m?.totalSarprasUnits ?? 0)} unit sarana diserahkan`,
    MEAL_SCHEDULE: `${formatNumberID(m?.totalMealPortions ?? 0)} porsi tersalur`,
    QURBAN_ANIMAL: `${formatNumberID(m?.totalQurbanAnimals ?? 0)} ekor disalurkan`,
    LAZIS_CONTRIBUTION: `${formatRupiah(m?.totalLazisContributionIdr ?? 0)} terverifikasi`,
  }

  return CSR_CATEGORY_CODES.map((code) => ({
    code,
    label: CSR_CATEGORIES[code].label,
    description: CSR_CATEGORIES[code].description,
    stat: statMap[code],
    icon: categoryIconMap[code],
  }))
})

const submissionSteps = [
  {
    step: '01',
    title: 'Buat akun pemohon',
    description:
      'Daftarkan akun atas nama sekolah, pesantren, pengurus masjid, yayasan, komunitas, atau perorangan.',
  },
  {
    step: '02',
    title: 'Kirim proposal dan dokumen',
    description:
      'Pilih kategori bantuan, uraikan kebutuhan di lapangan, lalu lampirkan proposal, foto lokasi, dan identitas penanggung jawab.',
  },
  {
    step: '03',
    title: 'Pemeriksaan dan pencairan dana',
    description:
      'Tim CSR memeriksa berkas maksimal 7 hari kerja. Setelah disetujui, bukti pencairan dana dikirim langsung ke akun Anda.',
  },
  {
    step: '04',
    title: 'Serah terima dan pencatatan publik',
    description:
      'Unggah bukti penyerahan bantuan kepada penerima. Setelah diverifikasi, realisasi dicatat di laporan publik dengan penyamaran data pribadi.',
  },
]
</script>

<template>
  <div>
    <!-- Hero + High-Contrast Navy Rekapitulasi Highlight -->
    <section class="border-b border-border bg-surface">
      <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div class="max-w-3xl">
          <p class="reveal-top text-sm font-semibold text-cyan-ink">
            PT. Digital Teknologi Perkasa &middot; Program CSR
          </p>
          <h1
            class="reveal-left mt-3 font-display text-4xl font-black tracking-tight text-navy-900 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.08]"
          >
            Penyaluran dana CSR perusahaan, terbuka dan terverifikasi
          </h1>
          <p class="reveal-left reveal-delay-1 mt-5 max-w-2xl text-base leading-relaxed text-ink-muted sm:text-lg">
            Seluruh program pada portal ini dibiayai penuh dari anggaran CSR internal PT. Digital Teknologi Perkasa dan tidak menghimpun donasi publik. Masyarakat dan lembaga dapat memeriksa laporan penyaluran atau mengajukan permohonan bantuan secara langsung.
          </p>

          <div class="reveal-left reveal-delay-2 mt-8 flex flex-wrap items-center gap-3">
            <NuxtLink
              to="/program-csr"
              class="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-navy-900"
            >
              <span>Lihat data penyaluran</span>
              <BrandArrowIcon direction="right" variant="white" class="h-4 w-4" />
            </NuxtLink>
            <NuxtLink
              to="/pengajuan"
              class="inline-flex items-center gap-2 rounded-lg border border-navy-800/25 bg-surface px-5 py-3 text-sm font-semibold text-navy-900 transition-colors hover:bg-navy-900/[0.04]"
            >
              <span>Ajukan permohonan bantuan</span>
            </NuxtLink>
          </div>
        </div>

        <!-- Highlighted Navy Read-Only Impact Strip -->
        <div class="reveal mt-12 rounded-2xl border border-navy-800 bg-navy-900 p-6 text-white sm:p-7">
          <div class="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div class="flex items-center gap-2.5">
              <span class="h-4 w-1 rounded-full bg-cyan" aria-hidden="true" />
              <p class="font-display text-sm font-semibold tracking-tight text-white">
                Rekapitulasi penyaluran terpublikasi
              </p>
            </div>
            <p
              v-if="publicStore.metrics"
              class="inline-flex items-center rounded-md border border-cyan/25 bg-navy-950/70 px-2.5 py-1 text-xs font-medium text-cyan tabular-nums"
            >
              {{ formatNumberID(publicStore.metrics.totalPrograms) }} program tercatat &middot;
              {{ formatNumberID(publicStore.metrics.totalBeneficiaries) }} penerima manfaat
            </p>
          </div>

          <dl class="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
            <div
              v-for="(metric, idx) in impactMetrics"
              :key="metric.label"
              class="space-y-1 border-l border-white/10 pl-3.5 first:border-l-0 first:pl-0 reveal"
              :class="`reveal-delay-${(idx % 4) + 1}`"
            >
              <dt class="text-xs font-medium text-slate-300">
                {{ metric.label }}
              </dt>
              <dd class="font-display text-xl font-bold text-white tabular-nums sm:text-2xl">
                {{ metric.value }}
              </dd>
              <p class="text-xs text-slate-400">
                {{ metric.unit }}
              </p>
            </div>
          </dl>
        </div>
      </div>
    </section>

    <!-- 6 Pillars Overview -> Dedicated /program-csr Page -->
    <section
      aria-labelledby="programs-overview-heading"
      class="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8"
    >
      <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div class="max-w-2xl reveal-left">
          <p class="reveal-top text-xs font-semibold uppercase tracking-wider text-cyan-ink">
            Enam Bidang Penyaluran
          </p>
          <h2 id="programs-overview-heading" class="mt-2 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Program CSR PT. Digital Teknologi Perkasa
          </h2>
          <p class="mt-2 text-sm leading-relaxed text-ink-muted">
            Setiap kategori dicatat terpisah agar masyarakat dapat menelusuri realisasi, jadwal kegiatan, dan rincian penyaluran secara rinci.
          </p>
        </div>

        <div class="reveal-right">
          <NuxtLink
            to="/program-csr"
            class="inline-flex shrink-0 items-center gap-2 rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-navy-900"
          >
            <span>Buka laporan lengkap</span>
            <BrandArrowIcon direction="right" variant="white" class="h-4 w-4" />
          </NuxtLink>
        </div>
      </div>

      <div class="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        <NuxtLink
          v-for="(item, idx) in programCards"
          :key="item.code"
          :to="`/program-csr?kategori=${item.code}`"
          class="group flex flex-col justify-between rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface p-6 transition-colors hover:border-navy-800/60"
          :class="[idx % 2 === 0 ? 'reveal-left' : 'reveal-right', `reveal-delay-${(idx % 3) + 1}`]"
        >
          <div>
            <div class="flex items-center justify-between gap-3">
              <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-cyan">
                <component :is="item.icon" class="h-5 w-5" />
              </div>
              <span class="rounded-md bg-navy-900/[0.06] px-2.5 py-1 text-xs font-semibold text-navy-900 tabular-nums">
                {{ item.stat }}
              </span>
            </div>
            <h3 class="mt-4 font-display text-base font-bold text-navy-900 group-hover:text-cyan-ink">
              {{ item.label }}
            </h3>
            <p class="mt-1.5 text-sm leading-relaxed text-ink-muted">
              {{ item.description }}
            </p>
          </div>

          <span class="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900 group-hover:text-cyan-ink">
            <span>Lihat laporan kategori ini</span>
            <BrandArrowIcon direction="right" variant="navy" class="h-3.5 w-3.5" />
          </span>
        </NuxtLink>
      </div>
    </section>

    <!-- Governance & How to Apply Summary -> /tata-kelola -->
    <section
      aria-labelledby="transparency-heading"
      class="border-t border-border bg-surface py-14 sm:py-16"
    >
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <!-- Left: UU PDP & Governance -->
          <div class="lg:col-span-5 reveal-left">
            <p class="reveal-top text-xs font-semibold uppercase tracking-wider text-cyan-ink">
              Tata Kelola &amp; Privasi
            </p>
            <h2 id="transparency-heading" class="mt-2 font-display text-2xl font-extrabold text-navy-900">
              Tata kelola dan perlindungan data
            </h2>
            <p class="mt-2 text-sm leading-relaxed text-ink-muted">
              Tim CSR memverifikasi setiap realisasi sebelum dipublikasikan dengan mematuhi ketentuan UU Perlindungan Data Pribadi.
            </p>

            <dl class="mt-6 space-y-4 border-t border-border pt-6 text-sm">
              <div class="border-l-2 border-navy-800 pl-3.5">
                <dt class="font-semibold text-navy-900">Identitas penerima disamarkan</dt>
                <dd class="mt-1 text-ink-muted">
                  Nama penerima perorangan ditampilkan dalam inisial dan besaran subsidi guru tidak diumumkan ke publik.
                </dd>
              </div>
              <div class="border-l-2 border-navy-800 pl-3.5">
                <dt class="font-semibold text-navy-900">Dokumen pemohon tersimpan privat</dt>
                <dd class="mt-1 text-ink-muted">
                  Proposal, identitas pengurus, dan bukti transaksi hanya dibuka pihak berwenang melalui tautan sementara 15 menit.
                </dd>
              </div>
              <div class="border-l-2 border-navy-800 pl-3.5">
                <dt class="font-semibold text-navy-900">Penyaluran LAZIS disertai tanda terima</dt>
                <dd class="mt-1 text-ink-muted">
                  Setiap kontribusi melalui lembaga amil zakat resmi dicatat bersama nomor tanda terima yang disamarkan sebagian.
                </dd>
              </div>
            </dl>

            <div class="mt-6">
              <NuxtLink
                to="/tata-kelola"
                class="inline-flex items-center gap-2 text-sm font-semibold text-navy-900 hover:text-cyan-ink"
              >
                <span>Baca tata kelola &amp; FAQ lengkap</span>
                <BrandArrowIcon direction="right" variant="navy" class="h-4 w-4" />
              </NuxtLink>
            </div>
          </div>

          <!-- Right: 4-Step Application Guide -->
          <div class="lg:col-span-7 reveal-right">
            <p class="reveal-top text-xs font-semibold uppercase tracking-wider text-cyan-ink">
              Alur Bantuan
            </p>
            <h3 class="mt-2 font-display text-2xl font-extrabold text-navy-900">
              Prosedur pengajuan bantuan CSR
            </h3>
            <p class="mt-2 text-sm leading-relaxed text-ink-muted">
              Terbuka bagi sekolah, pesantren, pengurus masjid, komunitas, yayasan sosial, maupun perorangan tanpa biaya pengurusan.
            </p>

            <ol class="mt-6 divide-y divide-border border-y border-border">
              <li
                v-for="(item, idx) in submissionSteps"
                :key="item.step"
                class="flex gap-4 py-4 reveal"
                :class="`reveal-delay-${idx + 1}`"
              >
                <span class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-navy-900 font-mono text-[11px] font-semibold text-white tabular-nums">
                  {{ item.step }}
                </span>
                <div>
                  <p class="text-sm font-semibold text-navy-900">{{ item.title }}</p>
                  <p class="mt-1 text-sm text-ink-muted">{{ item.description }}</p>
                </div>
              </li>
            </ol>

            <div class="mt-6 flex flex-wrap items-center gap-3">
              <NuxtLink
                to="/pengajuan"
                class="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-navy-900"
              >
                <span>Mulai pengajuan bantuan</span>
                <BrandArrowIcon direction="right" variant="white" class="h-4 w-4" />
              </NuxtLink>
              <NuxtLink
                to="/tata-kelola"
                class="inline-flex items-center gap-2 rounded-lg border border-navy-800/25 bg-surface px-4 py-2.5 text-sm font-medium text-navy-900 transition-colors hover:bg-navy-900/[0.04]"
              >
                <span>Detail syarat berkas</span>
              </NuxtLink>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Parent Company Summary -> /tentang-digitek -->
    <section
      aria-labelledby="parent-company-heading"
      class="border-t border-white/10 bg-navy-900 py-14 text-slate-200 sm:py-16"
    >
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          <div class="lg:col-span-6 reveal-left">
            <p class="reveal-top text-sm font-medium text-cyan">
              Perusahaan di balik program ini
            </p>
            <h2
              id="parent-company-heading"
              class="mt-2 font-display text-2xl font-extrabold text-white sm:text-3xl"
            >
              Mengenal PT. Digital Teknologi Perkasa
            </h2>
            <div class="mt-4 space-y-3 text-sm leading-relaxed text-slate-300 sm:text-base">
              <p>
                Seluruh program CSR di portal ini dibiayai dari anggaran internal PT. Digital Teknologi Perkasa, perusahaan solusi digital yang berbasis di Bandar Lampung dan melayani bisnis maupun institusi di Indonesia hingga mancanegara.
              </p>
              <p>
                Kami merancang perangkat lunak, website, pemasaran digital, dan konsultasi IT yang disesuaikan dengan cara kerja setiap organisasi. Sebagian hasil usaha perusahaan kami salurkan kembali untuk pendidikan, rumah ibadah, dan kegiatan sosial secara terbuka.
              </p>
            </div>

            <div class="mt-7 flex flex-wrap items-center gap-4">
              <NuxtLink
                to="/tentang-digitek"
                class="inline-flex items-center gap-2 rounded-lg bg-cyan px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors hover:bg-cyan/90"
              >
                <span>Kenali profil &amp; visi CSR kami</span>
                <BrandArrowIcon direction="right" variant="navy" class="h-4 w-4" />
              </NuxtLink>
              <a
                href="https://digitekperkasa.com"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-cyan"
              >
                <span>digitekperkasa.com</span>
                <ExternalLink class="h-4 w-4" />
              </a>
            </div>
          </div>

          <div class="lg:col-span-6 reveal-right">
            <div class="divide-y divide-white/10 rounded-xl border border-white/10 bg-navy-950/60">
              <div class="flex items-start gap-4 p-5">
                <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan/25 bg-cyan/10 text-cyan">
                  <Code2 class="h-4 w-4" />
                </div>
                <div>
                  <h3 class="font-display text-sm font-semibold text-white">
                    Pengembangan Software &amp; Platform
                  </h3>
                  <p class="mt-1 text-sm text-slate-400">
                    Membangun aplikasi dan sistem operasional yang disesuaikan dengan kebutuhan bisnis maupun institusi.
                  </p>
                </div>
              </div>

              <div class="flex items-start gap-4 p-5">
                <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan/25 bg-cyan/10 text-cyan">
                  <Megaphone class="h-4 w-4" />
                </div>
                <div>
                  <h3 class="font-display text-sm font-semibold text-white">
                    Pemasaran Digital &amp; Desain UI/UX
                  </h3>
                  <p class="mt-1 text-sm text-slate-400">
                    Membantu brand dan lembaga menjangkau audiens yang tepat dengan antarmuka yang terstruktur.
                  </p>
                </div>
              </div>

              <div class="flex items-start gap-4 p-5">
                <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan/25 bg-cyan/10 text-cyan">
                  <Compass class="h-4 w-4" />
                </div>
                <div>
                  <h3 class="font-display text-sm font-semibold text-white">
                    Konsultasi IT
                  </h3>
                  <p class="mt-1 text-sm text-slate-400">
                    Mendampingi perencanaan teknologi agar investasi sistem berjalan tepat guna dan berkelanjutan.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
