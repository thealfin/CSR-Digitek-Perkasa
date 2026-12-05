<script setup lang="ts">
import { ExternalLink } from 'lucide-vue-next'
</script>

<template>
  <footer class="border-t border-border bg-surface">
    <div class="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div class="grid grid-cols-1 gap-8 md:grid-cols-3">
        <!-- Column 1: Identity -->
        <div class="space-y-3">
          <div class="flex items-center gap-2.5">
            <img
              src="/images/digitek-logo.svg"
              alt="Logo PT. Digital Teknologi Perkasa"
              class="h-7 w-7 shrink-0"
            />
            <div>
              <p class="font-display text-sm font-semibold text-ink">CSR Digitek Perkasa</p>
              <p class="text-xs text-ink-subtle">PT. Digital Teknologi Perkasa</p>
            </div>
          </div>
          <p class="text-sm leading-relaxed text-ink-muted">
            Laporan resmi penyaluran dana tanggung jawab sosial PT. Digital Teknologi Perkasa. Seluruh program bersumber dari anggaran internal perusahaan dan tidak menerima donasi publik.
          </p>
          <a
            href="https://digitekperkasa.com"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 text-xs font-medium text-brand-hover hover:underline"
          >
            <span>digitekperkasa.com</span>
            <ExternalLink class="h-3.5 w-3.5" />
          </a>
        </div>

        <!-- Column 2: Programs -->
        <div class="space-y-3">
          <h3 class="font-display text-sm font-semibold text-ink">
            Program CSR
          </h3>
          <ul class="space-y-2 text-sm text-ink-muted">
            <li><NuxtLink to="/#program-csr" class="hover:text-ink">Subsidi tenaga pengajar</NuxtLink></li>
            <li><NuxtLink to="/#program-csr" class="hover:text-ink">Sarana &amp; prasarana pendidikan</NuxtLink></li>
            <li><NuxtLink to="/#jadwal-nasi-kotak" class="hover:text-ink">Pembagian nasi kotak</NuxtLink></li>
            <li><NuxtLink to="/#program-csr" class="hover:text-ink">Penyaluran hewan qurban</NuxtLink></li>
            <li><NuxtLink to="/#program-csr" class="hover:text-ink">Penyaluran melalui LAZIS</NuxtLink></li>
          </ul>
        </div>

        <!-- Column 3: Privacy & Governance -->
        <div class="space-y-3">
          <h3 class="font-display text-sm font-semibold text-ink">
            Privasi &amp; tata kelola
          </h3>
          <p class="text-sm leading-relaxed text-ink-muted">
            Identitas penerima perorangan disamarkan sesuai UU PDP. Proposal dan dokumen legalitas pemohon tersimpan privat dengan tautan akses sementara berbatas 15 menit.
          </p>
          <p class="text-xs text-ink-subtle">
            Waktu pemeriksaan pengajuan: maksimal 7 hari kerja
          </p>
        </div>
      </div>

      <div class="mt-8 border-t border-border pt-6 text-xs text-ink-subtle">
        <p>&copy; 2026 PT. Digital Teknologi Perkasa. Seluruh hak cipta dilindungi.</p>
      </div>
    </div>
  </footer>
</template>
