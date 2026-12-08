<script setup lang="ts">
import { onMounted } from 'vue'
import {
  Award,
  Code2,
  Compass,
  ExternalLink,
  HeartHandshake,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  ShieldCheck,
  Target,
} from 'lucide-vue-next'
import BrandArrowIcon from '~/components/common/BrandArrowIcon.vue'
import {
  isBrowserReloadNavigation,
  useScrollCheckpoint,
} from '~/composables/usePageCheckpoint'

useSeoMeta({
  title: 'Tentang PT. Digital Teknologi Perkasa — Perusahaan Penyalur CSR',
  description:
    'Mengenal PT. Digital Teknologi Perkasa, perusahaan solusi digital di Bandar Lampung yang menyalurkan dana CSR internal secara terbuka untuk pendidikan, rumah ibadah, dan masyarakat.',
  ogTitle: 'Tentang PT. Digital Teknologi Perkasa — Perusahaan Penyalur CSR',
  ogDescription:
    'Visi dan misi tanggung jawab sosial, nilai penyaluran CSR, bidang usaha inti, serta alamat kantor resmi PT. Digital Teknologi Perkasa di Bandar Lampung.',
  ogImage: 'https://csr.digitalteknologiperkasa.com/images/digitek.webp',
  ogType: 'website',
})

const { restoreScrollCheckpoint } = useScrollCheckpoint(() => '/tentang-digitek')

onMounted(() => {
  if (isBrowserReloadNavigation()) {
    restoreScrollCheckpoint()
  }
})

const csrValues = [
  {
    icon: ShieldCheck,
    title: 'Akuntabel',
    description:
      'Setiap program yang dipublikasikan telah melewati verifikasi dokumen, bukti pencairan, dan bukti penyerahan di lapangan.',
  },
  {
    icon: Target,
    title: 'Tepat sasaran',
    description:
      'Bantuan diarahkan pada kebutuhan nyata: pengajar non-ASN, mahasiswa, fasilitas pendidikan, pangan rutin, qurban, dan lembaga zakat resmi.',
  },
  {
    icon: HeartHandshake,
    title: 'Menjaga privasi',
    description:
      'Transparansi tidak pernah mengorbankan martabat penerima. Data pribadi disamarkan otomatis mengikuti ketentuan UU PDP.',
  },
  {
    icon: Award,
    title: 'Berkelanjutan',
    description:
      'Program CSR dikelola secara konsisten dari anggaran internal perusahaan agar manfaatnya dirasakan lintas periode, bukan sesaat.',
  },
]

