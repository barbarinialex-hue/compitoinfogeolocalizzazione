// 1. Configurazione Iniziale Mappa
const map = L.map('map').setView([45.4642, 9.1900], 12);

// Tile Layer con stile scuro
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    referrerPolicy: 'no-referrer-when-downgrade'
}).addTo(map);

// Gruppo per i segnalini
let markersLayer = L.layerGroup().addTo(map);
let choroplethlayer = null;
let geomarker = null;
let geocircle = null;
let userLat = null;
let userLon = null;

// URL del Backend
const BASE_URL = "";

// ============= UTILITY FUNCTIONS =============

/**
 * Toggle Sidebar (Mobile)
 */
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    sidebar.classList.toggle('active');
}

/**
 * Pulizia totale della mappa
 */
function pulisciMappa() {
    markersLayer.clearLayers();
    if (choroplethlayer) {
        map.removeLayer(choroplethlayer);
        choroplethlayer = null;
    }
    if (geocircle) {
        map.removeLayer(geocircle);
        geocircle = null;
    }
    if (geomarker) {
        map.removeLayer(geomarker);
        geomarker = null;
    }
    console.log("Mappa pulita");
}

/**
 * Animazione smooth zoom su coordinate
 */
function smoothZoomTo(lat, lng, zoom = 15) {
    map.flyTo([lat, lng], zoom, {
        duration: 1.5,
        easeLinearity: 0.25
    });
}

// ============= RICERCA PER NIL =============

/**
 * Carica lista NIL dalla dropbox
 */
async function caricaListaNil() {
    try {
        const response = await fetch(`${BASE_URL}/api/lista_nil`);
        const nomiNil = await response.json();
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
 * Cerca fontanelle per NIL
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

        markersLayer.clearLayers();

        if (fontanelle.length === 0) {
            alert("Nessuna fontanella trovata per questo quartiere.");
            return;
        }

        // Creiamo i marker
        fontanelle.forEach(f => {
            const coords = f.geometry.coordinates;
            const marker = L.marker([coords[1], coords[0]])
                .bindPopup(`
                    <div style="text-align: center;">
                        <b><i class="fas fa-droplet" style="color: #38bdf8;"></i> Vedovella</b>
                        <br><small>${f.properties.NIL}</small>
                    </div>
                `);
            
            markersLayer.addLayer(marker);
        });

        // Zoom con animazione
        const group = new L.featureGroup(markersLayer.getLayers());
        map.fitBounds(group.getBounds().pad(0.1), { animate: true, duration: 1.5 });
        
        // Chiudi sidebar su mobile
        document.getElementById('sidebar').classList.remove('active');

    } catch (error) {
        console.error("Errore durante la ricerca:", error);
        alert("Errore di connessione al server.");
    }
}

// ============= GEOLOCALIZZAZIONE =============

/**
 * Attiva geolocalizzazione browser
 */
function attivaGeolocalizzazione() {
    if (!navigator.geolocation) {
        alert("Geolocalizzazione non disponibile nel tuo browser");
        return;
    }

    navigator.geolocation.getCurrentPosition(
        function(position) {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;
            
            console.log(`Posizione trovata: ${lat}, ${lon}`);
            
            // Pulisci marker vecchi
            if (geomarker) map.removeLayer(geomarker);
            if (geocircle) map.removeLayer(geocircle);
            
            // Aggiungi marker green per posizione attuale
            geomarker = L.marker([lat, lon], {
                icon: L.icon({
                    iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
                    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
                    iconSize: [25, 41],
                    iconAnchor: [12, 41],
                    popupAnchor: [1, -34],
                    shadowSize: [41, 41]
                })
            }).bindPopup(`
                <div style="text-align: center;">
                    <b><i class="fas fa-location-dot" style="color: #10b981;"></i> La tua posizione</b>
                    <br><small>${lat.toFixed(4)}, ${lon.toFixed(4)}</small>
                </div>
            `).addTo(map).openPopup();
            
            // Aggiungi cerchio di 500m (di default)
            const distanza = parseFloat(document.getElementById('inputDistanza').value) || 500;
            geocircle = L.circle([lat, lon], {
                radius: distanza,
                weight: 2,
                color: '#10b981',
                fillColor: '#10b981',
                fillOpacity: 0.1
            }).addTo(map);
            
            // Salva coordinate
            userLat = lat;
            userLon = lon;
            document.getElementById('btnCercaVicino').disabled = false;
            
            // Mostra info
            const geoInfo = document.getElementById('geoInfo');
            document.getElementById('geoText').innerHTML = `
                📍 Trovato a ${(position.coords.accuracy / 1000).toFixed(2)} km di precisione
            `;
            geoInfo.classList.remove('geo-info-nascosta');
            geoInfo.style.display = 'block';
            
            // Zoom
            smoothZoomTo(lat, lon, 15);
            
            // Chiudi sidebar
            document.getElementById('sidebar').classList.remove('active');
        },
        function(error) {
            alert("Errore geolocalizzazione: " + error.message);
        }
    );
}

