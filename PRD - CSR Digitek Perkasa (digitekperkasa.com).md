# **CSR Digitek Perkasa**

# **1\. Informasi Dokumen**

| Parameter Dokumen | Spesifikasi Detail |
| :---- | :---- |
| **Nama Produk** | CSR Digitek Perkasa (Portal Transparansi & Pengajuan CSR) |
| **Perusahaan** | PT. Digital Teknologi Perkasa |
| **Domain Target** | `https://digitekperkasa.com` (Rekomendasi path: `digitekperkasa.com/csr` atau subdomain `csr.digitekperkasa.com`) |
| **Referensi Benchmark** | Kitabisa ORG (`https://www.kitabisa.org/`) — Diadaptasi menjadi Corporate CSR Information Board & Community Grant Portal |
| **Versi Dokumen** | v1.0 (Draft Diskusi) |
| **Tanggal** | 1 Desember 2026 |
| **Pendekatan Arsitektur** | Pragmatic SOLID Architecture (SRP, OCP, LSP, ISP, DIP dengan Anti-Bloat Restraint) |

# **2\. Ringkasan Eksekutif & Latar Belakang**

PT. Digital Teknologi Perkasa membutuhkan sebuah platform web resmi bernama **CSR Digitek Perkasa** yang berfungsi sebagai papan informasi transparansi atas seluruh program tanggung jawab sosial perusahaan (Corporate Social Responsibility) yang telah dan sedang disalurkan.

Berbeda dengan platform penggalangan dana publik (crowdfunding) seperti Kitabisa.com, CSR Digitek Perkasa mengadopsi pendekatan institusional ala Kitabisa.org. Platform ini berfokus pada kredibilitas, data dampak terukur, kategori pilar program, publikasi laporan/dokumentasi, dan tata kelola yang rapi, namun disesuaikan dengan skala dan kebutuhan startup teknologi yang menyalurkan dana CSR internal secara langsung ke masyarakat.

Selain papan informasi publik satu arah, platform ini menyediakan mekanisme pengajuan dana/bantuan CSR berbasis akun bagi masyarakat, lengkap dengan alur evaluasi dan persetujuan (approval workflow) oleh Tim CSR Digitek.

# **3\. Hasil Benchmark & Adaptasi dari Kitabisa ORG**

| Elemen Kitabisa ORG | Adaptasi pada CSR Digitek Perkasa | Rationale & Kebutuhan Bisnis |
| :---- | :---- | :---- |
| **Hero & Positioning Statement** | Hero Transparansi CSR PT. Digital Teknologi Perkasa dengan Call-to-Action (CTA) "Lihat Penyaluran CSR" dan "Ajukan Bantuan CSR". | Mempertegas posisi perusahaan sebagai penyalur dana langsung, bukan penampung dana publik. |
| **Impact Metrics / Achievement Counter** | Live counter ringkas dari database nyata: Total Pengajar Tersubsidi, Total Unit Sarpras, Total Porsi Nasi Kotak, Total Hewan Qurban, dan Total Kontribusi LAZIS. | Menampilkan akuntabilitas kuantitatif instan kepada publik dan pemangku kepentingan. |
| **Sustainable Movements / Pilar Program** | 5 Kategori Program CSR Digitek Perkasa: Subsidized Teachers, Sarpras Assets, Meal Distribution Schedules, Qurban Animals, dan LAZIS Contributions. | Mengelompokkan program internal ke dalam kategori baku yang konsisten dan terukur. |
| **Impact Measurement & Reporting** | Halaman Transparansi & Laporan Periodik CSR (filter per tahun/kategori, dokumentasi foto/berita acara, dan ekspor ringkasan laporan). | Menggantikan laporan ESG/GRI kompleks dengan format transparansi yang relevan bagi skala perusahaan. |
| **News / Stories & Call For Proposal** | Papan Kabar Penyaluran CSR serta Portal Pengajuan Dana CSR Masyarakat dengan sistem registrasi akun dan pelacakan status. | Membuka akses publik untuk mengajukan bantuan secara terstruktur tanpa jalur informal. |
| **Trust & Compliance Signal** | Kebijakan privasi data pemohon (*masking* NIK/kontak pribadi di tampilan publik), bukti penyaluran terverifikasi, dan identitas resmi PT. Digital Teknologi Perkasa (`digitekperkasa.com`). | Menjaga perlindungan data pribadi (UU PDP) sekaligus memberikan bukti penyaluran resmi. |

