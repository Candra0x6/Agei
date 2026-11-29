# Product Requirements Document (PRD)

## QIE Agent Studio

**Versi:** 1.0\
**Status:** Draft untuk review client\
**Produk:** Visual platform untuk membangun, mengatur izin, dan
menjalankan AI Agent Actions di ekosistem QIE

------------------------------------------------------------------------

## 1. Ringkasan Produk

QIE Agent Studio adalah platform visual yang memungkinkan pengguna
membuat kemampuan atau *actions* untuk AI Agent tanpa harus membangun
semuanya dari awal.

Pengguna dapat memilih komponen yang tersedia, menyusunnya menjadi
sebuah workflow, mengatur izin dan batas penggunaan, menghubungkannya ke
AI Agent, lalu memublikasikannya agar dapat digunakan kembali.

Platform ini berfokus pada tiga nilai utama:

1.  **Build visually:** Membuat action melalui antarmuka drag-and-drop.
2.  **Authorize securely:** Mengatur wallet, identitas, batas
    pengeluaran, dan izin penggunaan.
3.  **Execute and monetize:** Menjalankan action melalui MCP serta
    mendukung pembayaran layanan menggunakan x402 di jaringan QIE.

QIE Agent Studio ditujukan bagi developer, builder, dan tim produk yang
ingin menyediakan kemampuan untuk AI Agent dengan proses yang lebih
mudah, terkontrol, dan dapat digunakan kembali.

## 2. Masalah yang Ingin Diselesaikan

Saat ini, membuat kemampuan yang dapat digunakan AI Agent sering
membutuhkan beberapa pekerjaan terpisah:

-   Mencari dan menghubungkan berbagai layanan.
-   Menyiapkan integrasi wallet dan blockchain.
-   Mengatur izin agar AI Agent tidak memiliki akses berlebihan.
-   Menambahkan sistem pembayaran untuk layanan berbayar.
-   Menyediakan cara agar kemampuan tersebut dapat digunakan oleh
    berbagai AI Agent.

Proses ini dapat memakan waktu dan membuat developer harus membangun
ulang fungsi yang sebenarnya sudah pernah dibuat oleh pihak lain.

QIE Agent Studio menyatukan proses tersebut dalam satu platform visual
dengan komponen yang dapat digunakan kembali.

## 3. Tujuan Produk

### Tujuan utama

-   Memudahkan pengguna membuat AI Agent Actions tanpa harus memulai
    dari nol.
-   Menyediakan cara visual untuk menghubungkan layanan, wallet, dan
    fitur pembayaran.
-   Memberikan kontrol kepada pemilik atas izin dan batas penggunaan AI
    Agent.
-   Memungkinkan action dipublikasikan dan digunakan oleh AI Agent yang
    kompatibel dengan MCP.
-   Mendukung monetisasi layanan melalui pembayaran x402.

### Bukan tujuan utama MVP

-   Menjadi platform untuk melatih atau membuat model AI.
-   Menggantikan seluruh platform otomasi dan workflow yang sudah ada.
-   Menyediakan marketplace terbuka dengan sistem pembayaran dan komisi
    yang lengkap sejak versi pertama.
-   Mendukung semua blockchain dan semua layanan eksternal sejak
    peluncuran awal.

## 4. Target Pengguna

### 4.1 Developer

Membuat action dan integrasi yang dapat digunakan AI Agent, baik untuk
kebutuhan sendiri maupun untuk dibagikan kepada pengguna lain.

**Kebutuhan utama:** proses pembuatan lebih cepat, komponen siap pakai,
pengaturan yang jelas, dan opsi publikasi.

### 4.2 AI Agent Builder

Menyusun kemampuan untuk AI Agent tanpa harus membangun setiap integrasi
secara manual.

**Kebutuhan utama:** workflow visual, koneksi ke layanan, dan cara
menghubungkan action ke agent.

### 4.3 Bisnis atau penyedia layanan

Menyediakan layanan digital yang dapat diakses AI Agent dan, bila
diperlukan, mengenakan biaya berdasarkan penggunaan.

