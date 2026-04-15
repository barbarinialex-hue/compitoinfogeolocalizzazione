# Funzionalità di app.js e app.py

Questo documento descrive in dettaglio le funzionalità e il funzionamento dei file `app.js` (frontend) e `app.py` (backend) dell'applicazione di geolocalizzazione delle fontanelle di Milano.

## app.py (Backend - Flask)

Il file `app.py` è il server backend costruito con Flask che gestisce le API REST e serve il frontend.

### Configurazione Iniziale

```python
from flask import Flask, jsonify, request, send_from_directory
from pymongo import MongoClient
from flask_cors import CORS
import os

# Configurazione Flask
app = Flask(__name__, static_folder='../frontend')
CORS(app)

# Connessione MongoDB
CONNECTION_STRING = "mongodb+srv://barbarini_alex:mQnMD3AtnkEhr##@cluster0.yrnn1km.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0"
client = MongoClient(CONNECTION_STRING)
db = client["MilanoFontanelle"]

# Creazione indice geospaziale
try:
    db.fontanelle.create_index([("geometry", "2dsphere")])
    print("Indice geospaziale creato con successo")
except Exception as e:
    print(f"Indice già esistente o errore: {e}")
```

### Route e Funzionalità

#### 1. Route Principale - Servire il Frontend
```python
@app.route('/')
def index():
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/<path:path>')
def static_proxy(path):
    return send_from_directory(app.static_folder, path)
```
- Serve `index.html` come pagina principale
- Gestisce il routing per tutti i file statici (CSS, JS, immagini)

#### 2. API Lista NIL
```python
@app.route('/api/lista_nil', methods=['GET'])
def get_lista_nil():
    nomi_nil = db.fontanelle.distinct("properties.NIL")
    nomi_nil.sort()
    return jsonify(nomi_nil)
```
- Recupera tutti i nomi univoci dei quartieri (NIL) dal database
- Li ordina alfabeticamente e li restituisce come JSON array

#### 3. API Fontanelle per NIL
```python
@app.route('/api/fontanelle_by_nil', methods=['GET'])
def get_fontanelle_by_nil():
    nil_scelto = request.args.get('nome')
    
    if not nil_scelto:
        return jsonify({"error": "Nessun NIL specificato"}), 400

    query = {"properties.NIL": {"$regex": f"^{nil_scelto}$", "$options": "i"}}
    fontanelle = list(db.fontanelle.find(query, {'_id': 0}))
    
    return jsonify(fontanelle)
```
- Riceve un parametro `nome` dalla query string
- Cerca nel database le fontanelle che appartengono a quel quartiere
- Usa regex case-insensitive per la ricerca
- Restituisce l'array di fontanelle in formato GeoJSON

#### 4. API Fontanelle per Distanza
```python
@app.route('/api/fontanelle_by_distance', methods=['GET'])
def get_fontanelle_by_distance():
    try:
        lat = float(request.args.get('lat'))
        lon = float(request.args.get('lon'))
        distanza = float(request.args.get('distanza', 500))
        
        query = {
            "geometry": {
                "$near": {
                    "$geometry": {
                        "type": "Point",
                        "coordinates": [lon, lat]
                    },
                    "$maxDistance": distanza
                }
            }
        }
        
        fontanelle = list(db.fontanelle.find(query, {'_id': 0}))
        return jsonify(fontanelle)
    
    except ValueError:
        return jsonify({"error": "Parametri non validi"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500
```
- Riceve coordinate `lat`, `lon` e `distanza` (default 500m)
- Usa l'operatore `$near` di MongoDB per query geospaziali
- Trova tutte le fontanelle entro la distanza specificata
- Gestisce errori di validazione e connessione