/**
 * Chiudi info geolocalizzazione
 */
function chiudiGeoInfo() {
    const geoInfo = document.getElementById('geoInfo');
    geoInfo.classList.add('geo-info-nascosta');
    geoInfo.style.display = 'none';
}

/**
 * Cerca fontanelle vicino alla posizione GPS
 */
async function cercaVicinoMe() {
    if (!userLat || !userLon) {
        alert("Prima attiva la geolocalizzazione!");
        return;
    }

    const distanza = parseFloat(document.getElementById('inputDistanza').value) || 500;

    console.log(`Cercando vicino a (${userLat}, ${userLon}), entro ${distanza}m`);

    try {
        // Rimuovi marker precedenti
        if (geomarker) map.removeLayer(geomarker);
        if (geocircle) map.removeLayer(geocircle);

        // Aggiungi marker nella posizione utente
        geomarker = L.marker([userLat, userLon], {
            icon: L.icon({
                iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
                shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
                iconSize: [25, 41],
                iconAnchor: [12, 41],
                popupAnchor: [1, -34],
                shadowSize: [41, 41]
            })
        }).bindPopup(`
            <div style="text-align: center;">
                <b><i class="fas fa-location-dot" style="color: #10b981;"></i> La tua posizione</b>
                <br><small>${userLat.toFixed(4)}, ${userLon.toFixed(4)}</small>
            </div>
        `).addTo(map).openPopup();

        // Aggiungi cerchio di ricerca
        geocircle = L.circle([userLat, userLon], {
            radius: distanza,
            weight: 2,
            color: '#10b981',
            fillColor: '#10b981',
            fillOpacity: 0.1
        }).addTo(map);

        // Cerca fontanelle
        const response = await fetch(`${BASE_URL}/api/fontanelle_by_distance?lat=${userLat}&lon=${userLon}&distanza=${distanza}`);
        const fontanelle = await response.json();

        // Pulisci vecchi marker (tranne il punto utente)
        markersLayer.eachLayer(layer => {
            if (layer !== geomarker) {
                markersLayer.removeLayer(layer);
            }
        });

        if (fontanelle.length === 0) {
            alert(`Nessuna fontanella trovata entro ${distanza}m dalla tua posizione. Prova ad aumentare la distanza.`);
            return;
        }

        // Aggiungi i marker delle fontanelle
        fontanelle.forEach(f => {
            const coords = f.geometry.coordinates;
            const marker = L.marker([coords[1], coords[0]])
                .bindPopup(`
                    <div style="text-align: center;">
                        <b><i class="fas fa-droplet" style="color: #38bdf8;"></i> Vedovella</b>
                        <br><small>${f.properties.NIL}</small>
                    </div>
                `);
            markersLayer.addLayer(marker);
        });

        // Zoom sulla zona
        const group = new L.featureGroup(markersLayer.getLayers());
        map.fitBounds(group.getBounds().pad(0.1), { animate: true, duration: 1.5 });

        // Chiudi sidebar su mobile
        document.getElementById('sidebar').classList.remove('active');

    } catch (error) {
        console.error("Errore durante la ricerca:", error);
        alert("Errore di connessione al server.");
    }
}