**Kebutuhan utama:** kontrol akses, aturan harga, pembayaran otomatis,
dan pemantauan penggunaan.

### 4.4 Pengguna atau pemilik wallet

Memberikan izin kepada AI Agent untuk melakukan aktivitas tertentu
dengan batas yang dapat dikendalikan.

**Kebutuhan utama:** transparansi, batas pengeluaran, persetujuan, dan
kemampuan mencabut izin.

## 5. Ruang Lingkup Produk

QIE Agent Studio terdiri dari area fitur berikut:

1.  Dashboard.
2.  Visual Action Builder.
3.  Component Library.
4.  Action Configuration.
5.  Permission and Spending Controls.
6.  AI Agent Connection.
7.  Publish and Deployment.
8.  Action Library.
9.  Execution History and Analytics.

------------------------------------------------------------------------

## 6. Fitur Utama

### 6.1 Dashboard

Dashboard menjadi halaman utama setelah pengguna masuk.

**Informasi yang ditampilkan:** - Daftar action yang telah dibuat. -
Status action: Draft, Published, atau Paused. - Jumlah eksekusi. -
Ringkasan penggunaan dan pembayaran. - Aktivitas terbaru. - Akses cepat
untuk membuat action baru.

**Aksi pengguna:** - Membuat action baru. - Membuka dan mengedit
action. - Mengaktifkan atau menonaktifkan action. - Melihat riwayat
aktivitas.

### 6.2 Visual Action Builder

Fitur inti QIE Agent Studio. Pengguna membuat action dengan memilih
komponen dari library dan menyusunnya dalam workspace visual.

**Kemampuan utama:** - Menambahkan komponen ke workspace dengan
drag-and-drop. - Menghubungkan komponen untuk menentukan urutan
proses. - Memilih komponen dan mengatur detailnya. - Menghapus,
mengganti, atau menyusun ulang komponen. - Menyimpan workflow sebagai
draft. - Menjalankan uji coba sebelum dipublikasikan.

**Contoh workflow:**

Trigger permintaan agent → Verifikasi identitas → Pemeriksaan izin
wallet → Pembayaran x402 → Memanggil API atau layanan → Mengembalikan
hasil ke agent.

Pengguna harus dapat memahami alur melalui tampilan visual tanpa perlu
memahami detail implementasi di baliknya.

### 6.3 Component Library

Library menyediakan komponen siap pakai yang dapat ditambahkan ke
workflow.

**Komponen prioritas MVP:**

  -----------------------------------------------------------------------
  Komponen                            Kegunaan
  ----------------------------------- -----------------------------------
  QIE Wallet                          Menghubungkan wallet dan mengatur
                                      otorisasi pengguna

  QIE ID                              Memeriksa identitas atau
                                      persyaratan kepercayaan jika
                                      tersedia

  x402 Payment                        Mengatur pembayaran untuk
                                      penggunaan layanan

  API Request                         Menghubungkan workflow ke layanan
                                      API eksternal

  DEX Swap                            Menyediakan action penukaran token
                                      melalui layanan QIE yang didukung

  Token Transfer                      Menyediakan action transfer token
                                      dengan izin yang sesuai

  Condition                           Menentukan aturan atau kondisi
                                      sebelum action dijalankan

  MCP Connector                       Menghubungkan action dengan MCP
                                      Server lain
  -----------------------------------------------------------------------

Setiap komponen memiliki: - Nama dan deskripsi. - Informasi fungsi. -
Pengaturan yang relevan. - Panduan penggunaan. - Indikator jika komponen
membutuhkan koneksi atau izin tambahan.

### 6.4 Action Configuration

Setiap action memiliki halaman atau panel pengaturan.

**Informasi yang dapat diatur:** - Nama action. - Deskripsi dan
tujuan. - Komponen yang digunakan. - Input yang dibutuhkan. - Hasil yang
akan diberikan. - Status publikasi. - Aturan penggunaan.

Pengguna dapat mengatur informasi action agar mudah dikenali ketika
digunakan oleh AI Agent lain.

### 6.5 Permission and Spending Controls