#### 5. API Conteggio Fontanelle per NIL
```python
@app.route('/api/conteggio_nil', methods=['GET'])
def get_conteggio_nil():
    try:
        pipeline = [
            {
                "$group": {
                    "_id": "$properties.NIL",
                    "numero_fontanelle": {"$sum": 1}
                }
            },
            {
                "$sort": {"numero_fontanelle": -1}
            },
            {
                "$project": {
                    "_id": 0,
                    "nil": "$_id",
                    "numero_fontanelle": 1
                }
            }
        ]
        
        risultati = list(db.fontanelle.aggregate(pipeline))
        return jsonify(risultati)
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500
```
- Usa aggregation pipeline di MongoDB per raggruppare per NIL
- Conta il numero di fontanelle per quartiere
- Ordina per numero decrescente
- Restituisce array con `nil` e `numero_fontanelle`

#### 6. API Mappa Coropletica
```python
@app.route('/api/choropleth_nil', methods=['GET'])
def get_choropleth_nil():
    try:
        # Otteniamo il conteggio delle fontanelle per NIL
        conteggio_pipeline = [...]
        conteggio_fontanelle = {}
        for item in db.fontanelle.aggregate(conteggio_pipeline):
            conteggio_fontanelle[item["_id"]] = item["numero_fontanelle"]
        
        # Otteniamo tutti i quartieri (NIL)
        quartieri = list(db.quartieri.find({}, {'_id': 0}))
        
        # Arricchiamo i dati con il conteggio
        features = []
        for quartiere in quartieri:
            nil_name = quartiere['properties']['NIL']
            numero_fontanelle = conteggio_fontanelle.get(nil_name, 0)
            
            quartiere['properties']['numero_fontanelle'] = numero_fontanelle
            features.append(quartiere)
        
        geojson = {
            "type": "FeatureCollection",
            "features": features
        }
        
        return jsonify(geojson)
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500
```
- Combina dati di conteggio con geometrie dei quartieri
- Crea un GeoJSON FeatureCollection arricchito con il numero di fontanelle
- Usato per visualizzare la mappa coropletica

### Avvio del Server
```python
if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
```
- Avvia il server Flask in modalità debug
- Ascolta su tutte le interfacce (0.0.0.0) porta 5000

## app.js (Frontend - JavaScript)

Il file `app.js` gestisce tutta la logica del frontend, inclusa l'interazione con la mappa Leaflet, le chiamate API e l'interfaccia utente.

### Configurazione Iniziale

```javascript
// Configurazione Mappa
const map = L.map('map').setView([45.4642, 9.1900], 12);

// Tile Layer
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    referrerPolicy: 'no-referrer-when-downgrade'
}).addTo(map);

// Layer Groups e Variabili Globali
let markersLayer = L.layerGroup().addTo(map);
let choroplethlayer = null;
let geomarker = null;
let geocircle = null;
let userLat = null;
let userLon = null;

// URL Backend
const BASE_URL = "";
```

### Utility Functions

#### Toggle Sidebar (Mobile)
```javascript
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    sidebar.classList.toggle('active');
}
```

#### Pulizia Mappa
```javascript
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
```

#### Animazione Zoom
```javascript
function smoothZoomTo(lat, lng, zoom = 15) {
    map.flyTo([lat, lng], zoom, {
        duration: 1.5,
        easeLinearity: 0.25
    });
}
```

### Ricerca per NIL

#### Caricamento Lista NIL
```javascript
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
```

#### Cerca Fontanelle per NIL
```javascript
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

        // Creazione marker
        fontanelle.forEach(f => {
            const coords = f.geometry.coordinates;
            const marker = L.marker([coords[1], coords[0]])
                .bindPopup(`...`);
            
            markersLayer.addLayer(marker);
        });

        // Zoom sui risultati
        const group = new L.featureGroup(markersLayer.getLayers());
        map.fitBounds(group.getBounds().pad(0.1), { animate: true, duration: 1.5 });
        
        document.getElementById('sidebar').classList.remove('active');

    } catch (error) {
        console.error("Errore durante la ricerca:", error);
        alert("Errore di connessione al server.");
    }
}
```

### Geolocalizzazione

