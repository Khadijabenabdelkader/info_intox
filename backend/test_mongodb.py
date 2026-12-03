import os
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv()

uri = os.getenv("MONGODB_URI")
database_name = os.getenv("MONGODB_DATABASE")

if not uri:
    raise ValueError("MONGODB_URI est absente du fichier .env")

client = MongoClient(uri, serverSelectionTimeoutMS=10000)

try:
    client.admin.command("ping")
    print("Connexion MongoDB réussie !")
    print(f"Base de données : {database_name}")
finally:
    client.close()