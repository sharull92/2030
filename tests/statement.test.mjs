// Ujian pembaca statement PDF (data REKAAN sahaja — jangan letak statement sebenar dalam repo).
// Jalankan: node --test tests/statement.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../pelan-2030.html", import.meta.url), "utf8");
const src = html.split("// @logic-start")[1].split("// @logic-end")[0];
const L = new Function(src.replace(/^.*\n/, "") + "\nreturn { normalize, parseStatement, planStatementImport, stRecord, stSource, weekStatus, stKey, stLayout, pdfRows, cardCalc, uploadRecords, resetFinance, stCat, budgetStatus, catKey, setBalance, acctBalances };")();
const T = new Date(2026, 11, 17);
const brief = p => p.rows.map(r => [r.date, r.type, r.amount, r.transfer ? "T" : ""].join(" ").trim());

test("TNG eWallet: baru→lama, jumlah tanpa tanda, baki berjalan, reload = pindahan, gagal dilangkau", () => {
  const p = L.parseStatement([
    "Touch 'n Go eWallet Transaction History",
    "Date Status Transaction Type Reference Description Details Amount (RM) Wallet Balance",
    "15/12/2026 18:20 Success Payment 8812 RESTORAN NASI KANDAR Kuala Lumpur RM14.50 RM70.80",
    "14/12/2026 09:02 Failed Payment 8811 SHOPEE RM99.00 RM85.30",
    "14/12/2026 09:01 Success Reload 8810 Reload via FPX RM50.00 RM85.30",
    "13/12/2026 07:55 Success Toll 8809 PLUS Highway RM5.30 RM35.30",
    "12/12/2026 12:00 Success Receive from Wallet 8808 AHMAD RM20.00 RM40.60",
    "11/12/2026 12:00 Success DuitNow QR 8807 KEDAI KOPI RM4.40 RM20.60"
  ], T);
  assert.equal(p.src, "tng"); assert.equal(p.card, false);
  assert.deepEqual(brief(p), ["2026-12-15 out 14.5", "2026-12-14 in 50 T", "2026-12-13 out 5.3", "2026-12-12 in 20", "2026-12-11 out 4.4"]);
  assert.match(p.rows[0].desc, /RESTORAN NASI KANDAR/);
  assert.equal(p.from, "2026-12-11"); assert.equal(p.to, "2026-12-15");
});

test("Maybank: dd/mm/yy, tanda +/− di belakang, keterangan berbilang baris", () => {
  const p = L.parseStatement([
    "Malayan Banking Berhad (Maybank) STATEMENT OF ACCOUNT",
    "STATEMENT DATE : 15/12/26",
    "ENTRY DATE TRANSACTION DESCRIPTION TRANSACTION AMOUNT STATEMENT BALANCE",
    "BEGINNING BALANCE 1,000.00",
    "01/12/26 TRANSFER FR A/C 5,172.00+ 6,172.00",
    "SWIS RESOURCES SDN BHD",
    "GAJI NOV",
    "03/12/26 SALE DEBIT 86.20- 6,085.80",
    "LOTUS'S PUCHONG",
    "05/12/26 FUND TRANSFER TO A/ 100.00- 5,985.80",
    "TNG DIGITAL SDN BHD",
    "ENDING BALANCE 5,985.80"
  ], T);
  assert.equal(p.src, "mbb");
  assert.deepEqual(brief(p), ["2026-12-01 in 5172", "2026-12-03 out 86.2", "2026-12-05 out 100 T"]);
  assert.match(p.rows[0].desc, /SWIS RESOURCES/);
  const plan = L.planStatementImport(L.normalize({}), p);
  assert.equal(plan[1].cat, "Barang dapur");
  assert.equal(plan[0].cat, "Gaji");
  assert.equal(plan[2].include, false, "pindahan ke TNG tidak dipilih secara lalai");
});