# **4\. Tujuan Produk & Metrik Keberhasilan (KPI)**

* **Transparansi Publik**: Seluruh catatan penyaluran dari 5 kategori CSR terdokumentasi dan dapat diakses publik secara real-time di `digitekperkasa.com`.  
* **Efisiensi Pengajuan & Kurasi**: Masyarakat dapat mengajukan bantuan secara terstruktur melalui formulir online sehingga mengurangi pengajuan tidak terdata via chat/manual.  
* **Akuntabilitas Internal**: Tim CSR memiliki jejak audit (*audit trail*) atas setiap pengajuan yang direview, disetujui, ditolak, maupun dicairkan.  
* **KPI Awal**: 100% kegiatan penyaluran CSR tercatat pada sistem, waktu respons review awal (SLA) maksimal 7 hari kerja, dan seluruh kategori memiliki laporan dokumentasi minimal per kuartal.

# **5\. Role Pengguna & Hak Akses (RBAC)**

| Role Pengguna | Autentikasi | Hak Akses & Cakupan Wewenang |
| :---- | :---- | :---- |
| **Pengunjung Publik** *(Guest)* | Tanpa Login | \* Melihat beranda, metrik dampak CSR, dan profil program.\* Menjelajahi & memfilter data publik 5 kategori CSR (termasuk jadwal nasi kotak).\* Melihat dokumentasi penyaluran (tanpa data pribadi sensitif).\* Membaca S\&K pengajuan serta melakukan registrasi akun. |
| **Masyarakat / Pemohon** *(Registered User)* | Wajib Login (Email/OTP) | \* Mengelola profil pemohon (Individu / Komunitas / Sekolah / Pesantren / Lembaga).\* Mengisi & mengirim formulir pengajuan CSR \+ unggah berkas pendukung (PDF proposal, foto kondisi, KTP/Surat Pengantar untuk verifikasi internal).\* Memantau riwayat & status pengajuan secara real-time.\* Melakukan revisi dokumen jika diminta Tim CSR & menerima notifikasi status. |
| **Admin Tim CSR Digitek** *(Internal Admin)* | Wajib Login (Internal SSO/MFA) | \* Mengelola data penyaluran 5 kategori CSR (Create, Read, Update, Archive, Publish/Hide).\* Mengelola antrean pengajuan: verifikasi berkas, ubah status, catat hasil review, minta revisi, dan berikan *approval* final.\* Mengonversi pengajuan yang *APPROVED* menjadi entri publik (dengan data *masking* otomatis).\* Mengelola akun pengguna (suspend/verify) & mengekspor laporan rekapitulasi. |

# **6\. Ruang Lingkup Fitur & Spesifikasi 5 Kategori CSR**

## **6.1 Papan Informasi Publik (5 Kategori CSR)**

1. **Daftar Tenaga Pengajar Penerima Subsidi CSR**  
   * *Data Publik*: Nama pengajar (*masked*/inisial sesuai privasi), lembaga/instansi pendidikan (sekolah/madrasah/pesantren), bidang ajar, wilayah/kota, periode subsidi (bulan/tahun), status aktif/selesai, dan skema subsidi.  
   * *Filter*: Tahun, periode, wilayah, status aktif.  
2. **Daftar Aset Sarpras (Sarana & Prasarana) CSR**  
   * *Data Publik*: Nama/jenis aset (komputer, proyektor, meja belajar, renovasi ruang), jumlah unit, kategori aset, lembaga penerima, lokasi, tanggal serah terima, foto bukti serah terima, dan status/kondisi barang.  
   * *Filter*: Tahun, kategori aset, lokasi.  
