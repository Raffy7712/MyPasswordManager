# My Password Manager

Aplikasi manajemen password berbasis CLI yang sederhana dan aman, dibangun menggunakan Node.js.

## Fitur

- Proteksi master password dengan hashing Argon2
- Create, Read, Update, dan Delete password
- Generate password otomatis
- Proteksi duplikat data
- ID otomatis diurutkan ulang setelah penghapusan

## Teknologi

- [Node.js](https://nodejs.org/)
- [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) — database lokal
- [argon2](https://github.com/ranisalt/node-argon2) — hashing password
- [inquirer](https://github.com/SBoudrias/Inquirer.js) — input interaktif CLI
- [chalk](https://github.com/chalk/chalk) — pewarnaan terminal
- [cli-table3](https://github.com/cli-table/cli-table3) — tampilan tabel
- [generate-password](https://github.com/brendanashworth/generate-password) — generator password

## Persyaratan

- Node.js v18+
- npm

## Instalasi
```bash
git clone https://github.com/Raffy7712/MyPwManager.git
cd MyPwManager
npm install
```

## Cara Penggunaan
```bash
node index.js
```

Saat pertama kali dijalankan, kamu akan diminta untuk membuat master password. Password ini diperlukan setiap kali membuka aplikasi.

## Struktur Project
```
MyPwManager/
├── db/
│   ├── db.js            # Logika database & operasi CRUD
│   └── db/
│       └── database.db  # Database SQLite (otomatis dibuat)
├── index.js             # Antarmuka CLI
├── package.json
└── README.md
```

## Format ID Password

Setiap entri password memiliki ID unik dengan format berikut:
```
PW.{urutan}.{bulan dalam romawi}.{tahun}
```

Contoh: `PW.001.II.2025`

ID akan otomatis diurutkan ulang setelah penghapusan data agar tetap rapi.

## Keamanan

- Master password di-hash menggunakan **Argon2** sebelum disimpan
- Password disimpan secara lokal di database SQLite pada perangkatmu
- Tidak ada data yang dikirim ke server manapun

## Penulis

**Muhammad Raffi**
- GitHub: [@Raffy7712](https://github.com/Raffy7712)
- Email: muhammad.raffi91940@gmail.com

## Lisensi

Project ini hanya untuk penggunaan pribadi.