// Listener click sulla mappa - cerca automaticamente fontanelle
map.on('click', async function(e) {
    const lat = e.latlng.lat;
    const lon = e.latlng.lng;
    const distanza = parseFloat(document.getElementById('inputDistanza').value) || 500;
    
    console.log(`Cliccato su (${lat}, ${lon}), cercando entro ${distanza}m`);
    
    try {
        // Rimuovi marker precedenti
        if (geomarker) map.removeLayer(geomarker);
        if (geocircle) map.removeLayer(geocircle);
        
        // Aggiungi marker nel punto cliccato
        geomarker = L.marker([lat, lon], {
            icon: L.icon({
                iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
                shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
                iconSize: [25, 41],
                iconAnchor: [12, 41],
                popupAnchor: [1, -34],
                shadowSize: [41, 41]
            })
        }).bindPopup(`
            <div style="text-align: center;">
                <b><i class="fas fa-crosshairs" style="color: #ef4444;"></i> Punto selezionato</b>
                <br><small>${lat.toFixed(4)}, ${lon.toFixed(4)}</small>
            </div>
        `).addTo(map).openPopup();
        
        // Aggiungi cerchio di ricerca
        geocircle = L.circle([lat, lon], {
            radius: distanza,
            weight: 2,
            color: '#ef4444',
            fillColor: '#ef4444',
            fillOpacity: 0.1
        }).addTo(map);
        
        // Cerca fontanelle automaticamente
        const response = await fetch(`${BASE_URL}/api/fontanelle_by_distance?lat=${lat}&lon=${lon}&distanza=${distanza}`);
        const fontanelle = await response.json();
        
        // Pulisci vecchi marker (tranne il punto selezionato)
        markersLayer.eachLayer(layer => {
            if (layer !== geomarker) {
                markersLayer.removeLayer(layer);
            }
        });
        
        if (fontanelle.length === 0) {
            alert(`Nessuna fontanella entro ${distanza}m da questo punto.`);
            return;
        }
        
        // Aggiungi i marker delle fontanelle
        fontanelle.forEach(f => {
            const coords = f.geometry.coordinates;
            const marker = L.marker([coords[1], coords[0]])
                .bindPopup(`
                    <div style="text-align: center;">
                        <b><i class="fas fa-droplet" style="color: #38bdf8;"></i> Vedovella</b>
                        <br><small>${f.properties.NIL}</small>
                    </div>
                `);
            markersLayer.addLayer(marker);
        });
        
        // Zoom sulla zona
        const group = new L.featureGroup(markersLayer.getLayers());
        map.fitBounds(group.getBounds().pad(0.1), { animate: true, duration: 1.5 });
        
        // Chiudi sidebar su mobile
        document.getElementById('sidebar').classList.remove('active');
        
    } catch (error) {
        console.error("Errore durante la ricerca per distanza:", error);
        alert("Errore di connessione al server.");
    }
});

// ============= CONTEGGIO TABELLA =============

/**
 * Mostra tabella conteggio NIL
 */
async function mostraConteggioNil() {
    try {
        const response = await fetch(`${BASE_URL}/api/conteggio_nil`);
        const dati = await response.json();
        
        const tabellaDiv = document.getElementById('tabellaConteggio');
        const tabellaBody = document.getElementById('tabellaBody');
        
        tabellaBody.innerHTML = '';
        
        dati.forEach(item => {
            const row = tabellaBody.insertRow();
            row.innerHTML = `
                <td>${item.nil}</td>
                <td><strong>${item.numero_fontanelle}</strong></td>
            `;
        });
        
        tabellaDiv.classList.remove('tabella-nascosta');
        tabellaDiv.style.display = 'block';
        
        document.getElementById('sidebar').classList.remove('active');
        
    } catch (error) {
        console.error("Errore nel caricamento del conteggio:", error);
        alert("Errore di connessione al server.");
    }
}

/**
 * Chiudi tabella
 */
function chiudiTabella() {
    document.getElementById('tabellaConteggio').classList.add('tabella-nascosta');
    document.getElementById('tabellaConteggio').style.display = 'none';
}

// ============= CHOROPLETH MAPPA =============

/**
 * Calcola colore blu proporzionale
 */