test("CIMB: dd/mm/yyyy, lajur keluar/masuk + baki, baki dibawa", () => {
  const p = L.parseStatement([
    "CIMB Bank Berhad",
    "Date Description Withdrawal Deposits Tax Balance",
    "OPENING BALANCE 2,500.00",
    "02/12/2026 IBG CREDIT PAYROLL 3,000.00 5,500.00",
    "04/12/2026 DUITNOW TRANSFER ALI BIN ABU 250.00 5,250.00",
    "06/12/2026 PETRONAS SETIA ALAM 60.00 5,190.00",
    "07/12/2026 CREDIT CARD PAYMENT CIMB VISA 500.00 4,690.00"
  ], T);
  assert.equal(p.src, "cimb");
  assert.deepEqual(brief(p), ["2026-12-02 in 3000", "2026-12-04 out 250", "2026-12-06 out 60", "2026-12-07 out 500"]);
  const plan = L.planStatementImport(L.normalize({}), p);
  assert.deepEqual(plan.map(x => x.cat), ["Gaji", "Pindahan wang", "Minyak", "Kad kredit"]);
});

test("Public Islamic Bank: tarikh dd/mm tanpa tahun (penyata Jan → transaksi Dis tahun lepas)", () => {
  const p = L.parseStatement([
    "PUBLIC ISLAMIC BANK BERHAD",
    "Statement Date 05 Jan 2027",
    "Date Transaction Debit Credit Balance",
    "Balance B/F 800.00",
    "28/12 DR CARD PURCHASE SPEEDMART 99 23.40 776.60",
    "02/01 IBG INWARD CR GAJI SWIS 5,172.00 5,948.60"
  ], new Date(2027, 0, 6));
  assert.equal(p.src, "pbb");
  assert.deepEqual(brief(p), ["2026-12-28 out 23.4", "2027-01-02 in 5172"]);
});

test("Kad kredit Public Islamic Bank: dua tarikh, CR = bayaran, jumlah RM paling akhir", () => {
  const p = L.parseStatement([
    "Public Islamic Bank Visa Platinum Credit Card-i",
    "Card No 4321 XXXX XXXX 1234   Credit Limit RM 8,000.00   Minimum Payment RM 50.00",
    "Payment Due Date 28/12/2026",
    "Posting Date Transaction Date Description Amount (RM)",
    "02/12 01/12 SHOPEE MALAYSIA 27.63",
    "05/12 05/12 PAYMENT RECEIVED - THANK YOU 500.00 CR",
    "07/12 06/12 NETFLIX.COM USD 10.00 45.20"
  ], T);
  assert.equal(p.src, "pbb"); assert.equal(p.card, true);
  assert.deepEqual(brief(p), ["2026-12-01 out 27.63", "2026-12-05 in 500", "2026-12-06 out 45.2"]);   // tarikh transaksi (lebih awal), bukan tarikh pos
  const S = L.normalize({ cards: [{ id: "k", name: "PBB Visa" }] });
  const plan = L.planStatementImport(S, p);
  const r = L.stRecord(plan[1], p, "k");
  assert.equal(r.list, "cardTx"); assert.equal(r.rec.type, "bayar"); assert.equal(r.rec.cardId, "k");
  assert.equal(L.stRecord(plan[0], p, "k").rec.cat, "Belian dalam talian");
});

test("upload semula: id sama → 'ada'; rekod manual sama jumlah/tarikh → 'mungkin pendua'", () => {
  const lines = ["CIMB Bank", "OPENING BALANCE 100.00", "06/12/2026 PETRONAS 60.00 40.00", "07/12/2026 KEDAI A 10.00 30.00", "07/12/2026 KEDAI A 10.00 20.00"];
  const p = L.parseStatement(lines, T);
  const S = L.normalize({ tx: [{ id: "m1", date: "2026-12-07", type: "out", cat: "Makan", amount: 10 }] });
  const plan = L.planStatementImport(S, p);
  assert.equal(new Set(plan.map(x => x.id)).size, 3, "dua transaksi serupa dapat id berbeza");
  assert.deepEqual(plan.map(x => x.status), ["baru", "mungkin", "mungkin"]);
  S.tx.push(L.stRecord(plan[0], p).rec);
  assert.equal(L.planStatementImport(S, p)[0].status, "ada");
  // kategori dipelajari dari transaksi statement lama yang sama kedai
  S.tx[1].cat = "Minyak kereta";
  assert.equal(L.planStatementImport(S, L.parseStatement(["CIMB Bank", "OPENING BALANCE 100.00", "20/12/2026 PETRONAS 70.00 30.00"], T))[0].cat, "Minyak kereta");
});

