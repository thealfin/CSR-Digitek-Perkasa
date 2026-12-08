<script setup lang="ts">
import { ExternalLink, Mail, MapPin, Phone } from 'lucide-vue-next'

const csrProgramLinks = [
  { to: '/program-csr?kategori=TEACHER_SUBSIDY', label: 'Subsidi tenaga pengajar' },
  { to: '/program-csr?kategori=STUDENT_SCHOLARSHIP', label: 'Beasiswa mahasiswa' },
  { to: '/program-csr?kategori=SARPRAS_ASSET', label: 'Sarana & prasarana pendidikan' },
  { to: '/program-csr?kategori=MEAL_SCHEDULE', label: 'Pembagian nasi kotak' },
  { to: '/program-csr?kategori=QURBAN_ANIMAL', label: 'Penyaluran hewan qurban' },
  { to: '/program-csr?kategori=LAZIS_CONTRIBUTION', label: 'Penyaluran melalui LAZIS' },
]

const governanceLinks = [
  { to: '/tata-kelola', label: 'Tata kelola & UU PDP', external: false },
  { to: '/pengajuan', label: 'Ajukan bantuan CSR', external: false },
  { to: '/tentang-digitek', label: 'Profil perusahaan induk', external: false },
  { to: 'https://digitekperkasa.com/services', label: 'Layanan Digitek Perkasa', external: true },
]
</script>

<template>
  <footer class="border-t border-white/10 bg-navy-950 text-slate-300">
    <div class="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div class="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
        <!-- Column 1: Company Identity -->
        <div class="space-y-4">
          <div class="flex items-center gap-3">
            <img
              src="/images/digitek-putih.webp"
              alt="Logo PT. Digital Teknologi Perkasa"
              class="h-9 w-9 shrink-0 object-contain"
            />
            <div>
              <p class="font-display text-sm font-semibold text-white">CSR Digitek Perkasa</p>
              <p class="text-xs text-cyan">PT. Digital Teknologi Perkasa</p>
            </div>
          </div>
          <p class="text-sm leading-relaxed text-slate-400">
            Laporan resmi penyaluran dana tanggung jawab sosial PT. Digital Teknologi Perkasa. Seluruh program dibiayai dari anggaran internal perusahaan dan tidak menghimpun donasi publik.
          </p>
          <a
            href="https://digitekperkasa.com"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1.5 text-xs font-medium text-cyan hover:underline"
          >
            <span>digitekperkasa.com</span>
            <ExternalLink class="h-3.5 w-3.5" />
          </a>
        </div>

        <!-- Column 2: 6 CSR Programs -->
        <div class="space-y-4">
          <h3 class="font-display text-sm font-semibold text-white">
            Program CSR
          </h3>
          <ul class="space-y-2.5 text-sm">
            <li v-for="item in csrProgramLinks" :key="item.label">
              <NuxtLink
                :to="item.to"
                class="inline-flex items-center gap-2 text-slate-400 hover:text-cyan"
              >
                <span class="h-1 w-1 rounded-full bg-cyan" />
                <span>{{ item.label }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>

        <!-- Column 3: Governance & Parent Company -->
        <div class="space-y-4">
          <h3 class="font-display text-sm font-semibold text-white">
            Tata kelola &amp; induk
          </h3>
          <ul class="space-y-2.5 text-sm">
            <li v-for="item in governanceLinks" :key="item.label">
              <a
                v-if="item.external"
                :href="item.to"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-2 text-slate-400 hover:text-cyan"
              >
                <span class="h-1 w-1 rounded-full bg-brand" />
                <span>{{ item.label }}</span>
              </a>
              <NuxtLink
                v-else
                :to="item.to"
                class="inline-flex items-center gap-2 text-slate-400 hover:text-cyan"
              >
                <span class="h-1 w-1 rounded-full bg-brand" />
                <span>{{ item.label }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>

        <!-- Column 4: Official Contact -->
        <div class="space-y-4">
          <h3 class="font-display text-sm font-semibold text-white">
            Kontak resmi
          </h3>
          <ul class="space-y-3.5 text-sm text-slate-400">
            <li class="flex items-start gap-2.5">
              <Mail class="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
              <a
                href="mailto:digitalteknologiperkasa.lampung@gmail.com"
                class="break-all hover:text-cyan"
              >
                digitalteknologiperkasa.lampung@gmail.com
              </a>
            </li>
            <li class="flex items-start gap-2.5">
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
            <li class="flex items-start gap-2.5">
              <MapPin class="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
              <span>Perum Graha Madu Pesona Blok C No.31, Bandar Lampung</span>
            </li>
          </ul>
        </div>
      </div>

      <!-- Bottom Bar -->
      <div class="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
        <p>&copy; 2026 PT. Digital Teknologi Perkasa. Seluruh hak cipta dilindungi.</p>
        <p>Pemeriksaan pengajuan bantuan: maksimal 7 hari kerja</p>
      </div>
    </div>
  </footer>
</template>