Fitur ini memastikan pemilik tetap memiliki kendali atas aktivitas AI
Agent.

**Pengaturan yang diharapkan:** - Wallet yang digunakan. - Token atau
aset yang diizinkan. - Batas pengeluaran per transaksi. - Batas
pengeluaran harian atau periode tertentu. - Jenis action yang
diizinkan. - Masa berlaku izin. - Persyaratan identitas atau Trust Score
jika didukung. - Persetujuan pengguna untuk aktivitas tertentu. -
Kemampuan menonaktifkan atau mencabut izin.

**Prinsip produk:** AI Agent hanya boleh melakukan aktivitas sesuai izin
yang diberikan. Aktivitas yang melewati batas atau tidak memenuhi
persyaratan harus ditolak atau meminta persetujuan tambahan.

### 6.6 x402 Payment Configuration

Pengguna dapat menambahkan pembayaran berbasis x402 ke action atau
layanan yang disediakan.

**Pengaturan utama:** - Mengaktifkan atau menonaktifkan pembayaran. -
Memilih aset pembayaran yang didukung, seperti QUSDC atau QIE. -
Menentukan harga per penggunaan atau per request. - Menentukan action
atau layanan yang berbayar. - Melihat status pembayaran dan
penggunaan. - Menentukan aturan akses setelah pembayaran terverifikasi.

Fitur ini memungkinkan penyedia layanan memonetisasi action berdasarkan
penggunaan.

### 6.7 AI Agent Connection

Pengguna dapat menghubungkan action yang telah dipublikasikan ke AI
Agent atau aplikasi yang mendukung MCP.

**Informasi dan kemampuan:** - Alamat atau endpoint MCP untuk action
yang dipublikasikan. - Informasi autentikasi atau kredensial akses. -
Panduan koneksi untuk platform yang didukung. - Status koneksi dan
aktivitas penggunaan. - Kemampuan membuat ulang atau mencabut
kredensial.

Pengalaman koneksi harus sederhana dan menyediakan instruksi yang jelas.
Dukungan setiap platform mengikuti kemampuan dan persyaratan platform
tersebut.

### 6.8 Publish and Deployment

Setelah workflow selesai dan berhasil diuji, pengguna dapat
memublikasikannya.

**Tahapan publikasi:** 1. Memeriksa kelengkapan workflow. 2. Meninjau
izin dan pengaturan pembayaran. 3. Menjalankan pengujian. 4.
Memublikasikan action. 5. Mendapatkan endpoint dan informasi akses. 6.
Membagikan atau menghubungkan action ke AI Agent.

Pengguna dapat memperbarui, menjeda, atau menarik publikasi action.

### 6.9 Action Library

Action Library menyimpan action yang dibuat pengguna dan action yang
tersedia untuk digunakan kembali.

**Kemampuan MVP:** - Melihat action milik sendiri. - Menggunakan kembali
action yang sudah dibuat. - Membuat salinan action sebagai dasar
workflow baru. - Melihat detail dan status action.

**Pengembangan berikutnya:** - Berbagi action dengan pengguna lain. -
Publikasi action ke marketplace. - Komponen atau action berbayar. -
Rating, ulasan, dan statistik penggunaan. - Pengaturan pembagian
pendapatan untuk kreator.

### 6.10 Execution History and Analytics

Pengguna dapat memahami bagaimana action digunakan.

**Informasi yang ditampilkan:** - Waktu eksekusi. - Nama action. -
Status berhasil atau gagal. - Penggunaan komponen. - Informasi
pembayaran jika ada. - Jumlah request. - Ringkasan pendapatan untuk
action berbayar.

Informasi sensitif seperti kredensial dan data rahasia tidak boleh
ditampilkan dalam riwayat.

------------------------------------------------------------------------

## 7. Alur Penggunaan Utama

### Flow A --- Membuat dan memublikasikan action