test("status upload minggu ini (minggu bermula Isnin)", () => {
  const S = L.normalize({ uploads: [{ id: "u1", src: "tng", at: new Date(2026, 11, 15, 9).getTime() }, { id: "u2", src: "pbb", at: new Date(2026, 11, 12).getTime() }] });
  const w = L.weekStatus(S, T);
  assert.deepEqual(w.map(x => [x.src, x.ok]), [["tng", true], ["pbb", false], ["mbb", false], ["cimb", false]]);
});

// ---------- susun atur PDF (data rekaan meniru kedudukan teks bank sebenar) ----------
const seg = (x, s, w = s.length * 4) => ({ x, x2: x + w, s });
const row = (y, ...segs) => ({ y, segs });

test("stLayout: tarikh di tengah sel berbilang baris (PBB) → satu transaksi, jumlah 'RM' / '200.00' dicantum", () => {
  const page = [
    row(741, seg(57, "Transaction History - (CM) BASIC SAVINGS-I")),
    row(702, seg(57, "Account Holder   : SALLEH BIN ABU"), seg(300, "Public Bank Berhad")),
    row(660, seg(57, "Date")),
    // transaksi 1: 4 baris keterangan, tarikh di tengah
    row(649, seg(105, "CR CARD PYMT-ATM/EFT NO:")),
    row(638.9, seg(105, "000123456")),
    row(633.7, seg(57, "15 Dec 2026"), seg(300, "-RM 200.00", 40), seg(380, "RM 224.44", 40)),
    row(628.8, seg(105, "411111XXXXXX0000 ALI")),
    row(618.7, seg(105, "ABU")),
    // transaksi 2: pindahan dari akaun sendiri (nama pemegang)
    row(607.5, seg(105, "DUITNOW TRSF CR NO: 000654321")),
    row(597.4, seg(57, "15 Dec 2026 SALLEH BIN ABU"), seg(300, "RM 30.45", 40), seg(380, "RM 424.44", 40)),
    row(587.3, seg(105, "Fund Transfer")),
    // transaksi 3: kedai, 2 baris + jumlah terpecah
    row(576.1, seg(105, "TENAGA NASIONAL"), seg(326, "-RM", 14)),
    row(570.9, seg(57, "12 Dec 2026"), seg(380, "RM 393.99", 40)),
    row(566, seg(105, "BERHAD"), seg(320, "29.55", 20)),
    row(548, seg(57, "Note:")),
    row(530, seg(57, "This is a computer generated receipt."))
  ];
  const lines = L.stLayout([page], T);
  const p = L.parseStatement(lines, T);
  assert.equal(p.src, "pbb"); assert.equal(p.card, false);
  assert.deepEqual(p.rows.map(r => [r.date, r.type, r.amount]), [["2026-12-15", "out", 200], ["2026-12-15", "in", 30.45], ["2026-12-12", "out", 29.55]]);
  assert.ok(p.rows[0].bill, "bayaran kad kredit = bil");
  assert.equal(p.rows[0].desc, "CR CARD PYMT-ATM/EFT ALI ABU");
  assert.ok(p.rows[1].transfer, "pindahan dari nama sendiri tidak dikira pendapatan");
  assert.equal(p.rows[2].desc, "TENAGA NASIONAL BERHAD");
  const plan = L.planStatementImport(L.normalize(null), p);
  assert.equal(plan[2].cat, "Bil");
  assert.deepEqual(plan.map(x => x.include), [true, false, true]);
});