#### Attivazione GPS
```javascript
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
            
            // Rimozione marker vecchi
            if (geomarker) map.removeLayer(geomarker);
            if (geocircle) map.removeLayer(geocircle);
            
            // Marker posizione utente
            geomarker = L.marker([lat, lon], {
                icon: L.icon({...})
            }).bindPopup(`...`).addTo(map).openPopup();
            
            // Cerchio di ricerca
            const distanza = parseFloat(document.getElementById('inputDistanza').value) || 500;
            geocircle = L.circle([lat, lon], {
                radius: distanza,
                weight: 2,
                color: '#10b981',
                fillColor: '#10b981',
                fillOpacity: 0.1
            }).addTo(map);
            
            // Salvataggio coordinate
            userLat = lat;
            userLon = lon;
            document.getElementById('btnCercaVicino').disabled = false;
            
            // Info geolocalizzazione
            const geoInfo = document.getElementById('geoInfo');
            document.getElementById('geoText').innerHTML = `...`;
            geoInfo.classList.remove('geo-info-nascosta');
            geoInfo.style.display = 'block';
            
            // Zoom
            smoothZoomTo(lat, lon, 15);
            
            document.getElementById('sidebar').classList.remove('active');
        },
        function(error) {
            alert("Errore geolocalizzazione: " + error.message);
        }
    );
}
```

#### Cerca Vicino a Me
```javascript
async function cercaVicinoMe() {
    if (!userLat || !userLon) {
        alert("Prima attiva la geolocalizzazione!");
        return;
    }

    const distanza = parseFloat(document.getElementById('inputDistanza').value) || 500;

    console.log(`Cercando vicino a (${userLat}, ${userLon}), entro ${distanza}m`);

    try {
        // Rimozione marker precedenti
        if (geomarker) map.removeLayer(geomarker);
        if (geocircle) map.removeLayer(geocircle);

        // Marker posizione utente
        geomarker = L.marker([userLat, userLon], {...}).addTo(map).openPopup();

        // Cerchio ricerca
        geocircle = L.circle([userLat, userLon], {...}).addTo(map);

        // Chiamata API
        const response = await fetch(`${BASE_URL}/api/fontanelle_by_distance?lat=${userLat}&lon=${userLon}&distanza=${distanza}`);
        const fontanelle = await response.json();

        // Pulizia marker vecchi
        markersLayer.eachLayer(layer => {
            if (layer !== geomarker) {
                markersLayer.removeLayer(layer);
            }
        });

        if (fontanelle.length === 0) {
            alert(`Nessuna fontanella trovata entro ${distanza}m dalla tua posizione. Prova ad aumentare la distanza.`);
            return;
        }

        // Aggiunta marker fontanelle
        fontanelle.forEach(f => {
            const coords = f.geometry.coordinates;
            const marker = L.marker([coords[1], coords[0]])
                .bindPopup(`...`);
            markersLayer.addLayer(marker);
        });

        // Zoom
        const group = new L.featureGroup(markersLayer.getLayers());
        map.fitBounds(group.getBounds().pad(0.1), { animate: true, duration: 1.5 });

        document.getElementById('sidebar').classList.remove('active');

    } catch (error) {
        console.error("Errore durante la ricerca:", error);
        alert("Errore di connessione al server.");
    }
}
```

### Click sulla Mappa
```javascript
map.on('click', async function(e) {
    const lat = e.latlng.lat;
    const lon = e.latlng.lng;
    const distanza = parseFloat(document.getElementById('inputDistanza').value) || 500;
    
    console.log(`Cliccato su (${lat}, ${lon}), cercando entro ${distanza}m`);
    
    try {
        // Rimozione marker precedenti
        if (geomarker) map.removeLayer(geomarker);
        if (geocircle) map.removeLayer(geocircle);
        
        // Marker punto cliccato
        geomarker = L.marker([lat, lon], {
            icon: L.icon({...})
        }).bindPopup(`...`).addTo(map).openPopup();
        
        // Cerchio ricerca
        geocircle = L.circle([lat, lon], {...}).addTo(map);
        
        // Chiamata API
        const response = await fetch(`${BASE_URL}/api/fontanelle_by_distance?lat=${lat}&lon=${lon}&distanza=${distanza}`);
        const fontanelle = await response.json();
        
        // Pulizia marker
        markersLayer.eachLayer(layer => {
            if (layer !== geomarker) {
                markersLayer.removeLayer(layer);
            }
        });
        
        if (fontanelle.length === 0) {
            alert(`Nessuna fontanella entro ${distanza}m da questo punto.`);
            return;
        }
        
        // Aggiunta marker fontanelle
        fontanelle.forEach(f => {
            const coords = f.geometry.coordinates;
            const marker = L.marker([coords[1], coords[0]])
                .bindPopup(`...`);
            markersLayer.addLayer(marker);
        });
        
        // Zoom
        const group = new L.featureGroup(markersLayer.getLayers());
        map.fitBounds(group.getBounds().pad(0.1), { animate: true, duration: 1.5 });
        
        document.getElementById('sidebar').classList.remove('active');

    } catch (error) {
        console.error("Errore durante la ricerca:", error);
        alert("Errore di connessione al server.");
    }
});
```

