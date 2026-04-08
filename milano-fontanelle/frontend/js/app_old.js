// 1. Configurazione Iniziale Mappa
const map = L.map('map').setView([45.4642, 9.1900], 12);

// Aggiungiamo lo sfondo (OpenStreetMap)
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    referrerPolicy: 'no-referrer-when-downgrade'
}).addTo(map);

// Gruppo per i segnalini (per poterli cancellare facilmente)
let markersLayer = L.layerGroup().addTo(map);

// URL del Backend (relativo per GitHub Codespaces)
const BASE_URL = "";

// Variabili globali per la ricerca per distanza
let clickMappaAttivo = false;
let ultimoMarkerDistanza = null;

/**
 * Carica la lista dei nomi dei quartieri dal Backend
 */
async function caricaListaNil() {
    try {
        console.log("Caricamento lista NIL...");
        const response = await fetch(`${BASE_URL}/api/lista_nil`);
        console.log("Risposta ricevuta:", response.status);
        const nomiNil = await response.json();
        console.log("Nomi NIL ricevuti:", nomiNil.length);
        const select = document.getElementById('selectNil');
        
        nomiNil.forEach(nome => {
            let option = document.createElement('option');
            option.value = nome;
            option.text = nome;
            select.appendChild(option);
        });
    } catch (error) {
        console.error("Errore nel caricamento dei NIL:", error);
    }
}

/**
 * Cerca le fontanelle basandosi sull'input scelto
 */
async function cercaFontanelle(tipo) {
    let nomeNil = "";
    
    if (tipo === 'input') {
        nomeNil = document.getElementById('inputNil').value;
    } else {
        nomeNil = document.getElementById('selectNil').value;
    }

    if (!nomeNil) {
        alert("Per favore, inserisci o seleziona un quartiere.");
        return;
    }

    try {
        const response = await fetch(`${BASE_URL}/api/fontanelle_by_nil?nome=${encodeURIComponent(nomeNil)}`);
        const fontanelle = await response.json();

        // Rimuoviamo i vecchi segnalini dalla mappa
        markersLayer.clearLayers();

        if (fontanelle.length === 0) {
            alert("Nessuna fontanella trovata per questo quartiere.");
            return;
        }

        // Creiamo i nuovi segnalini
        fontanelle.forEach(f => {
            const coords = f.geometry.coordinates;
            // GeoJSON [Long, Lat] -> Leaflet [Lat, Long]
            const marker = L.marker([coords[1], coords[0]])
                .bindPopup(`<b>Vedovella</b><br>Zona: ${f.properties.NIL}`);
            
            markersLayer.addLayer(marker);
        });

        // Adattiamo la vista della mappa per mostrare tutti i segnalini trovati
        const group = new L.featureGroup(markersLayer.getLayers());
        map.fitBounds(group.getBounds(), { padding: [50, 50] });

    } catch (error) {
        console.error("Errore durante la ricerca:", error);
        alert("Errore di connessione al server.");
    }
}

// Inizializza la dropbox all'avvio
caricaListaNil();

/**
 * Attiva la modalità click sulla mappa per selezionare un punto
 */
function attivaClickMappa() {
    clickMappaAttivo = !clickMappaAttivo;
    const btn = document.getElementById('btnClickMappa');
    
    if (clickMappaAttivo) {
        btn.style.backgroundColor = '#28a745';
        btn.textContent = '✓ Clicca sulla mappa';
        map.style.cursor = 'crosshair';
    } else {
        btn.style.backgroundColor = '#007bff';
        btn.textContent = 'Clicca sulla mappa';
        map.style.cursor = 'grab';
    }
}

/**
 * Listener per il click sulla mappa
 */
map.on('click', function(e) {
    if (!clickMappaAttivo) return;
    
    const lat = e.latlng.lat;
    const lon = e.latlng.lng;
    
    // Rimuoviamo il marker precedente
    if (ultimoMarkerDistanza) {
        markersLayer.removeLayer(ultimoMarkerDistanza);
    }
    
    // Creiamo un marker rosso nel punto cliccato
    ultimoMarkerDistanza = L.marker([lat, lon], {
        icon: L.icon({
            iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            popupAnchor: [1, -34],
            shadowSize: [41, 41]
        })
    }).bindPopup(`Punto selezionato<br>Lat: ${lat.toFixed(4)}<br>Lon: ${lon.toFixed(4)}`);
    
    markersLayer.addLayer(ultimoMarkerDistanza);
    ultimoMarkerDistanza.openPopup();
    
    // Salviamo le coordinate
    document.getElementById('btnClickMappa').dataset.lat = lat;
    document.getElementById('btnClickMappa').dataset.lon = lon;
    
    clickMappaAttivo = false;
    document.getElementById('btnClickMappa').style.backgroundColor = '#007bff';
    document.getElementById('btnClickMappa').textContent = 'Clicca sulla mappa';
    map.style.cursor = 'grab';
});