test("pdfRows: teks diputar 90° (TNG landskap) dibaca ikut arah bacaan; bahagian GO+ diabaikan", () => {
  const it = (x, y, s) => ({ str: s, transform: [0, 10, -10, 0, x, y], width: s.length * 5 });
  // setiap transaksi = satu "baris" pada x tetap; lajur Rujukan turun 4 sub-baris (11.6) seperti PDF sebenar
  const tx = (x, cells) => [...Object.entries(cells).map(([y, s]) => it(x, +y, s)), ...[1, 2, 3, 4].map(k => it(x + 11.6 * k, 230, "TNGOW" + k + "MY171316"))];
  const items = [
    it(-80, 20, "TNG WALLET TRANSACTION HISTORY"),
    it(-60, 20, "Registered Name"), it(-60, 140, "ALI BIN ABU"),
    ...tx(29, { 20: "18/11/2026", 80: "Success", 140: "Reload", 295: "Quick Reload Payment (via GO+", 682: "RM2.71", 782: "RM2.71" }),
    it(40.6, 295, "Balance)"),
    ...tx(87, { 20: "18/11/2026", 80: "Success", 140: "RFID Payment", 295: "ELITE - USJ", 460: "18/11/2026 06:28 AM", 682: "RM2.71", 782: "RM0.00" }),
    ...tx(145, { 20: "19/11/2026", 80: "Success", 140: "DuitNow QR TNGD", 295: "SITI BINTI ABU", 682: "RM5.00", 782: "RM5.00" }),
    it(260, 20, "GO+ TRANSACTION"),
    ...tx(300, { 20: "19/11/2026", 140: "GO+ Cash In", 682: "RM50.00", 782: "RM60.00" })
  ];
  const lines = L.stLayout([L.pdfRows(items)], T);
  assert.match(lines.join("\n"), /^18\/11\/2026 Success +Reload/m);
  const p = L.parseStatement(lines, T);
  assert.equal(p.src, "tng");
  assert.deepEqual(p.rows.map(r => [r.date, r.type, r.amount, r.transfer]), [["2026-11-18", "in", 2.71, true], ["2026-11-18", "out", 2.71, false], ["2026-11-19", "in", 5, false]]);
  assert.equal(p.rows[1].desc, "RFID Payment ELITE - USJ");
  assert.equal(L.planStatementImport(L.normalize(null), p)[1].cat, "Tol");
});

test("kad: '-RM' = belanja, tanpa tanda = bayaran; tambah nilai TNG = 'pindah' (hutang kad, bukan belanja)", () => {
  const p = L.parseStatement([
    "Transaction History - MASTER GOLD-i", "Card No. : 4111 11** **** 0000", "Posting Date Transaction Date Description Amount",
    "Unposted 17 Dec 2026 SHELL - JALAN UTAMA SELANGOR MYS -RM 8.20", "",
    "15 Dec 2026 15 Dec 2026 MOBILE BANKING PAYMENT RECD-THANK YOU RM 200.00", "",
    "15 Dec 2026 14 Dec 2026 TNG-EWALLET ECOM 2-EC KUALA LUMPUR MYS -RM 50.50", "",
    "Public Bank Berhad"
  ], T);
  assert.equal(p.card, true);
  assert.deepEqual(p.rows.map(r => [r.date, r.type, r.amount]), [["2026-12-17", "out", 8.2], ["2026-12-15", "in", 200], ["2026-12-14", "out", 50.5]]);
  const S = L.normalize({ cards: [{ id: "k", name: "PBB", limit: 5000 }] });
  const plan = L.planStatementImport(S, p);
  assert.ok(plan.every(x => x.include));
  for (const it of plan) { const { list, rec } = L.stRecord(it, p, "k"); S[list].push(rec); }
  assert.deepEqual(S.cardTx.map(t => t.type), ["belanja", "bayar", "pindah"]);
  assert.equal(L.cardCalc(S, S.cards[0], T).balance, 0, "8.20 + 50.50 − 200 → 0 (tidak negatif)");
  assert.equal(S.cardTx[2].cat, "Tambah nilai e-wallet");
});