### Funzioni per la Tabella Conteggio

#### Mostra Conteggio NIL
```javascript
async function mostraConteggioNil() {
    try {
        const response = await fetch(`${BASE_URL}/api/conteggio_nil`);
        const dati = await response.json();
        
        const tbody = document.getElementById('tabellaBody');
        tbody.innerHTML = '';
        
        dati.forEach(item => {
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>${item.nil}</td>
                <td>${item.numero_fontanelle}</td>
            `;
            tbody.appendChild(row);
        });
        
        document.getElementById('tabellaConteggio').classList.remove('tabella-nascosta');
        
    } catch (error) {
        console.error("Errore nel caricamento del conteggio:", error);
    }
}
```

#### Chiudi Tabella
```javascript
function chiudiTabella() {
    document.getElementById('tabellaConteggio').classList.add('tabella-nascosta');
}
```

### Funzioni per la Mappa Coropletica

#### Visualizza Choropleth
```javascript
async function visualizzaChoropleth() {
    try {
        const response = await fetch(`${BASE_URL}/api/choropleth_nil`);
        const geojson = await response.json();
        
        // Calcolo valori per scala colori
        const valori = geojson.features.map(f => f.properties.numero_fontanelle);
        const maxVal = Math.max(...valori);
        const minVal = Math.min(...valori);
        
        // Funzione per ottenere colore
        function getColor(d) {
            return d > maxVal * 0.8 ? '#800026' :
                   d > maxVal * 0.6 ? '#BD0026' :
                   d > maxVal * 0.4 ? '#E31A1C' :
                   d > maxVal * 0.2 ? '#FC4E2A' :
                   d > 0 ? '#FD8D3C' :
                           '#FFEDA0';
        }
        
        // Stile per ogni feature
        function style(feature) {
            return {
                fillColor: getColor(feature.properties.numero_fontanelle),
                weight: 2,
                opacity: 1,
                color: 'white',
                dashArray: '3',
                fillOpacity: 0.7
            };
        }
        
        // Layer GeoJSON
        choroplethlayer = L.geoJSON(geojson, {
            style: style,
            onEachFeature: function(feature, layer) {
                layer.bindPopup(`
                    <b>${feature.properties.NIL}</b><br>
                    Fontanelle: ${feature.properties.numero_fontanelle}
                `);
                layer.on({
                    mouseover: highlightFeature,
                    mouseout: resetHighlight,
                });
            }
        }).addTo(map);
        
        // Legenda
        const legend = L.control({position: 'bottomright'});
        legend.onAdd = function(map) {
            const div = L.DomUtil.create('div', 'info legend');
            const grades = [0, Math.round(maxVal * 0.2), Math.round(maxVal * 0.4), Math.round(maxVal * 0.6), Math.round(maxVal * 0.8), maxVal];
            const labels = [];
            
            for (let i = 0; i < grades.length; i++) {
                div.innerHTML +=
                    '<i style="background:' + getColor(grades[i] + 1) + '"></i> ' +
                    grades[i] + (grades[i + 1] ? '&ndash;' + grades[i + 1] + '<br>' : '+');
            }
            
            return div;
        };
        legend.addTo(map);
        
        // Pannello legenda
        const legendaContent = document.getElementById('legendaContent');
        legendaContent.innerHTML = `
            <div class="legenda-item">
                <div class="legenda-color" style="background-color: #FFEDA0;"></div>
                <span>0 fontanelle</span>
            </div>
            <div class="legenda-item">
                <div class="legenda-color" style="background-color: #FD8D3C;"></div>
                <span>1-${Math.round(maxVal * 0.2)} fontanelle</span>
            </div>
            <div class="legenda-item">
                <div class="legenda-color" style="background-color: #FC4E2A;"></div>
                <span>${Math.round(maxVal * 0.2) + 1}-${Math.round(maxVal * 0.4)} fontanelle</span>
            </div>
            <div class="legenda-item">
                <div class="legenda-color" style="background-color: #E31A1C;"></div>
                <span>${Math.round(maxVal * 0.4) + 1}-${Math.round(maxVal * 0.6)} fontanelle</span>
            </div>
            <div class="legenda-item">
                <div class="legenda-color" style="background-color: #BD0026;"></div>
                <span>${Math.round(maxVal * 0.6) + 1}-${Math.round(maxVal * 0.8)} fontanelle</span>
            </div>
            <div class="legenda-item">
                <div class="legenda-color" style="background-color: #800026;"></div>
                <span>${Math.round(maxVal * 0.8) + 1}+ fontanelle</span>
            </div>
        `;
        document.getElementById('legendaChoropleth').classList.remove('legenda-nascosta');
        
    } catch (error) {
        console.error("Errore nel caricamento della mappa coropletica:", error);
    }
}
```

#### Funzioni di Highlight per Choropleth
```javascript
function highlightFeature(e) {
    const layer = e.target;
    layer.setStyle({
        weight: 5,
        color: '#666',
        dashArray: '',
        fillOpacity: 0.7
    });
    layer.bringToFront();
}