1.  Pengguna masuk ke QIE Agent Studio.
2.  Pengguna memilih **Create New Action**.
3.  Pengguna memberi nama dan deskripsi action.
4.  Pengguna memilih komponen dari Component Library.
5.  Pengguna menyusun dan menghubungkan komponen di workspace.
6.  Pengguna mengatur setiap komponen.
7.  Pengguna mengatur izin dan batas penggunaan.
8.  Pengguna menjalankan uji coba.
9.  Pengguna memublikasikan action.
10. Platform menyediakan endpoint dan informasi koneksi MCP.

**Hasil:** action yang siap dihubungkan ke AI Agent sesuai izin yang
ditentukan.

### Flow B --- Menghubungkan action ke AI Agent

1.  Pengguna membuka action yang telah dipublikasikan.
2.  Pengguna memilih menu **Connect Agent**.
3.  Platform menampilkan endpoint dan metode autentikasi yang tersedia.
4.  Pengguna mengikuti panduan koneksi pada aplikasi AI yang digunakan.
5.  Pengguna menguji koneksi.
6.  Pengguna dapat melihat aktivitas penggunaan action.

**Hasil:** AI Agent dapat menemukan dan menggunakan action sesuai akses
yang diberikan.

### Flow C --- Menjalankan action dengan pembayaran x402

1.  AI Agent meminta akses ke layanan atau action berbayar.
2.  Sistem menampilkan atau memproses permintaan pembayaran x402.
3.  Persyaratan identitas dan izin diperiksa jika diwajibkan.
4.  Pembayaran dilakukan sesuai otorisasi dan batas yang berlaku.
5.  Pembayaran diverifikasi.
6.  Layanan atau action dijalankan setelah persyaratan terpenuhi.
7.  Hasil dikembalikan kepada AI Agent.
8.  Aktivitas tercatat pada riwayat penggunaan.

**Hasil:** layanan berbayar dapat digunakan oleh AI Agent dengan proses
pembayaran yang terukur.

### Flow D --- Mengatur atau mencabut izin

1.  Pengguna membuka pengaturan izin action atau wallet.
2.  Pengguna melihat izin dan batas yang sedang aktif.
3.  Pengguna mengubah batas, masa berlaku, atau jenis aktivitas yang
    diizinkan.
4.  Pengguna menyimpan perubahan.
5.  Pengguna dapat mencabut izin atau menonaktifkan action kapan saja.

**Hasil:** pemilik tetap dapat mengontrol akses dan aktivitas agent.

------------------------------------------------------------------------

## 8. Kebutuhan Halaman Produk

  -----------------------------------------------------------------------
  Halaman                             Konten utama
  ----------------------------------- -----------------------------------
  Landing Page                        Penjelasan produk, manfaat, contoh
                                      penggunaan, dan CTA

  Sign In / Sign Up                   Akses akun pengguna

  Dashboard                           Ringkasan action, aktivitas, dan
                                      penggunaan

  Action Builder                      Workspace visual dan Component
                                      Library

  Component Details                   Deskripsi dan pengaturan komponen

  Permission Settings                 Wallet, batas pengeluaran, dan izin

  Agent Connections                   Endpoint, autentikasi, dan panduan
                                      koneksi

  Action Library                      Daftar action dan template

  Execution History                   Riwayat eksekusi dan status

  Analytics                           Penggunaan, pembayaran, dan
                                      pendapatan

  Account Settings                    Profil dan pengaturan akun
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 9. Prioritas Pengembangan

### MVP --- Wajib untuk versi pertama

1.  Registrasi dan akses akun.
2.  Dashboard dasar.
3.  Visual Action Builder.
4.  Component Library dengan komponen inti.
5.  Pengaturan action.
6.  Pengaturan wallet dan permission dasar.
7.  Konfigurasi x402 Payment.
8.  Koneksi MCP.
9.  Publikasi action dan endpoint.
10. Pengujian action.
11. Riwayat eksekusi dasar.

### Phase 2 --- Pengembangan lanjutan

1.  Marketplace untuk action dan komponen.
2.  Fitur berbagi dan menggunakan action milik pengguna lain.
3.  Template workflow siap pakai.
4.  Analytics dan laporan pendapatan lebih lengkap.
5.  Pengelolaan beberapa agent dan beberapa wallet.
6.  Pengaturan pembagian pendapatan kreator.
7.  Komponen buatan komunitas.
8.  Integrasi platform dan layanan tambahan.

