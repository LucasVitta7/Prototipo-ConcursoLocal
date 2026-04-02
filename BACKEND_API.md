# Integracao Backend Python - ConcursoLocal

## Objetivo

Este frontend React/Vite ja esta pronto para consumir uma API Python. O backend precisa devolver concursos com metadados suficientes para:

- filtrar por nivel, area e salario
- buscar por cargo, orgao e cidade
- abrir link de edital ou pagina oficial do orgao
- ordenar por proximidade, salario, vagas ou data de inscricao
- manter a experiencia de geolocalizacao real no frontend

## Contrato Atual do Frontend

```typescript
type ConcursoArea =
  | 'administrativa'
  | 'educacao'
  | 'fiscal'
  | 'juridica'
  | 'saude'
  | 'seguranca'
  | 'tecnologia'

interface Concurso {
  id: string
  cargo: string
  orgao: string
  cidade?: string
  area: ConcursoArea
  salario: number
  urlEdital?: string
  urlOrgao?: string
  inscricoesAte: string
  dataProva: string
  distancia: number
  latitude: number
  longitude: number
  vagas: number
  nivel: 'fundamental' | 'medio' | 'superior'
}
```

## Regras Importantes

- `salario` pode ser `0` quando o valor estiver indisponivel. O frontend mostra `A consultar`.
- `vagas` pode ser `0` quando o total nao estiver claro. O frontend mostra `Vagas a consultar`.
- `urlEdital` deve ser usado somente quando houver link direto e confiavel do edital.
- `urlOrgao` pode apontar para a pagina oficial do orgao ou pagina institucional do concurso.
- `cidade` deve vir em formato amigavel, por exemplo `Suzano, SP`.
- `area` deve seguir exatamente um dos valores do tipo `ConcursoArea`.
- `distancia` pode vir calculada pelo backend. Se o backend nao enviar, o frontend pode recalcular, mas o ideal e padronizar no backend.

## Endpoints Recomendados

### 1. Listar concursos

```python
# GET /api/concursos
# Query Params:
# lat, lng, raio_km, q?, niveis?, areas?, salario_min?, sort?

@app.get("/api/concursos")
async def listar_concursos(
    lat: float,
    lng: float,
    raio_km: int = 10,
    q: str | None = None,
    niveis: str | None = None,      # ex: "medio,superior"
    areas: str | None = None,       # ex: "tecnologia,saude"
    salario_min: float = 0,
    sort: str = "proximidade",      # proximidade | salario | vagas | inscricoes
):
    """
    Retorna concursos filtrados e ordenados.
    Quando q estiver preenchido, o backend pode optar por ignorar o raio
    e buscar por cidade/localidade em toda a base, espelhando a UX atual.
    """
    pass
```

### 2. Detalhes do concurso

```python
# GET /api/concursos/{id}

@app.get("/api/concursos/{id}")
async def detalhe_concurso(id: str):
    """
    Retorna um concurso especifico com todos os campos do contrato.
    """
    pass
```

## Exemplo de Resposta

```json
{
  "total": 2,
  "concursos": [
    {
      "id": "real-suzano-1",
      "cargo": "Concurso Publico com 68 vagas",
      "orgao": "Prefeitura de Suzano",
      "cidade": "Suzano, SP",
      "area": "administrativa",
      "salario": 0,
      "urlEdital": "https://suzano.sp.gov.br/prefeitura-de-suzano-realiza-concursos-publicos-para-68-vagas/",
      "urlOrgao": "https://suzano.sp.gov.br/concursos-publicos",
      "inscricoesAte": "2026-04-03",
      "dataProva": "2026-04-27",
      "distancia": 12.4,
      "latitude": -23.5428,
      "longitude": -46.3108,
      "vagas": 68,
      "nivel": "medio"
    },
    {
      "id": "real-fapesp-2",
      "cargo": "Analista de Sistemas",
      "orgao": "FAPESP",
      "cidade": "Sao Paulo, SP",
      "area": "tecnologia",
      "salario": 10571.65,
      "urlEdital": "https://www.agenciasp.sp.gov.br/fapesp-abre-concurso-para-analista-administrativo-e-analista-de-sistemas/",
      "urlOrgao": "https://fapesp.br/",
      "inscricoesAte": "2026-02-25",
      "dataProva": "2026-03-22",
      "distancia": 6.1,
      "latitude": -23.5613,
      "longitude": -46.6696,
      "vagas": 2,
      "nivel": "superior"
    }
  ]
}
```

