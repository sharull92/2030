// Ujian pembaca statement PDF (data REKAAN sahaja — jangan letak statement sebenar dalam repo).
// Jalankan: node --test tests/statement.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../pelan-2030.html", import.meta.url), "utf8");
const src = html.split("// @logic-start")[1].split("// @logic-end")[0];
const L = new Function(src.replace(/^.*\n/, "") + "\nreturn { normalize, parseStatement, planStatementImport, stRecord, stSource, weekStatus, stKey };")();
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
  assert.deepEqual(brief(p), ["2026-12-02 out 27.63", "2026-12-05 in 500", "2026-12-07 out 45.2"]);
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
