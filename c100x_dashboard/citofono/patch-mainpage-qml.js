#!/usr/bin/env node
/*
 * patch-mainpage-qml.js — aggiunge UNA property a MainPage.qml (il menu
 * nativo di default del citofono) che espone la stessa chiamata usata
 * internamente da Keys.onReturnPressed:
 *
 *     Keys.onReturnPressed: listView.currentItem.item.returnPressed()
 *
 * Una "function" dichiarata in un file .qml non e' affidabilmente
 * raggiungibile dall'esterno tramite un riferimento preso da
 * StackView.currentItem (bug/limite QML riscontrato empiricamente sullo
 * stesso identico problema in SchedaPage.qml) — una "property" invece lo e'
 * sempre. Aggiungendo questa property copriamo TUTTE le voci di menu
 * (impostazioni, info, netatmo, spegni, toggle, suoneria...) perche'
 * richiama la funzione vera di qualunque componente sia caricato in quel
 * momento, non una nostra reinterpretazione per singolo caso.
 *
 * Uso: node patch-mainpage-qml.js /path/a/MainPage.qml
 * (nessun secondo argomento necessario: non serve addonBase qui)
 */
const fs = require("fs");

const file = process.argv[2];
if (!file) {
    console.error("Uso: node patch-mainpage-qml.js /path/a/MainPage.qml");
    process.exit(1);
}

const BEGIN = "// BEGIN C100X-HA-MAINPAGE (non rimuovere questo commento)";
const END = "// END C100X-HA-MAINPAGE";

let src = fs.readFileSync(file, "utf8");

// Pulizia: il blocco delle schede appartiene SOLO a main.qml. Se in passato
// patch-scheda-qml.js e' stato lanciato per errore su MainPage.qml (trovato
// sul campo: copia di luglio con addonBase "http://IP_HA:8099"), quel blocco
// resta per sempre: duplica i watcher (XHR ogni 300 ms + ogni 1 s verso un
// host inesistente) e contribuisce alla crescita di memoria della GUI fino
// all'OOM. Lo togliamo qui, a ogni installazione.
const SB = "// ===== BEGIN C100X-HA-SCHEDE =====", SE = "// ===== END C100X-HA-SCHEDE =====";
let cleaned = false;
{
    const i = src.indexOf(SB), j = src.indexOf(SE);
    if (i >= 0 && j > i) {
        let start = src.lastIndexOf("\n", i); if (start < 0) start = 0;
        let end = j + SE.length; if (src[end] === "\r") end++; if (src[end] === "\n") end++;
        src = src.slice(0, start) + src.slice(end);
        cleaned = true;
        console.log("MainPage.qml: rimosso blocco schede residuo (non deve stare qui).");
    }
}

if (src.indexOf(BEGIN) >= 0) {
    if (cleaned) fs.writeFileSync(file, src, "utf8");
    console.log("MainPage.qml gia' patchato, nessuna modifica necessaria.");
    process.exit(0);
}

const ANCHOR = "property alias count: listView.count";
const anchorIdx = src.indexOf(ANCHOR);
if (anchorIdx < 0) {
    console.error("ERRORE: punto di ancoraggio non trovato in MainPage.qml (il file e' cambiato rispetto a quello atteso?).");
    process.exit(1);
}
const insertAt = anchorIdx + ANCHOR.length;

const BLOCK = `
    ${BEGIN}
    // Espone la stessa chiamata di Keys.onReturnPressed, per la simulazione
    // remota del tasto OK/centrale della rotella (vedi c100x-dashboard).
    property var dashReturnPressed: function() {
        if (listView.currentItem && listView.currentItem.item && listView.currentItem.item.returnPressed)
            listView.currentItem.item.returnPressed();
    }
    ${END}`;

src = src.slice(0, insertAt) + BLOCK + src.slice(insertAt);
fs.writeFileSync(file, src, "utf8");
console.log("MainPage.qml patchato (dashReturnPressed aggiunta).");