3. **Daftar Jadwal Pembagian Nasi Kotak (Masyarakat Kurang Mampu)**  
   * *Data Publik*: Judul kegiatan/batch, tanggal & jam pelaksanaan, titik lokasi pembagian, target sasaran, jumlah porsi (rencana vs realisasi), status jadwal (*Akan Datang / Berlangsung / Selesai*), dan galeri dokumentasi.  
   * *Fitur Tambahan*: Tampilan kalender atau daftar jadwal terdekat untuk transparansi agenda rutin (contoh: Jumat Berkah).  
4. **Daftar Hewan Qurban CSR**  
   * *Data Publik*: Tahun pelaksanaan (Masehi & Hijriah), jenis hewan (Sapi / Kambing / Domba), jumlah ekor, estimasi bobot/kelas, lokasi penyembelihan & distribusi (masjid/pesantren/desa), estimasi penerima manfaat (KK/paket daging), dan galeri penyaluran.  
   * *Filter*: Tahun, jenis hewan, wilayah distribusi.  
5. **Daftar Kontribusi CSR ke Badan LAZIS**  
   * *Data Publik*: Nama badan/lembaga LAZIS tujuan, nama program/peruntukan (zakat perusahaan, infak, sedekah, tanggap bencana), tanggal penyaluran, nilai kontribusi terverifikasi, nomor/ringkasan tanda terima resmi (*redacted* jika perlu), dan status terverifikasi.  
   * *Filter*: Tahun, nama LAZIS, jenis program.

## **6.2 Modul Registrasi & Pengajuan Dana CSR Masyarakat**

### **Alur Pengguna (End-to-End Flow)**

1. **Registrasi Akun**: Input nama lengkap, email, nomor WhatsApp, password, tipe pemohon (*Perorangan / Lembaga Pendidikan / Pengurus Masjid / Komunitas*), serta verifikasi email/OTP.  
2. **Formulir Pengajuan CSR**:  
   * Memilih kategori bantuan CSR.  
   * Mengisi judul pengajuan, deskripsi latar belakang, lokasi lengkap, estimasi anggaran/jumlah bantuan, dan target penerima manfaat.  
   * Unggah lampiran wajib: Proposal singkat (PDF/DOCX, maks 5 MB), foto kondisi lapangan (JPG/PNG/WebP), dan dokumen identitas/legalitas (*PRIVATE*, hanya untuk Admin).  
3. **Pelacakan Status (State Machine)**:

```
[DRAFT] -> [SUBMITTED] -> [UNDER_REVIEW] -> [APPROVED] -> [DISBURSED]
                                |                |
                                v                +-----> [REJECTED]
                       [REVISION_REQUESTED]
                                |
                                v
                           [SUBMITTED]
```

## **6.3 Modul Dashboard Admin Tim CSR Digitek**

* **Ringkasan Dashboard**: Total pengajuan masuk bulan berjalan, jumlah antrean *UNDER\_REVIEW*, dan rekapitulasi realisasi penyaluran per kategori tahun berjalan.  
* **Manajemen Antrean Review**: Filter berdasarkan status dan kategori, pratinjau dokumen lampiran aman (*signed URL*), dan formulir keputusan (*Approve / Request Revision / Reject*) dilengkapi catatan audit.  
* **Manajemen Data 5 Kategori CSR**: Form input spesifik per kategori, pengunggahan foto dokumentasi publik, serta saklar status publikasi (*Draft / Published / Archived*).  
* **Konversi Approval ke Data Publik**: Fitur "Catat ke Penyaluran CSR" pada pengajuan berstatus *APPROVED* untuk menyalin data non-sensitif secara otomatis ke tabel papan informasi publik setelah realisasi.

# **7\. Cetak Biru Arsitektur Sistem (SOLID Architecture Blueprint)**

## **7.1 Pre-Flight Blast Radius & Identifikasi Batas Volatilitas**

