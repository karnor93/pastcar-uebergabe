require("dotenv").config();
const express = require("express");
const nodemailer = require("nodemailer");
const PDFDocument = require("pdfkit");
const path = require("path");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");

const app = express();
app.use(express.json({ limit: "50mb" })); // Fotos als Base64 können groß sein
app.use(express.static(path.join(__dirname, "../frontend")));

const TARGET_EMAIL = "jgpautomobile@gmail.com";
const LOGO_PATH = path.join(__dirname, "../frontend/pastcar_logo.png");
const TMP_DIR = path.join(__dirname, "temp");
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR);

/* ---------- Hilfsfunktionen ---------- */
const na = (v) => (v === undefined || v === null || v === "" ? "nicht angegeben" : v);
const yn = (v) => (v ? "Ja" : "Nein");
const cb = (v) => (v ? "[x]" : "[ ]");

function base64ToBuffer(dataUrl) {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:(.+);base64,(.*)$/);
  if (!match) return null;
  return Buffer.from(match[2], "base64");
}

/* ---------- PDF-Erstellung ---------- */
function buildPdf(data, outPath) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const stream = fs.createWriteStream(outPath);
    doc.pipe(stream);

    const sectionTitle = (t) => {
      doc.moveDown(0.8);
      doc.fontSize(14).fillColor("#b8892d").font("Helvetica-Bold").text(t);
      doc.moveDown(0.2);
      doc.strokeColor("#cbd5e1").moveTo(doc.x, doc.y).lineTo(545, doc.y).stroke();
      doc.moveDown(0.4);
      doc.fillColor("#000000").font("Helvetica").fontSize(10.5);
    };
    const row = (label, value) => {
      doc.font("Helvetica-Bold").text(`${label}: `, { continued: true });
      doc.font("Helvetica").text(na(value));
    };
    const checkRow = (label, checked) => {
      doc.font("Helvetica").text(`${cb(checked)} ${label}`);
    };

    // Titel / Kopfbereich – feste Positionen, damit nichts ins Logo ragt
    if (fs.existsSync(LOGO_PATH)) {
      try { doc.image(LOGO_PATH, 252, 24, { width: 90 }); } catch (e) {}
    }
    doc.y = 125;
    doc.fontSize(20).font("Helvetica-Bold").fillColor("#0b0b0b").text("Pastcar GmbH", 50, doc.y, { align: "center", width: 495 });
    doc.moveDown(0.15);
    doc.fontSize(16).font("Helvetica-Bold").fillColor("#b8892d").text("Fahrzeugübergabeprotokoll", { align: "center" });
    doc.moveDown(0.25);
    doc.fontSize(9.5).font("Helvetica").fillColor("#475569")
      .text(`Erstellt am: ${new Date(data.meta?.erstelltAm || Date.now()).toLocaleString("de-DE")}`, { align: "center" });
    doc.fillColor("#000000");

    // Käuferdaten
    sectionTitle("1. Käuferdaten");
    const k = data.kaeufer || {};
    row("Name / Vorname", k.name);
    row("Firma", k.firma);
    row("Straße", k.strasse);
    row("PLZ / Ort", k.plzOrt);
    row("Käufertyp", k.typ);

    // Fahrzeugdaten
    sectionTitle("2. Fahrzeugdaten");
    const f = data.fahrzeug || {};
    row("Hersteller", f.hersteller);
    row("Modell", f.modell);
    row("Erstzulassung", f.ez);
    row("Kilometerstand", f.km);
    row("FIN", f.fin);
    row("Kennzeichen", f.kennzeichen);
    row("Antriebsart", f.antrieb);

    // Dokumente
    sectionTitle("3. Dokumente");
    const d = data.dokumente || {};
    checkRow("Zulassungsbescheinigung Teil I", d.zbI);
    checkRow("Zulassungsbescheinigung Teil II", d.zbII);
    checkRow("Serviceheft / Scheckheft", d.serviceheft);
    checkRow("Bordbuch", d.bordbuch);
    checkRow("HU / AU Nachweis", d.huAu);
    checkRow("Reparatur- / Wartungsnachweise", d.reparaturnachweise);
    checkRow("COC-Papiere", d.coc);
    doc.moveDown(0.2);
    row("Anzahl Schlüssel", d.schluessel);

    // Zubehör
    sectionTitle("4. Zubehör");
    const z = data.zubehoer || {};
    checkRow("Winterreifen", z.winterreifen);
    checkRow("Sommerreifen", z.sommerreifen);
    checkRow("2. Radsatz", z.radsatz2);
    checkRow("Warndreieck", z.warndreieck);
    checkRow("Verbandskasten", z.verbandskasten);
    checkRow("Warnweste", z.warnweste);
    checkRow("Navigation", z.navigation);
    checkRow("Anhängerkupplung", z.akupplung);
    doc.moveDown(0.2);
    row("Sonstiges", z.sonstiges);

    // Zustand
    sectionTitle("5. Fahrzeugzustand");
    const zu = data.zustand || {};
    checkRow("Motorlauf unauffällig", zu.motor);
    checkRow("Getriebe / Kupplung unauffällig", zu.getriebe);
    checkRow("Bremsen unauffällig", zu.bremsen);
    checkRow("Lenkung unauffällig", zu.lenkung);
    checkRow("Elektrik / Batterie unauffällig", zu.elektrik);
    checkRow("Keine sichtbaren Undichtigkeiten", zu.dichtigkeit);
    doc.moveDown(0.2);
    row("Bemerkungen", zu.bemerkung);

    // Schäden
    sectionTitle("6. Schadensdokumentation");
    const schaeden = data.schaeden || [];
    if (schaeden.length === 0) {
      doc.text("Keine Schäden erfasst.");
    } else {
      schaeden.forEach((s, i) => {
        doc.font("Helvetica-Bold").text(`Schaden ${i + 1}: `, { continued: true });
        doc.font("Helvetica").text(`${na(s.art)} – ${na(s.bereich)}`);
        if (s.beschreibung) doc.font("Helvetica").fontSize(9.5).fillColor("#475569").text(s.beschreibung).fillColor("#000").fontSize(10.5);
        if (s.foto) {
          const buf = base64ToBuffer(s.foto);
          if (buf) {
            try {
              if (doc.y > 620) doc.addPage();
              doc.image(buf, { width: 150 });
            } catch (e) {}
          }
        }
        doc.moveDown(0.4);
      });
    }

    // Fotos
    sectionTitle("7. Fotodokumentation");
    const fotos = data.fotos || {};
    const fotoLabels = { front: "Front", heck: "Heck", links: "linke Seite", rechts: "rechte Seite", innenraum: "Innenraum", km: "Kilometerstand" };
    let anyFoto = false;
    Object.keys(fotoLabels).forEach((key) => {
      if (fotos[key]) {
        anyFoto = true;
        const buf = base64ToBuffer(fotos[key]);
        if (buf) {
          if (doc.y > 600) doc.addPage();
          doc.font("Helvetica-Bold").fontSize(10).text(fotoLabels[key]);
          try { doc.image(buf, { width: 200 }); } catch (e) {}
          doc.moveDown(0.4);
        }
      }
    });
    if (!anyFoto) doc.font("Helvetica").text("Keine Fotos hinterlegt.");

    // Rechtliches – nur neue Seite, wenn wirklich zu wenig Platz vorhanden ist
    if (doc.y > 610) doc.addPage();
    sectionTitle("8. Rechtliche Bestätigung");
    const r = data.rechtliches || {};
    checkRow("Fahrzeug wurde besichtigt", r.besichtigt);
    checkRow("Probefahrt durchgeführt, sofern möglich", r.probefahrt);
    checkRow("Zustand ist bekannt und wird akzeptiert", r.zustandAkzeptiert);
    checkRow("Gebrauchsspuren entsprechend Alter und Laufleistung werden akzeptiert", r.gebrauchsspuren);
    checkRow("Kein Anspruch auf Neuwagenzustand", r.keinNeuwagen);
    checkRow("Bekannte Mängel wurden offengelegt und akzeptiert", r.maengelOffengelegt);
    checkRow("Fotodokumentation wurde erstellt", r.fotodoku);
    checkRow("Gefahrübergang erfolgt mit Übergabe", r.gefahruebergang);
    doc.moveDown(0.4);
    doc.font("Helvetica-Bold").fontSize(11).text("Zusatzbereich");
    doc.font("Helvetica").fontSize(10.5);
    checkRow("Verkauf im Kundenauftrag / Vermittlung", r.kundenauftrag);
    checkRow("Verkäufer ist Privatperson", r.privatperson);
    checkRow("Händler tritt ausschließlich als Vermittler auf", r.vermittler);

    // Unterschriften
    sectionTitle("9. Unterschriften");
    const u = data.unterschriften || {};
    doc.font("Helvetica-Bold").text("Verkäufer:");
    if (u.verkaeufer) {
      const buf = base64ToBuffer(u.verkaeufer);
      if (buf) { try { doc.image(buf, { width: 180 }); } catch (e) {} }
    } else {
      doc.font("Helvetica").text("nicht unterschrieben");
    }
    doc.moveDown(0.6);
    doc.font("Helvetica-Bold").text("Käufer:");
    if (u.kaeufer) {
      const buf = base64ToBuffer(u.kaeufer);
      if (buf) { try { doc.image(buf, { width: 180 }); } catch (e) {} }
    } else {
      doc.font("Helvetica").text("nicht unterschrieben");
    }

    doc.moveDown(1);
    doc.fontSize(8).fillColor("#94a3b8").text(
      `Protokoll-ID: ${uuidv4()} · Erstellt am ${new Date(data.meta?.erstelltAm || Date.now()).toLocaleString("de-DE")}`,
      { align: "center" }
    );

    doc.end();
    stream.on("finish", () => resolve(outPath));
    stream.on("error", reject);
  });
}