## Exemplo de Chamada no Frontend

```typescript
const API_BASE_URL = 'http://localhost:8000'

export async function fetchConcursos(params: {
  lat: number
  lng: number
  raioKm: number
  q?: string
  niveis?: string[]
  areas?: string[]
  salarioMin?: number
  sort?: 'proximidade' | 'salario' | 'vagas' | 'inscricoes'
}) {
  const search = new URLSearchParams({
    lat: String(params.lat),
    lng: String(params.lng),
    raio_km: String(params.raioKm),
    salario_min: String(params.salarioMin ?? 0),
    sort: params.sort ?? 'proximidade',
  })

  if (params.q) search.set('q', params.q)
  if (params.niveis?.length) search.set('niveis', params.niveis.join(','))
  if (params.areas?.length) search.set('areas', params.areas.join(','))

  const response = await fetch(`${API_BASE_URL}/api/concursos?${search.toString()}`)

  if (!response.ok) {
    throw new Error('Erro ao buscar concursos')
  }

  return response.json()
}
```

## Modelo Pydantic Sugerido

```python
from typing import Literal
from pydantic import BaseModel, HttpUrl

ConcursoArea = Literal[
    "administrativa",
    "educacao",
    "fiscal",
    "juridica",
    "saude",
    "seguranca",
    "tecnologia",
]

NivelEscolaridade = Literal["fundamental", "medio", "superior"]

class ConcursoOut(BaseModel):
    id: str
    cargo: str
    orgao: str
    cidade: str | None = None
    area: ConcursoArea
    salario: float
    urlEdital: HttpUrl | None = None
    urlOrgao: HttpUrl | None = None
    inscricoesAte: str
    dataProva: str
    distancia: float
    latitude: float
    longitude: float
    vagas: int
    nivel: NivelEscolaridade

class ListaConcursosOut(BaseModel):
    total: int
    concursos: list[ConcursoOut]
```

## Cálculo de Distancia

```python
from math import radians, sin, cos, sqrt, atan2

def calcular_distancia(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    raio_terra_km = 6371

    lat1, lon1, lat2, lon2 = map(radians, [lat1, lon1, lat2, lon2])
    dlat = lat2 - lat1
    dlon = lon2 - lon1

    a = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    c = 2 * atan2(sqrt(a), sqrt(1 - a))

    return raio_terra_km * c
```

## Query Geoespacial com PostGIS

```sql
SELECT *,
  ST_Distance(
    localizacao::geography,
    ST_MakePoint(:lng, :lat)::geography
  ) / 1000 AS distancia_km
FROM concursos
WHERE (
  :q IS NOT NULL
  OR ST_DWithin(
    localizacao::geography,
    ST_MakePoint(:lng, :lat)::geography,
    :raio_metros
  )
)
ORDER BY distancia_km ASC;
```

## CORS

```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

## Integracao Recomendada

1. Manter o frontend com `mockConcursos` apenas como fallback local.
2. Criar `services/api.ts` para centralizar chamadas.
3. No `App.tsx`, substituir a carga local por `fetchConcursos(...)`.
4. No backend, padronizar as areas e links para evitar dados ambiguos.
5. Garantir que pesquisa por cidade/localidade traga resultados amplos, mesmo fora do raio, quando `q` estiver preenchido.