/**
 * Cerca fontanelle entro una distanza da un punto
 */
async function cercaByDistanza() {
    const lat = document.getElementById('btnClickMappa').dataset.lat;
    const lon = document.getElementById('btnClickMappa').dataset.lon;
    const distanza = document.getElementById('inputDistanza').value;
    
    if (!lat || !lon) {
        alert("Per favore, clicca sulla mappa per selezionare un punto.");
        return;
    }
    
    try {
        console.log(`Cercando fontanelle entro ${distanza}m da (${lat}, ${lon})`);
        const response = await fetch(`${BASE_URL}/api/fontanelle_by_distance?lat=${lat}&lon=${lon}&distanza=${distanza}`);
        const fontanelle = await response.json();
        
        // Puliamo i vecchi segnalini (tranne il marker rosso del punto selezionato)
        markersLayer.eachLayer(layer => {
            if (layer !== ultimoMarkerDistanza) {
                markersLayer.removeLayer(layer);
            }
        });
        
        if (fontanelle.length === 0) {
            alert(`Nessuna fontanella trovata entro ${distanza}m da questo punto.`);
            return;
        }
        
        // Creiamo i marker per le fontanelle trovate
        fontanelle.forEach(f => {
            const coords = f.geometry.coordinates;
            const marker = L.marker([coords[1], coords[0]])
                .bindPopup(`<b>Vedovella</b><br>Zona: ${f.properties.NIL}`);
            markersLayer.addLayer(marker);
        });
        
        alert(`Trovate ${fontanelle.length} fontanelle entro ${distanza}m!`);
        
        // Zoom sulla zona
        const group = new L.featureGroup(markersLayer.getLayers());
        map.fitBounds(group.getBounds(), { padding: [50, 50] });
        
    } catch (error) {
        console.error("Errore durante la ricerca per distanza:", error);
        alert("Errore di connessione al server.");
    }
}

/**
 * Visualizza la tabella con il conteggio di fontanelle per NIL
 */
async function mostraConteggioNil() {
    try {
        console.log("Caricamento conteggio NIL...");
        const response = await fetch(`${BASE_URL}/api/conteggio_nil`);
        const dati = await response.json();
        
        console.log("Dati ricevuti:", dati.length);
        
        // Mostriamo la tabella
        const tabellaDiv = document.getElementById('tabellaConteggio');
        const tabellaBody = document.getElementById('tabellaBody');
        
        // Puliamo la tabella
        tabellaBody.innerHTML = '';
        
        // Aggiungiamo le righe
        dati.forEach(item => {
            const row = tabellaBody.insertRow();
            row.innerHTML = `
                <td>${item.nil}</td>
                <td>${item.numero_fontanelle}</td>
            `;
        });
        
        // Mostriamo la tabella
        tabellaDiv.classList.remove('tabella-nascosta');
        tabellaDiv.style.display = 'block';
        
        // Scroll verso la tabella
        tabellaDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
        
    } catch (error) {
        console.error("Errore nel caricamento del conteggio:", error);
        alert("Errore di connessione al server.");
    }
}

/**
 * Chiude la tabella del conteggio NIL
 */
function chiudiTabella() {
    const tabellaDiv = document.getElementById('tabellaConteggio');
    tabellaDiv.classList.add('tabella-nascosta');
    tabellaDiv.style.display = 'none';
}

// Variabile globale per il layer GeoJSON della choropleth
let choroplethlayer = null;

/**
 * Calcola il colore blu in base al numero di fontanelle
 */
function getColorChoro(numeroFontanelle, max) {
    if (numeroFontanelle === 0) return '#ffffff';
    
    // Scala da blu chiaro a blu scuro
    const intensita = numeroFontanelle / max;
    
    if (intensita >= 0.9) return '#001a4d';       // Blu molto scuro
    if (intensita >= 0.7) return '#003d99';       // Blu scuro
    if (intensita >= 0.5) return '#0052cc';       // Blu medio
    if (intensita >= 0.3) return '#0066ff';       // Blu
    if (intensita >= 0.1) return '#4d94ff';       // Blu chiaro
    return '#b3d9ff';                             // Blu molto chiaro
}

