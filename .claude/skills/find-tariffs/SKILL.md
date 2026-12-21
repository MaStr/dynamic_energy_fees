---
name: find-tariffs
description: Preisblätter der Netzbetreiber (§14a EnWG Modul 3) für ein Jahr suchen, herunterladen, auslesen und in operators/de/*.yaml eintragen oder prüfen. Nutzen bei "find 2027", "verify", fehlenden Tarifen, neuen Preisblättern oder missing-tariff-Issues.
---

# Preisblätter suchen und eintragen

Offene Punkte stehen in `TODO.md`, fehlende Betreiber liefert `node scripts/check-missing.mjs`.

## 1. Suchen

Playwright liegt nicht im Repo. Einmalig in einem Arbeitsordner außerhalb installieren:

```bash
mkdir -p "$TMP_DIR/pw" && cd "$TMP_DIR/pw" && npm init -y && npm i playwright && npx playwright install chromium
```

Dann aus dem Repo-Root (ohne IDs: alle Betreiber, dauert mehrere Minuten, im Hintergrund starten):

```bash
PLAYWRIGHT_DIR="$TMP_DIR/pw" node .claude/skills/find-tariffs/find-pricesheets.mjs 2027 bs-netz ewf
```

Kein Treffer? `MAX_PAGES=100` setzen, die Seite mit dem Vorjahresblatt suchen (URL steht im YAML-Kopf), dann WebSearch.

**GESPERRT** (Cloudflare bei Westnetz, Syna, Avacon, Bayernwerk, E.DIS): Bot-Schutz nicht umgehen. Den Nutzer bitten, das PDF im eigenen Browser zu speichern. Werte von Vergleichsportalen nicht eintragen.

## 2. Auslesen

- `curl -sL -o x.pdf URL && pdftotext -layout x.pdf`, dann den Abschnitt „Modul 3“ lesen. Bei zerrissenen Tabellen die PDF-Seite ansehen.
- **Netto** in ct/kWh. Emmerich gibt €/kWh an (× 100).
- ST steht teils nicht bei Modul 3, sondern ist der normale Arbeitspreis ohne Leistungsmessung (Artikel-ID 1-02-0-002; HT = -017, NT = -018).
- Quartale jedes Jahr neu lesen, sie wechseln. Quartale ohne Modul 3 sind ganztägig ST.
- Falsche Blätter: „fiktiv“, „theoretisch“, „ohne ÜNB-/Bundeszuschuss“, „informatorisch“, Hochlastzeitfenster (§ 19 StromNEV), Gas.
- Das endgültige Blatt (Dezember) geht vor dem vorläufigen (Oktober). Manche Betreiber tauschen die Datei unter gleicher URL aus: Stand im PDF prüfen.

## 3. Eintragen

Im YAML-Kopf `# Quelle <jahr>: <url>` und `# Stand <jahr>: endgültig|vorläufig|nicht als vorläufig gekennzeichnet, <datum>`. Bei vorläufigen Werten zusätzlich unter dem Jahr:

`# VORLÄUFIG (Veröffentlichung nach § 20 Abs. 1 EnWG) – endgültige Werte folgen zum Jahresende`

Danach `npm run validate`, jeden Preis und jede Uhrzeit erneut mit dem PDF vergleichen und `TODO.md` aktualisieren. Ein `missing-tariff`-Issue erst schließen, wenn die Daten auf `main` sind.