function getColorChoro(numeroFontanelle, max) {
    if (numeroFontanelle === 0) return '#f1f5f9';
    
    const intensita = numeroFontanelle / max;
    
    if (intensita >= 0.9) return '#08306b';
    if (intensita >= 0.7) return '#0c4a8f';
    if (intensita >= 0.5) return '#1168b3';
    if (intensita >= 0.3) return '#1e88d8';
    if (intensita >= 0.1) return '#5ab4fc';
    return '#deebf7';
}

/**
 * Visualizza choropleth
 */
async function visualizzaChoropleth() {
    try {
        const response = await fetch(`${BASE_URL}/api/choropleth_nil`);
        const geojsonData = await response.json();
        
        console.log("GeoJSON ricevuto con", geojsonData.features.length, "NIL");
        
        let max = 0;
        geojsonData.features.forEach(feature => {
            const num = feature.properties.numero_fontanelle || 0;
            if (num > max) max = num;
        });
        
        console.log("Massimo fontanelle:", max);
        
        if (choroplethlayer) {
            map.removeLayer(choroplethlayer);
        }
        
        choroplethlayer = L.geoJSON(geojsonData, {
            style: function(feature) {
                const numeroFontanelle = feature.properties.numero_fontanelle || 0;
                return {
                    fillColor: getColorChoro(numeroFontanelle, max),
                    weight: 1.5,
                    opacity: 0.8,
                    color: '#1e293b',
                    fillOpacity: 0.75
                };
            },
            onEachFeature: function(feature, layer) {
                const nilName = feature.properties.NIL;
                const numeroFontanelle = feature.properties.numero_fontanelle || 0;
                
                layer.bindPopup(`
                    <div>
                        <b>${nilName}</b><br>
                        <i class="fas fa-droplet" style="color: #38bdf8;"></i>
                        Fontanelle: <strong>${numeroFontanelle}</strong>
                    </div>
                `);
                
                layer.on('mouseover', function() {
                    this.setStyle({
                        weight: 2.5,
                        color: '#38bdf8',
                        fillOpacity: 0.9
                    });
                    this.bringToFront();
                });
                
                layer.on('mouseout', function() {
                    choroplethlayer.resetStyle(this);
                });
            }
        }).addTo(map);
        
        mostraLegendaChoropleth(max);
        map.fitBounds(choroplethlayer.getBounds());
        
        document.getElementById('sidebar').classList.remove('active');
        
    } catch (error) {
        console.error("Errore nel caricamento choropleth:", error);
        alert("Errore di connessione al server.");
    }
}

/**
 * Mostra legenda choropleth
 */
function mostraLegendaChoropleth(max) {
    const legenda = document.getElementById('legendaChoropleth');
    const contenuto = document.getElementById('legendaContent');
    
    contenuto.innerHTML = '';
    
    const scale = [
        { min: 0, max: 0, colore: '#f1f5f9', label: 'Nessuna (0)' },
        { min: 0.1 * max, max: 0.3 * max, colore: '#deebf7', label: `Bassa (0-${Math.ceil(0.3 * max)})` },
        { min: 0.3 * max, max: 0.5 * max, colore: '#5ab4fc', label: `Moderata (${Math.ceil(0.3 * max)}-${Math.ceil(0.5 * max)})` },
        { min: 0.5 * max, max: 0.7 * max, colore: '#1e88d8', label: `Media (${Math.ceil(0.5 * max)}-${Math.ceil(0.7 * max)})` },
        { min: 0.7 * max, max: 0.9 * max, colore: '#0c4a8f', label: `Alta (${Math.ceil(0.7 * max)}-${Math.ceil(0.9 * max)})` },
        { min: 0.9 * max, max: max, colore: '#08306b', label: `Molto Alta (${Math.ceil(0.9 * max)}-${max})` }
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
    
    legenda.classList.remove('legenda-nascosta');
    legenda.style.display = 'block';
}

/**
 * Chiudi legenda
 */
function chiudiLegenda() {
    const legenda = document.getElementById('legendaChoropleth');
    legenda.classList.add('legenda-nascosta');
    legenda.style.display = 'none';
    
    if (choroplethlayer) {
        map.removeLayer(choroplethlayer);
        choroplethlayer = null;
    }
}

// ============= INIZIALIZZAZIONE =============

// Carica lista NIL all'avvio
caricaListaNil();
