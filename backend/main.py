from fastapi import FastAPI
app = FastAPI(title='LUNARIS', version='0.1.0')

@app.get('/health')
def health():
    return {'status':'ok','stage':'01','scientific_pipeline':'not_implemented'}
