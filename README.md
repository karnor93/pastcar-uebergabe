# Pastcar GmbH – Digitale Fahrzeugübergabe

Mobile-first Progressive Web App im Pastcar-Design für Verkäufer & Käufer zur gemeinsamen Fahrzeugübergabe.
Am Ende wird automatisch ein PDF-Übergabeprotokoll erstellt und per E-Mail an
**jgpautomobile@gmail.com** gesendet.

## Wichtige Eigenschaften
- **Kein Pflichtfeld.** Jeder Schritt kann übersprungen werden.
- Leere Felder erscheinen im PDF als „nicht angegeben“, leere Unterschriften als „nicht unterschrieben“.
- Fortschritt wird lokal im Browser (localStorage) zwischengespeichert, falls die Übergabe unterbrochen wird.
- Als PWA installierbar (Android: "Zum Startbildschirm hinzufügen", iOS Safari: "Teilen" → "Zum Home-Bildschirm").

## Projektstruktur
```
fahrzeugübergabe-pwa/
├── frontend/          # Statische PWA (HTML/JS/Tailwind CDN, keine Build-Tools nötig)
│   ├── index.html
│   ├── manifest.json
│   ├── sw.js
│   ├── icon-192.png   # (selbst ergänzen, siehe unten)
│   └── icon-512.png   # (selbst ergänzen, siehe unten)
└── backend/           # Express-Server: PDF-Erstellung (PDFKit) + E-Mail (Nodemailer)
    ├── server.js
    ├── package.json
    └── .env.example
```

## 1. Icons ergänzen
Lege zwei App-Icons (192×192 px und 512×512 px, PNG) unter
`frontend/icon-192.png` und `frontend/icon-512.png` ab – z.B. mit deinem Autohaus-Logo.
Ohne diese Dateien funktioniert die App trotzdem, nur die Installations-Icons fehlen.

## 2. Backend einrichten
```bash
cd backend
npm install
cp .env.example .env
```
Trage in `.env` deine SMTP-Zugangsdaten ein. Für Gmail als Absender:
1. 2-Faktor-Authentifizierung im Google-Konto aktivieren.
2. Ein **App-Passwort** erstellen: https://myaccount.google.com/apppasswords
3. `SMTP_USER` = deine Gmail-Adresse, `SMTP_PASS` = das App-Passwort.

Server starten:
```bash
npm start
```
Der Server liefert automatisch auch das Frontend aus `../frontend` mit aus
(`http://localhost:3000`), sodass Frontend und Backend zusammen unter einer
Domain laufen – wichtig für die PWA und für relative API-Aufrufe.

## 3. Lokal testen
- Browser öffnen: `http://localhost:3000`
- Am Handy im selben WLAN: `http://<IP-des-Rechners>:3000`
- Für echtes Installieren auf dem Handy und Kamera-Zugriff wird **HTTPS**
  benötigt (siehe Deployment).

## 4. Deployment (HTTPS erforderlich für Kamera & PWA-Installation)
Empfehlenswerte einfache Optionen, die Node.js-Server direkt hosten:
- **Render.com** (Free/Starter Tier, automatisches HTTPS)
- **Railway.app**
- **Fly.io**
- Ein eigener VPS mit Nginx als Reverse-Proxy + Let's Encrypt-Zertifikat

Deployment-Schritte (beispielhaft Render):
1. Repository (dieses Projekt) zu GitHub pushen.
2. Bei Render einen "Web Service" erstellen, Root-Verzeichnis: `backend`.
3. Build Command: `npm install`, Start Command: `npm start`.
4. Umgebungsvariablen (SMTP_*, PORT) im Render-Dashboard eintragen.
5. Nach Deploy: die vergebene HTTPS-URL öffnen → PWA ist installierbar,
   Kamera-Zugriff funktioniert auf iPhone & Android.

## 5. Funktionsweise im Detail
- **Frontend** (`frontend/index.html`): reines Vanilla-JS (kein Build-Schritt),
  Tailwind über CDN, läuft direkt im Browser. State wird bei jeder Eingabe in
  `localStorage` gesichert, damit nichts verloren geht.
- **Signaturen**: Canvas-basiertes Zeichenfeld (Maus & Touch), Export als PNG (Base64).
- **Fotos**: `<input type="file" capture="environment">` öffnet auf Mobilgeräten
  direkt die Kamera; alternativ Foto aus Galerie wählbar.
- **Schadensskizze**: vereinfachte SVG-Draufsicht + Formular (Art, Bereich,
  Beschreibung, Foto) je Schaden – beliebig viele Schäden erfassbar.
- **PDF-Erstellung**: `backend/server.js` баut mit **PDFKit** serverseitig ein
  mehrseitiges PDF mit allen Daten, Checkboxen (☑/☐), Fotos und Unterschriften.
  Leere Werte werden automatisch zu „nicht angegeben“ / „nicht unterschrieben“.
- **E-Mail-Versand**: **Nodemailer** verschickt das PDF als Anhang an
  `jgpautomobile@gmail.com`, danach wird die temporäre PDF-Datei gelöscht.

## 6. Mögliche Erweiterungen
- Puppeteer statt PDFKit für ein HTML/CSS-basiertes, optisch noch freieres PDF-Layout.
- Digitale Signatur/Zeitstempel-Dienst für rechtssichere Dokumentation.
- Speicherung abgeschlossener Protokolle in einer Datenbank (z.B. als Archiv fürs Autohaus).
- Push-Benachrichtigung an den Verkäufer, sobald der Versand erfolgreich war.