test("jumlah dengan ruang selepas titik (CIMB 'MYR 30. 45') & mata wang asing diabaikan", () => {
  const p = L.parseStatement([
    "Account Details and Transaction History", "Date Transaction Details Money In Money Out Balance",
    "15 Dec 2026   DUITNOW TO ACCOUNT KEDAI   MYR 30. 45   MYR 20. 00", "",
    "10 Dec 2026   PB DEBIT CARD DR SUPABASE SG USD 2.80 0000011.60   MYR 11. 60   MYR 50. 45", ""
  ], T);
  assert.equal(p.src, "cimb");
  assert.deepEqual(p.rows.map(r => [r.type, r.amount, r.bal]), [["out", 30.45, 20], ["out", 11.6, 50.45]]);
});

test("rekod statement lama (id lain, parser lama) → 'mungkin'; padam upload ikut ids atau julat tarikh", () => {
  const p = L.parseStatement(["CIMB Bank", "OPENING BALANCE 100.00", "06/12/2026 PETRONAS 60.00 40.00", "07/12/2026 KEDAI A 10.00 30.00"], T);
  const old = { id: "st-lama", date: "2026-12-06", type: "out", cat: "Minyak", amount: 60, acct: "cimb" };
  const S = L.normalize({ tx: [old, { id: "st-lain", date: "2026-12-07", type: "out", amount: 10, acct: "mbb" }] });
  assert.deepEqual(L.planStatementImport(S, p).map(x => x.status), ["mungkin", "baru"], "akaun lain tidak dikira pendua");
  assert.deepEqual(L.uploadRecords(S, { src: "cimb", from: "2026-12-01", to: "2026-12-31" }).tx.map(t => t.id), ["st-lama"]);
  assert.deepEqual(L.uploadRecords(S, { src: "cimb", ids: ["st-lain"] }).tx.map(t => t.id), ["st-lain"]);
});

test("resetFinance: kosongkan tx/cardTx/uploads, kekal baki awal kad & data lain", () => {
  const S = L.normalize({ tx: [{ id: "a", date: "2026-01-01", type: "out", amount: 5 }], cardTx: [{ id: "o", cardId: "k", type: "awal", amount: 100 }, { id: "b", cardId: "k", type: "belanja", amount: 9 }],
    uploads: [{ id: "u" }], cards: [{ id: "k", name: "K" }], budgets: [{ id: "x", cat: "Makan", amount: 300 }], paid: { "c:2026-12": true },
    trash: { t1: { list: "tx", item: { id: "t1" } }, g1: { list: "goals", item: { id: "g1" } } } });
  const R = L.resetFinance(S);
  assert.deepEqual([R.tx.length, R.cardTx.map(t => t.id), R.uploads.length, R.cards.length, R.budgets.length, Object.keys(R.trash)], [0, ["o"], 0, 1, 1, ["g1"]]);
  assert.equal(S.tx.length, 1, "data asal tidak diubah");
});