* **Aktor Perubahan**:  
  1. *Pengunjung Publik*: Membaca data publik ter-sanitasi.  
  2. *Pemohon*: Mengajukan proposal dan memantau status.  
  3. *Admin CSR*: Mengelola 5 kategori dan memproses *approval*.  
  4. *Tim Infrastruktur*: Mengubah database, *object storage*, atau penyedia notifikasi.  
* **Batas Volatilitas Nyata**: Skema spesifik 5 kategori CSR (berpotensi bertambah), repositori data, *storage* berkas (privat vs publik), dan mesin pengirim notifikasi (Email/WhatsApp).

## **7.2 Penerapan 5 Prinsip SOLID**

### **1\. Single Responsibility Principle (SRP)**

Pemisahan modul backend dan frontend berdasarkan tanggung jawab tunggal:

* `PublicCsrCatalogService`: Menangani *read query* dan agregasi data publik tanpa eksposur data sensitif.  
* `SubmissionWorkflowService`: Mengatur aturan transisi status pengajuan (*state machine*) dan validasi persetujuan.  
* `CsrDistributionAdminService`: Menangani operasi *write* (CRUD & publikasi) untuk papan informasi CSR.  
* `NotificationDispatcher`: Mengelola pengiriman pesan tanpa memuat logika *query* database.  
* *Frontend Layer*: Memisahkan komponen UI murni (*Presentational*), *composable/hooks* (logika state), dan *API Services* (HTTP DTO mapping).

### **2\. Open-Closed Principle (OCP)**

Menghindari penggunaan blok `if/else` atau `switch` raksasa untuk penanganan 5 kategori CSR melalui **Strategy & Registry Pattern**.

```
                         +------------------------+
                         |  CsrCategoryHandler    | (Interface)
                         +------------------------+
                         | + validatePayload()    |
                         | + serializePublicView()|
                         | + computeImpact()      |
                         +------------------------+
                                     ^
                                     |
    +-------------------+------------+------------+-------------------+
    |                   |                         |                   |
+---+---------------+ +-+-----------------+ +-----+-----------+ +-----+-----------+
| TeacherSubsidy    | | Infrastructure    | | MealSchedule    | | QurbanAnimal    | ...
| Handler           | | AssetHandler      | | Handler         | | Handler         |
+-------------------+ +-------------------+ +-----------------+ +-----------------+
```

Sistem dapat menerima kategori ke-6 (contoh: *Beasiswa*) cukup dengan menambahkan handler baru tanpa mengubah kode server utama. Di sisi Frontend, penanganan dilakukan via *Component Map*: `Record<CsrCategoryCode, Component>`.

### **3\. Liskov Substitution Principle (LSP)**

Entitas dasar `CsrBaseRecord` (berisi metadata umum seperti `id`, `categoryCode`, `title`, `region`, `status`, `publishedAt`) tidak dipaksa memuat properti khusus yang relevan untuk kategori lain. Kapabilitas spesifik dipisah ke dalam *capability interfaces*:

* `SchedulableActivity`: Untuk Jadwal Nasi Kotak.  
* `MonetaryContribution`: Untuk Subsidi Pengajar dan LAZIS.  
* `PhysicalAssetItem`: Untuk Sarpras dan Hewan Qurban.

### **4\. Interface Segregation Principle (ISP)**

Antarmuka dipisah secara eksplisit berdasarkan peranan akses, bukan satu antarmuka tunggal yang besar:

```
               +----------------------------------+
               |       CsrSystemCapabilities      |
               +----------------------------------+
                                 |
        +------------------------+------------------------+
        |                        |                        |
        v                        v                        v
+---------------+        +---------------+        +---------------+
| PublicCsr     |        | Applicant     |        | AdminReview   |
| ReaderPort    |        | SubmissionPort|        | & CatalogPort |
+---------------+        +---------------+        +---------------+
| + getCatalog()|        | + submitForm()|        | + approve()   |
| + getMetrics()|        | + trackStatus()|        | + publish()   |
+---------------+        +---------------+        +---------------+
```

