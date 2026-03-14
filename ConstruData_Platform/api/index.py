from fastapi import FastAPI
app = FastAPI()

@app.get("/api/health")
def health():
    return {"status": "healthy"}

@app.get("/api/sinapi")
def sinapi():
    return [{"cod": "73965", "desc": "Tubo PVC DN 200mm", "preco": 65.20}]

@app.get("/api/logs")
def logs():
    return {"logs": []}