------------------------------------------------------------------------

## 10. Kriteria Keberhasilan MVP

MVP dianggap berhasil apabila pengguna dapat menyelesaikan skenario
berikut:

-   Membuat action baru dari dashboard.
-   Menambahkan dan menghubungkan beberapa komponen melalui
    drag-and-drop.
-   Mengatur komponen tanpa harus menulis kode.
-   Mengatur batas penggunaan dan izin action.
-   Menambahkan konfigurasi pembayaran x402.
-   Menguji workflow sebelum publikasi.
-   Memublikasikan action dan mendapatkan informasi koneksi MCP.
-   Menghubungkan action ke MCP client yang didukung.
-   Menjalankan action dan melihat hasilnya.
-   Melihat riwayat eksekusi serta status pembayaran.

### Indikator produk

-   Jumlah action yang berhasil dibuat.
-   Persentase workflow yang berhasil dipublikasikan.
-   Jumlah action yang berhasil digunakan oleh AI Agent.
-   Tingkat keberhasilan eksekusi.
-   Jumlah transaksi x402 yang berhasil.
-   Jumlah action yang digunakan kembali.

------------------------------------------------------------------------

## 11. Prinsip Pengalaman Pengguna

-   **Mudah dipahami:** pengguna baru dapat memahami fungsi setiap
    komponen melalui deskripsi yang jelas.
-   **Visual terlebih dahulu:** proses utama dilakukan melalui workspace
    visual, bukan konfigurasi teknis yang rumit.
-   **Transparan:** pengguna dapat melihat izin, batas pengeluaran, dan
    biaya sebelum memublikasikan action.
-   **Terkontrol:** pengguna dapat mengubah atau mencabut izin.
-   **Reusable:** action dan komponen dapat digunakan kembali.
-   **Kompatibel:** action dapat dihubungkan ke berbagai AI Agent
    melalui standar dan metode koneksi yang didukung.
-   **Aman:** informasi sensitif dan akses wallet harus dilindungi.

------------------------------------------------------------------------

## 12. Asumsi dan Hal yang Perlu Dikonfirmasi

Beberapa hal perlu dikonfirmasi bersama client sebelum implementasi:

1.  Komponen QIE mana yang sudah tersedia dan dapat langsung
    diintegrasikan?
2.  Apakah akses QIE ID dan Trust Score sudah tersedia untuk kebutuhan
    verifikasi?
3.  Metode otorisasi wallet apa yang akan digunakan?
4.  Aset dan jaringan apa saja yang didukung untuk pembayaran x402 pada
    MVP?
5.  Apakah platform akan meng-host action, atau pengguna juga
    membutuhkan opsi self-hosting?
6.  AI Agent dan MCP client mana yang menjadi prioritas integrasi
    pertama?
7.  Apakah action hanya digunakan oleh pemilik pada MVP, atau sudah
    dapat dibagikan kepada pengguna lain?
8.  Apakah pembayaran x402 diterapkan pada penggunaan action, akses API
    eksternal, atau keduanya?

Asumsi pada dokumen ini perlu disesuaikan setelah kemampuan layanan QIE,
integrasi yang tersedia, dan kebutuhan client dikonfirmasi.

------------------------------------------------------------------------

## 13. Ringkasan Produk

QIE Agent Studio adalah platform visual untuk membangun, mengatur izin,
dan menjalankan AI Agent Actions.

Pengguna dapat menyusun workflow dari komponen yang tersedia, mengatur
wallet dan spending limit, menghubungkan action ke AI Agent melalui MCP,
serta mengaktifkan pembayaran x402 untuk layanan berbayar.

Fokus MVP adalah menghadirkan pengalaman lengkap dari **Build →
Authorize → Connect → Publish → Execute**.

Visi jangka panjangnya adalah menjadi ekosistem tempat developer dan
bisnis dapat membuat, menggunakan kembali, membagikan, dan memonetisasi
kemampuan AI Agent di atas infrastruktur QIE.