/* ---------- E-Mail-Versand ---------- */
function buildTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendMail(pdfPath, fahrzeugLabel) {
  const transporter = buildTransporter();
  await transporter.sendMail({
    from: `"Pastcar GmbH Fahrzeugübergabe" <${process.env.SMTP_USER}>`,
    to: TARGET_EMAIL,
    subject: `Pastcar GmbH – Fahrzeugübergabeprotokoll – ${fahrzeugLabel}`,
    text: "Anbei das digital erstellte Fahrzeugübergabeprotokoll der Pastcar GmbH.",
    attachments: [{ filename: "Fahrzeuguebergabeprotokoll.pdf", path: pdfPath }],
  });
}

/* ---------- API-Route ---------- */
app.post("/api/generate-pdf", async (req, res) => {
  const data = req.body;
  const filename = `uebergabe_${Date.now()}.pdf`;
  const outPath = path.join(TMP_DIR, filename);

  try {
    await buildPdf(data, outPath);
    const fahrzeugLabel = na(data?.fahrzeug?.hersteller) + " " + na(data?.fahrzeug?.modell);
    await sendMail(outPath, fahrzeugLabel);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  } finally {
    // Aufräumen nach kurzer Verzögerung
    setTimeout(() => fs.existsSync(outPath) && fs.unlinkSync(outPath), 5000);
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server läuft auf Port ${PORT}`));
