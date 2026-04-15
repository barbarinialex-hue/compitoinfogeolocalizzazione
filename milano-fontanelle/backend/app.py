from flask import Flask, jsonify, request, send_from_directory
from pymongo import MongoClient
from flask_cors import CORS
import os

# Diciamo a Flask che i file (html, css, js) sono nella cartella 'frontend'
app = Flask(__name__, static_folder='../frontend')
CORS(app)

# Connessione a MongoDB
CONNECTION_STRING = "mongodb+srv://barbarini_alex:mQnMD3AtnkEhr##@cluster0.yrnn1km.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0"
client = MongoClient(CONNECTION_STRING)
db = client["MilanoFontanelle"]

# Crea indice geospaziale se non esiste
try:
    db.fontanelle.create_index([("geometry", "2dsphere")])
    print("Indice geospaziale creato con successo")
except Exception as e:
    print(f"Indice già esistente o errore: {e}")

# --- ROTTA PRINCIPALE PER SERVIRE IL FRONTEND ---
@app.route('/')
def index():
    # Cerca il file index.html dentro la cartella frontend
    return send_from_directory(app.static_folder, 'index.html')

# Serve anche per caricare i file CSS e JS separati
@app.route('/<path:path>')
def static_proxy(path):
    return send_from_directory(app.static_folder, path)

# --- ROTTA PER LA DROPBOX ---
# Serve al frontend per sapere quali nomi mettere nel menu a tendina
@app.route('/api/lista_nil', methods=['GET'])
def get_lista_nil():
    # Recuperiamo i nomi univoci dei NIL dalla collezione fontanelle o quartieri
    # Usiamo .distinct() per non avere duplicati
    nomi_nil = db.fontanelle.distinct("properties.NIL")
    nomi_nil.sort() # Li ordiniamo alfabeticamente
    return jsonify(nomi_nil)

# --- ROTTA PER FILTRARE LE FONTANELLE ---
# Funziona sia per la ricerca scritta che per la dropbox
@app.route('/api/fontanelle_by_nil', methods=['GET'])
def get_fontanelle_by_nil():
    # Prendiamo il parametro "nome" dall'URL (es: /api/fontanelle_by_nil?nome=DUOMO)
    nil_scelto = request.args.get('nome')
    
    if not nil_scelto:
        return jsonify({"error": "Nessun NIL specificato"}), 400

    # Cerchiamo nel database le fontanelle che hanno quel NIL
    # Usiamo una "regex" (opzione 'i') per rendere la ricerca non sensibile a maiuscole/minuscole
    query = {"properties.NIL": {"$regex": f"^{nil_scelto}$", "$options": "i"}}
    
    fontanelle = list(db.fontanelle.find(query, {'_id': 0}))
    
    return jsonify(fontanelle)

# --- ROTTA PER CERCARE FONTANELLE ENTRO DISTANZA ---
@app.route('/api/fontanelle_by_distance', methods=['GET'])
def get_fontanelle_by_distance():
    try:
        lat = float(request.args.get('lat'))
        lon = float(request.args.get('lon'))
        distanza = float(request.args.get('distanza', 500))  # Default 500 metri
        
        # Usiamo $geoNear per trovare fontanelle entro la distanza
        # La distanza è in metri
        query = {
            "geometry": {
                "$near": {
                    "$geometry": {
                        "type": "Point",
                        "coordinates": [lon, lat]  # GeoJSON usa [Long, Lat]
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

# --- ROTTA PER OTTENERE CONTEGGIO FONTANELLE PER NIL ---
@app.route('/api/conteggio_nil', methods=['GET'])
def get_conteggio_nil():
    try:
        # Usiamo aggregation pipeline di MongoDB per raggruppare per NIL e contare
        pipeline = [
            {
                "$group": {
                    "_id": "$properties.NIL",
                    "numero_fontanelle": {"$sum": 1}
                }
            },
            {
                "$sort": {"numero_fontanelle": -1}  # Ordinamento decrescente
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

# --- ROTTA PER LA CHOROPLETH MAP ---
@app.route('/api/choropleth_nil', methods=['GET'])
def get_choropleth_nil():
    try:
        # Otteniamo il conteggio delle fontanelle per NIL
        conteggio_pipeline = [
            {
                "$group": {
                    "_id": "$properties.NIL",
                    "numero_fontanelle": {"$sum": 1}
                }
            }
        ]
        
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
            
            # Aggiungiamo il conteggio alle properties
            quartiere['properties']['numero_fontanelle'] = numero_fontanelle
            features.append(quartiere)
        
        # Creiamo il GeoJSON
        geojson = {
            "type": "FeatureCollection",
            "features": features
        }
        
        return jsonify(geojson)
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)