test("kategori Tol/Minyak dikira dalam bajet bernama TOLL/PETROL; migrasi v10", () => {
  const S = L.normalize({ v: 9, settings: { monthStart: 1 },
    budgets: [{ id: "b1", cat: "PETROL", amount: 350 }, { id: "b2", cat: "TOLL", amount: 150 }],
    tx: [
      { id: "st-a", date: "2026-12-03", type: "out", cat: "Pengangkutan", amount: 2.5, note: "RFID Payment ELITE - Plaza Contoh · TNG", mkey: "rfid payment elite" },
      { id: "st-b", date: "2026-12-04", type: "out", cat: "Pengangkutan", amount: 15, note: "Grab ride · TNG", mkey: "grab" },
      { id: "m1", date: "2026-12-05", type: "out", cat: "Minyak", amount: 50, note: "" }
    ],
    cardTx: [{ id: "st-c", cardId: "k", date: "2026-12-06", type: "belanja", amount: 80, cat: "Minyak", note: "BHPETROL CONTOH" }] });
  assert.equal(S.v, 13);
  assert.equal(S.tx[0].cat, "Tol"); assert.equal(S.tx[1].cat, "Pengangkutan");
  const r = L.budgetStatus(S, "2026-12");
  assert.equal(r.rows.find(x => x.cat === "PETROL").spent, 130);
  assert.equal(r.rows.find(x => x.cat === "TOLL").spent, 2.5);
  assert.ok(!r.unbudgeted.some(x => /minyak|tol/i.test(x.cat)));
  assert.equal(L.stCat(S, { type: "out", desc: "RFID PAYMENT SMART TAG CONTOH" }, false), "TOLL");
  assert.equal(L.stCat(S, { type: "out", desc: "PETRON STESEN CONTOH" }, true), "PETROL");
  assert.equal(L.stCat(S, { type: "out", desc: "SHELL CONTOH" }, true), "PETROL");
  assert.equal(L.stCat({ ...S, budgets: [] }, { type: "out", desc: "RFID PAYMENT X" }, false), "Tol");
  assert.equal(L.catKey("Petrol"), L.catKey("minyak"));
});

test("v11: rekod Lain-lain dikategori semula (CTX = Minyak, TikTok = Belian dalam talian); kedai runcit = Barang dapur", () => {
  const S = L.normalize({ v: 10, settings: { monthStart: 1 }, budgets: [{ id: "b", cat: "PETROL", amount: 350 }],
    tx: [{ id: "st-x", date: "2026-11-26", type: "out", cat: "Lain-lain", amount: 10, note: "FPX PAYMENT TIKTOK PAYLATER · PBB", mkey: "fpx tiktok" },
         { id: "st-q", date: "2026-11-26", type: "out", cat: "Lain-lain", amount: 3, note: "DuitNow QR KEDAI CONTOH · PBB", mkey: "duitnow qr kedai" }],
    cardTx: [{ id: "st-y", cardId: "k", date: "2026-12-04", type: "belanja", amount: 69.65, cat: "Lain-lain", note: "CTX SH CONTOH SUBANG JAYA MYS", mkey: "ctx sh contoh" }] });
  assert.equal(S.tx[0].cat, "Belian dalam talian"); assert.equal(S.tx[1].cat, "Lain-lain"); assert.equal(S.cardTx[0].cat, "Minyak");
  assert.equal(L.budgetStatus(S, "2026-12").rows[0].spent, 69.65);
  // rekod lama "Lain-lain" dengan mkey sama tidak menghalang kata kunci
  assert.equal(L.stCat({ ...S, cardTx: [{ ...S.cardTx[0], cat: "Lain-lain" }] }, { type: "out", desc: "CTX SH CONTOH SUBANG JAYA MYS" }, true), "PETROL");
  for (const d of ["SHARIFF GROCER CONTOH", "FRESCA MART CONTOH", "99 SPEEDMART-1 JOHOR", "JAYA GROCER CONTOH", "LOTUS'S CONTOH", "KIFARAH FRESH MART-CYB"])
    assert.equal(L.stCat(L.normalize(null), { type: "out", desc: d }, true), "Barang dapur", d);
  for (const d of ["Shopee MY Marketplace KualaLumpur", "TIKTOK SHOP CONTOH"])
    assert.equal(L.stCat(L.normalize(null), { type: "out", desc: d }, true), "Belian dalam talian", d);
});