### **5\. Dependency Inversion Principle (DIP)**

Seluruh logika domain bergantung pada abstraksi antarmuka (*ports*), bukan pada implementasi driver konkret (*adapters*).

```
[ Domain / Use Cases ] 
       |
       v (depends on interface)
[ Ports: CsrRecordRepository | FileStoragePort | NotifierPort ]
       ^
       | (implements)
[ Adapters: PostgreSQLAdapter | CloudflareR2Adapter | WhatsAppGatewayAdapter ]
```

## **7.3 Anti-Bloat Restraint (Disiplin Pragmatis)**

* **Rule of Two**: Dilarang membuat antarmuka spekulatif untuk fungsi utilitas internal murni tanpa I/O atau variasi (seperti konverter format Rupiah, pembuat *slug*, atau parser tanggal).  
* **Abstraksi Terbatas**: Abstraksi hanya diterapkan pada titik volatilitas nyata: 5 kategori CSR, repositori data, *storage* berkas, dan pengiriman notifikasi.  
* **Keamanan Tetap Prioritas**: Batas keamanan seperti validasi input, RBAC guard, *signed URL*, dan transaksi database *approval* tetap diimplementasikan secara utuh.

# **8\. Konsep Model Data Inti (High-Level Schema)**

```
+------------------------------------+       +------------------------------------+
|               users                |       |            csr_records             |
+------------------------------------+       +------------------------------------+
| PK  id (UUIDv7)                    |       | PK  id (UUIDv7)                    |
|     full_name                      |       |     category_code (ENUM)           |
|     email                          |       |     title                          |
|     phone                          |<---+  |     description                    |
|     password_hash                  |    |  |     region                         |
|     role (ENUM)                    |    |  |     status (DRAFT|PUBLISHED|...)   |
|     applicant_type                 |    |  |     total_beneficiaries            |
|     created_at                     |    |  |     published_at                   |
+------------------------------------+    |  | FK  created_by --------------+     |
                                          |  +----------------------------------|-+
                                          |                                     | |
+------------------------------------+    |  +----------------------------------v-+
|          csr_submissions           |    |  |       Detail Extension Tables      |
+------------------------------------+    |  +------------------------------------+
| PK  id (UUIDv7)                    |    |  | csr_teacher_subsidies (record_id FK)|
| FK  applicant_user_id -------------+    |  | csr_sarpras_assets     (record_id FK)|
|     category_code                  |    |  | csr_meal_schedules     (record_id FK)|
|     title                          |    |  | csr_qurban_animals     (record_id FK)|
|     requested_amount_idr           |    |  | csr_lazis_contributions(record_id FK)|
|     status (DRAFT|SUBMITTED|...)   |    |  +------------------------------------+
|     created_at                     |    |
+------------------------------------+    |  +------------------------------------+
                  |                       |  |        csr_media_attachments       |
                  v                       |  +------------------------------------+
+------------------------------------+    |  | PK  id                             |
|        csr_submission_logs         |    |  |     owner_type (RECORD|SUBMISSION) |
+------------------------------------+    +--|     owner_id                       |
| PK  id                             |       |     file_key                       |
| FK  submission_id                  |       |     visibility (PUBLIC|PRIVATE)    |
| FK  actor_user_id                  |       +------------------------------------+
|     from_status -> to_status       |
+------------------------------------+
```

# **9\. Kebutuhan Non-Fungsional & Keamanan Privasi**