const coreBusinessLines = [
  {
    icon: Code2,
    title: 'Pengembangan Software & Platform',
    description:
      'Merancang aplikasi web, mobile, dan sistem operasional yang disesuaikan dengan alur kerja bisnis maupun institusi.',
  },
  {
    icon: Megaphone,
    title: 'Pemasaran Digital & Desain UI/UX',
    description:
      'Membantu brand dan lembaga menjangkau audiens yang tepat melalui strategi digital dan antarmuka yang terstruktur.',
  },
  {
    icon: Compass,
    title: 'Konsultasi IT',
    description:
      'Mendampingi perencanaan arsitektur teknologi agar investasi sistem organisasi berjalan efektif dan berkelanjutan.',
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
            Perusahaan di Balik Portal CSR Ini
          </p>
          <h1 class="mt-3 font-display text-3xl font-black tracking-tight text-white sm:text-5xl sm:leading-[1.1]">
            PT. Digital Teknologi Perkasa, Bertumbuh Bersama Masyarakat
          </h1>
          <p class="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">
            Berbasis di Bandar Lampung dan melayani bisnis maupun institusi di Indonesia hingga mancanegara, kami meyakini pertumbuhan perusahaan teknologi harus memberi manfaat nyata bagi pendidikan, rumah ibadah, dan lingkungan sosial di sekitar kita.
          </p>
          <div class="mt-7 flex flex-wrap items-center gap-3">
            <a
              href="https://digitekperkasa.com"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-2 rounded-lg bg-cyan px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors hover:bg-cyan/90"
            >
              <span>Kunjungi digitekperkasa.com</span>
              <ExternalLink class="h-4 w-4" />
            </a>
            <NuxtLink
              to="/program-csr"
              class="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-navy-950/50 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:border-cyan/50 hover:text-cyan"
            >
              <span>Lihat laporan CSR kami</span>
              <BrandArrowIcon direction="right" variant="cyan" class="h-4 w-4" />
            </NuxtLink>
          </div>
        </div>
      </div>
    </section>

    <!-- Why We Run CSR (2-Column Fade Left / Right) -->
    <section class="border-b border-border bg-surface py-14 sm:py-16">
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          <div class="lg:col-span-5 reveal-left">
            <p class="reveal-top text-xs font-semibold uppercase tracking-wider text-cyan-ink">
              Komitmen Perusahaan
            </p>
            <h2 class="mt-2 font-display text-2xl font-extrabold leading-tight text-navy-900 sm:text-3xl">
              Mengapa kami membangun portal pelaporan CSR terbuka
            </h2>
          </div>

          <div class="space-y-4 text-sm leading-relaxed text-ink-muted sm:text-base lg:col-span-7 reveal-right">
            <p>
              Sebagian dari hasil usaha <strong class="font-semibold text-navy-900">PT. Digital Teknologi Perkasa</strong> disisihkan secara rutin untuk mendukung tenaga pengajar non-ASN, beasiswa mahasiswa, pengadaan sarana belajar, pembagian nasi kotak Jumat Berkah, hewan qurban, serta penyaluran zakat melalui lembaga amil resmi.
            </p>
            <p>
              Kami membangun portal ini agar penyaluran tersebut tidak berhenti sebagai catatan internal semata. Lembaga pendidikan, pengurus masjid, komunitas, maupun perorangan dapat melihat realisasi program secara terbuka sekaligus mengajukan permohonan bantuan tanpa perantara dan tanpa biaya pengurusan.
            </p>
            <p>
              Sebagai perusahaan teknologi, kami menerapkan disiplin yang sama seperti saat membangun sistem bagi klien: proses terstruktur, verifikasi terdokumentasi, dan perlindungan penuh terhadap data pribadi penerima sesuai UU PDP.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Vision & Mission CSR (Navy Contrast Cards) -->
    <section class="bg-navy-900 py-14 text-white sm:py-16">
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="max-w-2xl reveal-top">
          <p class="text-xs font-semibold uppercase tracking-wider text-cyan">
            Arah Tanggung Jawab Sosial
          </p>
          <h2 class="mt-2 font-display text-2xl font-extrabold text-white sm:text-3xl">
            Visi &amp; Misi Program CSR
          </h2>
        </div>

        <div class="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <article class="rounded-2xl border border-white/10 bg-navy-950/70 p-7 reveal-left">
            <p class="font-mono text-xs font-semibold uppercase tracking-wider text-cyan">
              01 &middot; Visi CSR
            </p>
            <h3 class="mt-3 font-display text-xl font-bold text-white">
              Dampak sosial yang terukur dan berkelanjutan
            </h3>
            <p class="mt-3 text-sm leading-relaxed text-slate-300">
              Menjadi perusahaan teknologi yang konsisten menghadirkan manfaat sosial nyata, terbuka, dan berkelanjutan bagi dunia pendidikan, rumah ibadah, dan masyarakat luas.
            </p>
          </article>

          <article class="rounded-2xl border border-white/10 bg-navy-950/70 p-7 reveal-right">
            <p class="font-mono text-xs font-semibold uppercase tracking-wider text-cyan">
              02 &middot; Misi CSR
            </p>
            <h3 class="mt-3 font-display text-xl font-bold text-white">
              Penyaluran tepat sasaran dengan tata kelola tertib
            </h3>
            <p class="mt-3 text-sm leading-relaxed text-slate-300">
              Menyalurkan anggaran CSR internal secara langsung melalui pemeriksaan berkas yang objektif, kewajiban bukti serah terima, pelaporan publik yang jujur, serta kepatuhan penuh pada perlindungan data pribadi.
            </p>
          </article>
        </div>
      </div>
    </section>

    <!-- 4 Values -->
    <section class="border-b border-border py-14 sm:py-16">
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="max-w-2xl reveal-top">
          <p class="text-xs font-semibold uppercase tracking-wider text-cyan-ink">
            Nilai Kerja CSR
          </p>
          <h2 class="mt-2 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Prinsip yang membimbing setiap penyaluran
          </h2>
        </div>

        <div class="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <article
            v-for="(val, idx) in csrValues"
            :key="val.title"
            class="rounded-xl border border-border border-t-2 border-t-navy-800 bg-surface p-6 reveal"
            :class="`reveal-delay-${idx + 1}`"
          >
            <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-cyan">
              <component :is="val.icon" class="h-5 w-5" />
            </div>
            <h3 class="mt-4 font-display text-base font-bold text-navy-900">
              {{ val.title }}
            </h3>
            <p class="mt-2 text-sm leading-relaxed text-ink-muted">
              {{ val.description }}
            </p>
          </article>
        </div>
      </div>
    </section>

    <!-- Core Business & Official Office Contact -->
    <section class="bg-surface py-14 sm:py-16">
      <div class="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div class="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <!-- Left: Core Business -->
          <div class="lg:col-span-7 reveal-left">
            <p class="reveal-top text-xs font-semibold uppercase tracking-wider text-cyan-ink">
              Bidang Usaha Inti
            </p>
            <h2 class="mt-2 font-display text-2xl font-extrabold text-navy-900">
              Layanan PT. Digital Teknologi Perkasa
            </h2>
            <p class="mt-2 text-sm leading-relaxed text-ink-muted">
              Kepercayaan klien pada layanan teknologi kami memungkinkan program tanggung jawab sosial ini terus berjalan mandiri dari anggaran internal perusahaan.
            </p>

            <div class="mt-6 divide-y divide-border rounded-xl border border-border bg-canvas">
              <div
                v-for="line in coreBusinessLines"
                :key="line.title"
                class="flex items-start gap-4 p-5"
              >
                <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-cyan">
                  <component :is="line.icon" class="h-4 w-4" />
                </div>
                <div>
                  <h3 class="font-display text-sm font-bold text-navy-900">
                    {{ line.title }}
                  </h3>
                  <p class="mt-1 text-sm text-ink-muted">
                    {{ line.description }}
                  </p>
                </div>
              </div>
            </div>

            <div class="mt-5">
              <a
                href="https://digitekperkasa.com/services"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-2 text-sm font-semibold text-navy-900 hover:text-cyan-ink"
              >
                <span>Pelajari layanan lengkap di digitekperkasa.com</span>
                <BrandArrowIcon direction="right" variant="navy" class="h-4 w-4" />
              </a>
            </div>
          </div>

          <!-- Right: Official Contact Card -->
          <div class="lg:col-span-5 reveal-right">
            <div class="rounded-2xl border border-navy-800 bg-navy-900 p-6 text-white sm:p-7">
              <div class="flex items-center gap-3">
                <img
                  src="/images/digitek-putih.webp"
                  alt="Logo PT. Digital Teknologi Perkasa"
                  class="h-9 w-9 shrink-0 object-contain"
                >
                <div>
                  <p class="font-display text-sm font-bold text-white">PT. Digital Teknologi Perkasa</p>
                  <p class="text-xs text-cyan">Kantor Pusat &amp; Sekretariat Tim CSR</p>
                </div>
              </div>

              <ul class="mt-6 space-y-4 border-t border-white/10 pt-5 text-sm text-slate-300">
                <li class="flex items-start gap-3">
                  <MapPin class="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
                  <span>Perum Graha Madu Pesona Blok C No.31, Bandar Lampung</span>
                </li>
                <li class="flex items-start gap-3">
                  <Mail class="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
                  <a
                    href="mailto:digitalteknologiperkasa.lampung@gmail.com"
                    class="break-all hover:text-cyan"
                  >
                    digitalteknologiperkasa.lampung@gmail.com
                  </a>
                </li>
                <li class="flex items-start gap-3">
                  <Phone class="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
                  <a
                    href="https://wa.me/6285839845284"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="hover:text-cyan"
                  >
                    +62 858-3984-5284
                  </a>
                </li>
              </ul>

              <div class="mt-6 flex flex-col gap-2.5 border-t border-white/10 pt-5">
                <NuxtLink
                  to="/pengajuan"
                  class="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan px-4 py-2.5 text-sm font-semibold text-navy-950 transition-colors hover:bg-cyan/90"
                >
                  <span>Ajukan permohonan bantuan</span>
                  <BrandArrowIcon direction="right" variant="navy" class="h-4 w-4" />
                </NuxtLink>
                <NuxtLink
                  to="/tata-kelola"
                  class="inline-flex items-center justify-center rounded-lg border border-white/20 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:border-cyan/50 hover:text-cyan"
                >
                  Baca tata kelola &amp; UU PDP
                </NuxtLink>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
