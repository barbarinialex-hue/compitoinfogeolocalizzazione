import json
from pymongo import MongoClient

# La tua stringa di connessione diretta
CONNECTION_STRING = "mongodb+srv://barbarini_alex:mQnMD3AtnkEhr##@cluster0.yrnn1km.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0"

def crea_db_da_zero():
    try:
        # Mi connetto ad Atlas
        client = MongoClient(CONNECTION_STRING)
        db = client["MilanoFontanelle"] # Crea il database
        
        # 1. Carico le VEDOVELLE
        with open('vedovelle_20260315-233003_final.geojson', 'r', encoding='utf-8') as f:
            data_v = json.load(f)
            db["fontanelle"].drop() # Pulisce se esiste già
            db["fontanelle"].insert_many(data_v['features'])
            print(f"Importate {len(data_v['features'])} fontanelle.")

        # 2. Carico i QUARTIERI (NIL)
        with open('ds964_nil_wm.geojson', 'r', encoding='utf-8') as f:
            data_n = json.load(f)
            db["quartieri"].drop()
            db["quartieri"].insert_many(data_n['features'])
            print(f"Importati {len(data_n['features'])} quartieri.")

        print("\nDatabase creato con successo su Atlas!")
        
    except Exception as e:
        print(f"Errore: {e}")

if __name__ == "__main__":
    crea_db_da_zero()