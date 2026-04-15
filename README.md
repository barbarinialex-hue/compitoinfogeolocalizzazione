# Compito InfoGeoLocalizzazione - SPA Fontanelle Milano

## Descrizione del Progetto

Questa è una **Single Page Application (SPA)** per la geolocalizzazione e visualizzazione delle fontanelle (vedovelle) pubbliche di Milano. L'applicazione permette di:

- Visualizzare le fontanelle su una mappa interattiva
- Cercare fontanelle per quartiere (NIL)
- Utilizzare la geolocalizzazione del browser per trovare fontanelle vicine
- Cliccare sulla mappa per cercare fontanelle in un punto specifico
- Visualizzare mappe coropletiche con la densità di fontanelle per quartiere

## Architettura dell'Applicazione

L'applicazione è strutturata secondo un'architettura **client-server** con tre componenti principali:

### 1. Frontend (Client-Side)
- **Tecnologie**: HTML5, CSS3, JavaScript (Vanilla JS)
- **Librerie**: 
  - [Leaflet.js](https://leafletjs.com/) per la mappa interattiva
  - [Font Awesome](https://fontawesome.com/) per le icone
- **File principali**:
  - `index.html`: Struttura della pagina
  - `css/style.css`: Stili e layout responsive
  - `js/app.js`: Logica dell'applicazione e interazioni

### 2. Backend (Server-Side)
- **Tecnologia**: Python con [Flask](https://flask.palletsprojects.com/)
- **Funzionalità**:
  - API REST per servire dati geografici
  - Gestione delle richieste di ricerca spaziale
  - Servire file statici del frontend
- **File principale**: `backend/app.py`

### 3. Database
- **Tecnologia**: [MongoDB Atlas](https://www.mongodb.com/atlas) (cloud)
- **Collezioni**:
  - `fontanelle`: Dati GeoJSON delle vedovelle con coordinate e metadati
  - `quartieri`: Confini amministrativi dei NIL (Nuclei di Identità Locale)
- **Indici**: Indice geospaziale 2dsphere per query di prossimità

## Come Funziona l'Applicazione

### Flusso di Avvio
1. **Caricamento della Pagina**: Il browser carica `index.html`
2. **Inizializzazione Mappa**: Leaflet crea la mappa centrata su Milano
3. **Caricamento Dati**: Al caricamento, viene popolata la dropdown con i nomi dei quartieri
4. **Interazione Utente**: L'utente può:
   - Cercare per quartiere
   - Attivare geolocalizzazione
   - Cliccare sulla mappa

### Funzionalità Principali

#### 1. Ricerca per Quartiere
- **Input Testuale**: Permette ricerca libera con autocompletamento
- **Dropdown**: Lista precompilata di tutti i quartieri
- **Backend**: Query regex case-insensitive su campo `properties.NIL`
- **Visualizzazione**: Marker blu con popup informativo

### 2. Geolocalizzazione
- **API Browser**: Utilizzo di `navigator.geolocation.getCurrentPosition()`
- **Precisione**: Mostra accuratezza in km
- **Ricerca Automatica**: Button "Cerca Vicino a Me" per trovare fontanelle entro il raggio dalla posizione GPS
- **Visualizzazione**:
  - Marker verde per posizione utente
  - Cerchio di raggio configurabile (default 500m)
- **Backend**: Query `$geoNear` con `$maxDistance` in metri

#### 3. Click sulla Mappa
- **Interazione**: Click su qualsiasi punto della mappa
- **Ricerca Automatica**: Cerca fontanelle entro il raggio dal punto cliccato
- **Visualizzazione**:
  - Marker rosso per punto selezionato
  - Cerchio rosso di ricerca
  - Marker blu per fontanelle trovate

#### 4. Mappa Coropletica
- **Dati**: Conteggio fontanelle per quartiere
- **Scala Colori**: Dal giallo (bassa densità) al rosso (alta densità)
- **Interattività**: Hover mostra informazioni dettagliate

### API Endpoints

| Endpoint | Metodo | Descrizione | Parametri |
|----------|--------|-------------|-----------|
| `/` | GET | Serve il frontend | - |
| `/api/lista_nil` | GET | Lista nomi quartieri | - |
| `/api/fontanelle_by_nil` | GET | Fontanelle per quartiere | `nome` (string) |
| `/api/fontanelle_by_distance` | GET | Fontanelle entro distanza | `lat`, `lon`, `distanza` (float) |
| `/api/conteggio_nil` | GET | Conteggio per quartiere | - |
| `/api/choropleth_nil` | GET | Dati per mappa coropletica | - |

### Formato Dati

#### Fontanelle (GeoJSON Feature)
```json
{
  "type": "Feature",
  "properties": {
    "objectID": "5407",
    "CAP": "20152",
    "MUNICIPIO": "6",
    "ID_NIL": "53",
    "NIL": "LORENTEGGIO",
    "LONG_X_4326": 9.1040757633592726,
    "LAT_Y_4326": 45.45100463400172,
    "Location": "(45.45100463400172, 9.104075763359273)"
  },
  "geometry": {
    "type": "Point",
    "coordinates": [9.104075763359273, 45.45100463400172]
  }
}
```

#### Quartieri (GeoJSON Feature)
```json
{
  "type": "Feature",
  "properties": {
    "NIL": "DUOMO",
    "numero_fontanelle": 150
  },
  "geometry": {
    "type": "MultiPolygon",
    "coordinates": [...]
  }
}
```

## Installazione e Avvio

### Prerequisiti
- Python 3.8+
- MongoDB Atlas account (o MongoDB locale)
- Browser moderno con geolocalizzazione

### 1. Clonare il Repository
```bash
git clone <repository-url>
cd compitoinfogeolocalizzazione/milano-fontanelle
```

### 2. Installare Dipendenze
```bash
pip install -r requirements.txt
```

### 3. Configurare il Database
- Creare un cluster MongoDB Atlas
- Ottenere la connection string
- Modificare `backend/app.py` e `database/import_to_mongo.py` con la propria stringa

### 4. Importare i Dati
```bash
cd database
python import_to_mongo.py
```

### 5. Avviare l'Applicazione
```bash
cd backend
python app.py
```

L'applicazione sarà disponibile su `http://localhost:5000`

## Come Usare la Geolocalizzazione

1. Clicca su "Usa GPS" per ottenere la tua posizione
2. Regola la distanza se necessario (default 500m)
3. Clicca su "Cerca Vicino a Me" per trovare le fontanelle vicine

## Tecnologie Utilizzate

### Frontend
- **HTML5/CSS3**: Struttura e styling responsive
- **JavaScript ES6+**: Logica applicativa
- **Leaflet.js**: Mappa interattiva con tile OpenStreetMap
- **Fetch API**: Comunicazione con il backend

### Backend
- **Flask**: Framework web leggero per Python
- **Flask-CORS**: Gestione Cross-Origin Resource Sharing
- **PyMongo**: Driver MongoDB per Python

### Database
- **MongoDB**: Database NoSQL document-oriented
- **GeoJSON**: Formato standard per dati geografici
- **Indici Geospaziali**: Per query di prossimità efficienti

### Deployment
- **MongoDB Atlas**: Database cloud
- **GitHub**: Version control e deployment

## Sicurezza e Performance

### Sicurezza
- Connessione sicura a MongoDB Atlas (SSL/TLS)
- Validazione input lato server
- CORS configurato per localhost

### Performance
- Indici geospaziali per query veloci
- Caching lato client per dati statici
- Lazy loading dei marker sulla mappa

## Risoluzione Problemi

### Geolocalizzazione non funziona
- Verificare che il browser supporti la geolocalizzazione
- Consentire l'accesso alla posizione nelle impostazioni del browser
- Testare con coordinate note (es. Duomo di Milano: 45.4642, 9.1900)

### Nessuna fontanella trovata
- Aumentare il raggio di ricerca (default 500m)
- Verificare che i dati siano stati importati correttamente
- Controllare la connessione a MongoDB

### Mappa non si carica
- Verificare connessione internet per i tile OpenStreetMap
- Controllare console browser per errori JavaScript

## Estensioni Future

- **Filtri Avanzati**: Per tipo di fontanella, municipio, etc.
- **Routing**: Calcolo percorsi a piedi alle fontanelle più vicine
- **Offline**: Cache dei dati per uso offline
- **Mobile App**: Versione nativa con React Native
- **Real-time**: Aggiornamenti in tempo reale dello stato delle fontanelle

## Autore

Alex Barbarini

## Licenza

Questo progetto è distribuito sotto licenza MIT.