function resetHighlight(e) {
    choroplethlayer.resetStyle(e.target);
}
```

#### Chiudi Legenda
```javascript
function chiudiLegenda() {
    document.getElementById('legendaChoropleth').classList.add('legenda-nascosta');
}
```

### Funzioni di Gestione Info Geolocalizzazione

#### Chiudi Info Geolocalizzazione
```javascript
function chiudiGeoInfo() {
    const geoInfo = document.getElementById('geoInfo');
    geoInfo.classList.add('geo-info-nascosta');
    geoInfo.style.display = 'none';
}
```

### Inizializzazione
```javascript
// Caricamento iniziale della lista NIL
caricaListaNil();
```

## Flusso di Interazione

1. **Caricamento Pagina**: Inizializzazione mappa, caricamento lista NIL
2. **Ricerca per NIL**: Input/select → chiamata API → visualizzazione marker
3. **Geolocalizzazione**: GPS → salvataggio coordinate → abilitazione "Cerca Vicino a Me"
4. **Cerca Vicino a Me**: Chiamata API con coordinate GPS → visualizzazione risultati
5. **Click Mappa**: Coordinate click → chiamata API → visualizzazione risultati
6. **Mappa Coropletica**: Chiamata API → creazione layer GeoJSON con stili
7. **Conteggio NIL**: Chiamata API → popolamento tabella

## Gestione Errori

- **API non raggiungibili**: Alert di errore connessione
- **Nessun risultato**: Alert specifico per il tipo di ricerca
- **Parametri invalidi**: Gestione lato backend con codici errore HTTP
- **Geolocalizzazione fallita**: Alert con messaggio di errore del browser

## Ottimizzazioni

- **Debouncing**: Non implementato, ma possibile aggiungere per ricerche frequenti
- **Caching**: I dati vengono richiesti ad ogni interazione
- **Lazy Loading**: Marker creati solo quando necessario
- **Performance**: Uso di Layer Groups per gestione efficiente dei marker</content>
<parameter name="filePath">/workspaces/compitoinfogeolocalizzazione/function.md