/**
 * Visualizza la mappa coropleth con i NIL colorati
 */
async function visualizzaChoropleth() {
    try {
        console.log("Caricamento dati choropleth...");
        const response = await fetch(`${BASE_URL}/api/choropleth_nil`);
        const geojsonData = await response.json();
        
        console.log("GeoJSON ricevuto con", geojsonData.features.length, "NIL");
        
        // Troviamo il massimo numero di fontanelle per scalare i colori
        let max = 0;
        geojsonData.features.forEach(feature => {
            const num = feature.properties.numero_fontanelle || 0;
            if (num > max) max = num;
        });
        
        console.log("Massimo fontanelle:", max);
        
        // Rimuoviamo il layer precedente se esiste
        if (choroplethlayer) {
            map.removeLayer(choroplethlayer);
        }
        
        // Creiamo il layer GeoJSON
        choroplethlayer = L.geoJSON(geojsonData, {
            style: function(feature) {
                const numeroFontanelle = feature.properties.numero_fontanelle || 0;
                return {
                    fillColor: getColorChoro(numeroFontanelle, max),
                    weight: 2,
                    opacity: 0.8,
                    color: '#666',
                    fillOpacity: 0.7
                };
            },
            onEachFeature: function(feature, layer) {
                const nilName = feature.properties.NIL;
                const numeroFontanelle = feature.properties.numero_fontanelle || 0;
                
                layer.bindPopup(`
                    <b>${nilName}</b><br>
                    Fontanelle: ${numeroFontanelle}
                `);
                
                layer.on('mouseover', function() {
                    this.setStyle({
                        weight: 3,
                        color: '#000',
                        fillOpacity: 0.9
                    });
                    this.bringToFront();
                });
                
                layer.on('mouseout', function() {
                    choroplethlayer.resetStyle(this);
                });
            }
        }).addTo(map);
        
        // Mostriamo la legenda
        mostraLegendaChoropleth(max);
        
        // Zoom sulla mappa
        map.fitBounds(choroplethlayer.getBounds());
        
    } catch (error) {
        console.error("Errore nel caricamento choropleth:", error);
        alert("Errore di connessione al server.");
    }
}

/**
 * Mostra la legenda della choropleth
 */
function mostraLegendaChoropleth(max) {
    const legenda = document.getElementById('legendaChoropleth');
    const contenuto = document.getElementById('legendaContent');
    
    // Puliamo il contenuto
    contenuto.innerHTML = '';
    
    // Creiamo le scale di colore
    const scale = [
        { min: 0, max: 0, colore: '#ffffff', label: 'Nessuna' },
        { min: 0.1 * max, max: 0.3 * max, colore: '#b3d9ff', label: `0 - ${Math.ceil(0.3 * max)}` },
        { min: 0.3 * max, max: 0.5 * max, colore: '#4d94ff', label: `${Math.ceil(0.3 * max)} - ${Math.ceil(0.5 * max)}` },
        { min: 0.5 * max, max: 0.7 * max, colore: '#0066ff', label: `${Math.ceil(0.5 * max)} - ${Math.ceil(0.7 * max)}` },
        { min: 0.7 * max, max: 0.9 * max, colore: '#0052cc', label: `${Math.ceil(0.7 * max)} - ${Math.ceil(0.9 * max)}` },
        { min: 0.9 * max, max: max, colore: '#003d99', label: `${Math.ceil(0.9 * max)} - ${max}` },
        { min: max, max: Infinity, colore: '#001a4d', label: `${max}+` }
    ];
    
    scale.forEach(item => {
        const item_div = document.createElement('div');
        item_div.className = 'legenda-item';
        
        const color_div = document.createElement('div');
        color_div.className = 'legenda-color';
        color_div.style.backgroundColor = item.colore;
        
        const label_div = document.createElement('div');
        label_div.className = 'legenda-label';
        label_div.textContent = item.label;
        
        item_div.appendChild(color_div);
        item_div.appendChild(label_div);
        contenuto.appendChild(item_div);
    });
    
    // Mostriamo la legenda
    legenda.classList.remove('legenda-nascosta');
    legenda.style.display = 'block';
    legenda.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Chiude la legenda della choropleth
 */
function chiudiLegenda() {
    const legenda = document.getElementById('legendaChoropleth');
    legenda.classList.add('legenda-nascosta');
    legenda.style.display = 'none';
    
    // Rimuoviamo anche il layer dalla mappa
    if (choroplethlayer) {
        map.removeLayer(choroplethlayer);
        choroplethlayer = null;
    }
}