test("v12: transaksi auto dari 'Dah bayar' dibuang ke tong sampah; rekod lain kekal", () => {
  const S = L.normalize({ v: 11, settings: { monthStart: 1 }, paid: { "c1:2026-12": true, "k1:2026-12": true },
    tx: [{ id: "a", date: "2026-12-05", type: "out", cat: "Komitmen", amount: 200, note: "SEWA", link: "c1:2026-12" },
         { id: "b", date: "2026-12-05", type: "out", cat: "Kad kredit", amount: 300, note: "Kad", link: "k1:2026-12" },
         { id: "c", date: "2026-12-05", type: "out", cat: "Simpanan", amount: 50, note: "", link: "dep:x" },
         { id: "st-d", date: "2026-12-05", type: "out", cat: "Komitmen", amount: 200, note: "SEWA · PBB" }],
    cardTx: [{ id: "e", cardId: "k1", date: "2026-12-05", type: "bayar", amount: 300, cat: "Bayaran", note: "" },
             { id: "st-f", cardId: "k1", date: "2026-12-05", type: "bayar", amount: 300, cat: "", note: "PAYMENT" }] });
  assert.equal(S.v, 13);
  assert.deepEqual(S.tx.map(t => t.id), ["c", "st-d"]);
  assert.deepEqual(S.cardTx.map(t => t.id), ["st-f"]);
  assert.ok(S.trash.a && S.trash.b && S.trash.e);
  assert.equal(S.paid["c1:2026-12"], true);
});

test("v13: baki penutup statement (baru→lama & lama→baru) → S.balances; statement lebih lama tidak menimpa", () => {
  const tng = L.parseStatement([
    "Touch 'n Go eWallet Transaction History",
    "15/12/2026 18:20 Success Payment 8812 RESTORAN CONTOH RM14.50 RM70.80",
    "13/12/2026 07:55 Success Toll 8809 PLUS Highway RM5.30 RM85.30",
    "11/12/2026 12:00 Success DuitNow QR 8807 KEDAI KOPI RM4.40 RM90.60"
  ], T);
  assert.deepEqual(tng.closing, { bal: 70.8, date: "2026-12-15" });
  const mbb = L.parseStatement([
    "Malayan Banking Berhad (Maybank) STATEMENT OF ACCOUNT", "STATEMENT DATE : 15/12/26",
    "BEGINNING BALANCE 1,000.00",
    "01/12/26 TRANSFER FR A/C 5,172.00+ 6,172.00",
    "03/12/26 SALE DEBIT 86.20- 6,085.80"
  ], T);
  assert.deepEqual(mbb.closing, { bal: 6085.8, date: "2026-12-03" });
  const S = L.normalize({ v: 12 });
  assert.equal(S.v, 13); assert.deepEqual(S.balances, {});
  assert.equal(L.setBalance(S, tng, "a.pdf", 1), true);
  assert.equal(L.setBalance(S, mbb, "b.pdf", 1), true);
  assert.equal(L.setBalance(S, { ...tng, closing: { bal: 5, date: "2026-11-30" } }, "old.pdf", 2), false);
  assert.equal(L.setBalance(S, { ...tng, card: true }, "c.pdf", 2), false);
  const ab = L.acctBalances(S);
  assert.deepEqual(ab.list.map(x => x.src), ["tng", "mbb"]);
  assert.equal(ab.total, 6156.6);
});

test("TNG: baki = dompet + GO+ (baris GO+ terkini; faedah 4 perpuluhan)", () => {
  const p = L.parseStatement([
    "TNG WALLET TRANSACTION HISTORY",
    "16/12/2026 Success RFID Payment 1 ELITE - CONTOH RM2.71 RM0.00",
    "17/12/2026 Success RFID Payment 2 ELITE - CONTOH RM2.10 RM0.00",
    "GO+ TRANSACTION",
    "Date Status Transaction Type Reference Description Details Amount (RM) GO+ Balance",
    "16/12/2026 Success GO+ Daily Earnings MMF1 Daily Interest RM0.0028 RM28.96",
    "17/12/2026 Success GO+ Daily Earnings MMF2 Daily Interest RM0.0023 RM23.54"
  ], T);
  assert.equal(p.rows.length, 2);
  assert.deepEqual(p.closing, { bal: 23.54, date: "2026-12-17", wallet: 0, go: 23.54 });
  const S = L.normalize(null); L.setBalance(S, p, "t.pdf", 1);
  assert.equal(S.balances.tng.go, 23.54);
});