| Parameter | Spesifikasi & Kebijakan Teknis |
| :---- | :---- |
| **Privasi Data (UU PDP)** | \* Dokumen identitas (KTP), nomor kontak pribadi, dan proposal mentah disimpan di *PRIVATE Storage Bucket*.\* Akses berkas privat oleh Admin wajib menggunakan *Temporary Signed URL* (masa berlaku maks 15 menit).\* Foto kegiatan penyaluran disimpan pada *PUBLIC Storage Bucket*. Identitas penerima perorangan di-masking secara otomatis pada tampilan publik. |
| **Performa & SEO** | \* Menggunakan Server-Side Rendering (SSR) atau Static Site Generation (SSG) untuk halaman katalog publik.\* Optimasi Open Graph Metadata agar tautan penyaluran CSR tampil informatif saat dibagikan ke WhatsApp / media sosial. |
| **Keamanan Akses** | \* Penerapan RBAC ketat di sisi server untuk seluruh endpoint Admin.\* Validasi tipe file (MIME type) dan pembatasan ukuran berkas unggahan (maks 5 MB).\* Penerapan *Rate Limiting* pada endpoint registrasi, login, dan pengajuan formulir untuk mencegah *spam/abuse*. |
| **Aksesibilitas UI** | Mobile-First UI/UX untuk memudahkan pengajuan bantuan dari smartphone. |

# **10\. Roadmap Implementasi Bertahap (Phased Rollout)**

```
2026 Q4               2027 Q1               2027 Q2
+---------------------+---------------------+---------------------+
| Fase 1: MVP Core    | Fase 2: Automation  | Fase 3: Analytics   |
| - Landing Page      | - Email/WA Notif    | - Interactive Map   |
| - 5 Catalog Boards  | - 1-Click Convert   | - Annual Report PDF |
| - Submission Flow   | - Interactive Cal.  | - Main Web Integr.  |
| - Basic Admin UI    | - Export Excel/PDF  |                     |
+---------------------+---------------------+---------------------+
```

| Fase | Fokus Pengembangan | Fitur Utama |
| :---- | :---- | :---- |
| **Fase 1** *(MVP)* | Papan Informasi & Pengajuan Inti | \* Landing Page CSR Digitek Perkasa (adaptasi layout Kitabisa ORG).\* Module Read & Filter Publik untuk 5 Kategori CSR.\* Auth Pemohon (Registrasi, Login, Profil) & Form Pengajuan CSR \+ File Upload.\* Dashboard Admin: CRUD 5 Kategori & Antrean Review/Approval Pengajuan. |
| **Fase 2** | Transparansi Lanjutan & Otomatisasi | \* Notifikasi otomatis status pengajuan via Email dan WhatsApp Gateway.\* Fitur konversi satu klik dari pengajuan *APPROVED* menjadi entri publik.\* Tampilan Kalender Interaktif untuk Jadwal Pembagian Nasi Kotak.\* Ekspor laporan rekapitulasi data (PDF & Excel) untuk manajemen internal. |
| **Fase 3** | Analitik Dampak & Integrasi | \* Peta Interaktif Sebaran Wilayah Penyaluran CSR.\* Modul Laporan Dampak Tahunan (*Annual CSR Impact Report*) unduh-langsung.\* Integrasi navigasi dan SSO terpadu dengan portal utama `digitekperkasa.com`. |

# **11\. Poin Diskusi Terbuka (Keputusan Sebelum Development)**

1. **Transparansi Nominal Dana**: Apakah nilai Rupiah pada subsidi tenaga pengajar dan kontribusi LAZIS ditampilkan rinci per entri, atau ditampilkan sebagai angka agregat total tahunan?  
2. **Kebijakan Privasi Penerima Manfaat**: Apakah nama lengkap pengajar dan foto penerima manfaat ditampilkan terbuka, atau wajib menggunakan nama inisial dan penyamaran wajah (*blurring*) pada foto publik?  
3. **Cakupan Wilayah & Kelayakan Pengajuan**: Apakah pengajuan CSR terbuka secara nasional, atau diprioritaskan untuk wilayah operasional utama perusahaan saja?  
4. **Struktur Domain & Routing Web**: Apakah menggunakan subdomain `csr.digitekperkasa.com` atau subfolder `digitekperkasa.com/csr` (terkait strategi SEO dan konfigurasi SSL/CDN)?  
5. **Mekanisme Verifikasi Akun Pemohon**: Apakah verifikasi akun pemohon cukup melalui tautan email, atau memerlukan OTP WhatsApp untuk meminimalisir pendaftaran spam?

