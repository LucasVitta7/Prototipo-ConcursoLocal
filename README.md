# ConcursoLocal 🎯

Portal moderno e intuitivo de concursos públicos com foco em **geolocalização** e **praticidade**.

## 🌟 Características Principais

### 🗺️ Visualização Híbrida (Lista + Mapa)
- **Vista de Lista**: Cards detalhados com todas as informações
- **Vista de Mapa**: Mapa interativo com pins mostrando salários
- Alternância instantânea entre os modos
- Círculo de raio visual no mapa

### 📍 Geolocalização Inteligente
- Indicador visual de GPS ativo (ponto verde pulsante)
- Feedback claro de localização: "Mostrando vagas em São Paulo, SP"
- Busca por proximidade com slider compacto
- Ordenação automática por distância

### 🎯 Hierarquia de Informação Otimizada
- **Distância em destaque**: Badge azul com ícone de pin
- **Salário em evidência**: Card verde com gradiente
- **Botão de ação claro**: "Ver Detalhes" em cada card
- Modal completo com todas as informações do concurso

### 🔍 Filtros Avançados
- **Nível de Escolaridade**: Tags clicáveis (Fundamental, Médio, Superior)
- **Área de Atuação**: Administrativa, Educação, Fiscal, Jurídica, Saúde, Segurança e Tecnologia
- **Faixa Salarial**: Slider de R$ 0 a R$ 30.000+
- **Raio de Busca**: Controle preciso de 5 a 100km
- **Busca Textual**: Por cargo, órgão ou cidade em tempo real

### 💡 UX de Elite
- **Empty State Inteligente**: Sugere aumentar o raio quando não encontra nada
- **Feedback Visual**: Animações suaves e transições fluidas
- **Responsivo Total**: Mobile-first, perfeito em qualquer tela
- **Modal de Detalhes**: Informações completas com CTA para edital

## 🚀 Tecnologias

- **React** 18+ com TypeScript
- **Tailwind CSS** v4 para estilização
- **Leaflet + React-Leaflet** para mapas interativos
- **Lucide React** para ícones
- **Vite** como bundler

## 🎨 Design System

### Cores Principais
- **Azul Principal**: `#2563eb` (Blue 600)
- **Verde Destaque**: `#10B981` (Emerald 500)
- **Cinza Fundo**: `#f9fafb` (Gray 50)
- **Texto**: `#111827` (Gray 900)

### Tipografia
- **Família**: Inter (Google Fonts)
- **Pesos**: 400 (Regular), 500 (Medium), 600 (Semibold), 700 (Bold)

### Componentes
- **Bordas**: Rounded-2xl (16px) para cards principais
- **Sombras**: Sutis para profundidade
- **Espaçamentos**: Sistema consistente baseado em múltiplos de 4px

## 📦 Estrutura do Projeto

```
src/
├── app/
│   ├── components/
│   │   ├── ConcursoCard.tsx      # Card individual de concurso
│   │   ├── FilterModal.tsx       # Modal de filtros avançados
│   │   └── ...
│   └── App.tsx                   # Componente principal
├── styles/
│   ├── theme.css                 # Variáveis CSS e temas
│   └── fonts.css                 # Importação de fontes
└── ...
```

## 🚀 Como Usar

### Desenvolvimento no VS Code

```bash
npm install
npm run dev
```

Depois, abra no navegador:

```text
http://localhost:5173
```

Se preferir usar as tasks do VS Code:

1. Abra a pasta do projeto no VS Code
2. Use `Terminal > Run Task`
3. Execute `Install dependencies` na primeira vez
4. Execute `Start web app` para subir o frontend

### Funcionalidades Implementadas

1. **Busca por Proximidade**
   - Slider para ajustar raio de busca (5-100km)
   - Ordenação automática por distância
   - Indicador visual de distância em cada card

2. **Busca por Texto**
   - Busca em tempo real por cargo, órgão ou cidade
   - Quando a busca textual está ativa, a interface prioriza localidade e não depende só do raio

3. **Filtros Avançados** (Modal)
   - Nível de escolaridade
   - Área de atuação
   - Faixa salarial
   - Ordenação por proximidade, salário, vagas ou inscrições

4. **Cards Informativos**
   - Destaque visual do salário
   - Links para edital e órgão quando disponíveis
   - Data limite de inscrições
   - Número de vagas
   - Nível de escolaridade e área
   - Badge de "Últimos dias" quando faltam 7 dias ou menos

5. **Estado de Interface**
   - Skeleton loading para lista e mapa
   - Estado persistido na URL
   - Geolocalização real no navegador

## 🔧 Integração com Backend Python

O frontend está completamente preparado para receber dados de uma API Python. Veja o arquivo `BACKEND_API.md` para:

- Contrato atualizado dos campos exigidos pelo frontend
- Filtros e ordenações esperados
- Exemplos de código Python/FastAPI
- Cálculo de distância com Haversine
- Query geoespacial com PostGIS
- Configuração CORS
- Modelos Pydantic sugeridos

### Quick Start Backend

```python
# Exemplo mínimo de endpoint FastAPI
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class Concurso(BaseModel):
    id: str
    cargo: str
    orgao: str
    cidade: str | None = None
    area: str
    salario: float
    urlEdital: str | None = None
    urlOrgao: str | None = None
    inscricoesAte: str
    dataProva: str
    distancia: float
    latitude: float
    longitude: float
    vagas: int
    nivel: str

@app.get("/api/concursos")
async def listar_concursos(lat: float, lng: float, raio_km: int = 10, q: str | None = None):
    # Sua lógica aqui
    return {"total": 0, "concursos": []}
```

### Estado Atual

- O projeto ainda usa uma base local curada no frontend como protótipo.
- O backend será a fonte de verdade na próxima etapa.
- Alguns campos podem vir como `A consultar` quando o edital oficial não explicitar salário ou vagas.

## 📱 Features Futuras

- [ ] Geolocalização automática do usuário (GPS)
- [ ] Mapa interativo com pins dos concursos
- [ ] Notificações de novos concursos
- [ ] Favoritar concursos
- [ ] Cronograma de estudos
- [ ] Compartilhar concursos
- [ ] Modo escuro
- [ ] PWA (Progressive Web App)
- [ ] Autenticação de usuários
- [ ] Histórico de buscas

## 🎯 Diferencial do Produto

### Problema Resolvido
Candidatos a concursos públicos perdem oportunidades por não saberem de concursos próximos à sua localização.

### Solução
Portal que mostra **apenas concursos relevantes** baseado na localização do usuário, com informações claras e diretas.

### Público-Alvo
- Concurseiros iniciantes
- Pessoas buscando estabilidade
- Profissionais querendo mudar de área
- Qualquer pessoa interessada em concursos públicos

## 📊 Dados Necessários (Backend)

Para popular o banco de dados, você pode usar:

1. **Web Scraping**
   - PCI Concursos
   - Folha Dirigida
   - Qconcursos
   - Sites oficiais de bancas (Cebraspe, FCC, FGV, etc)

2. **APIs Governamentais**
   - Diário Oficial da União (DOU)
   - Portais de transparência

3. **Dados Estruturados**
   ```json
   {
     "id": "real-suzano-1",
     "cargo": "Concurso Publico com 68 vagas",
     "orgao": "Prefeitura de Suzano",
     "cidade": "Suzano, SP",
     "area": "administrativa",
     "salario": 0,
     "urlEdital": "https://...",
     "urlOrgao": "https://...",
     "inscricoesAte": "2026-04-03",
     "dataProva": "2026-04-27",
     "latitude": -23.5428,
     "longitude": -46.3108,
     "vagas": 68,
     "nivel": "medio"
   }
   ```

## 🛠️ Stack Tecnológica

### Frontend
- **React** 18+ com TypeScript
- **Tailwind CSS** v4 para estilização
- **Lucide React** para ícones
- **Vite** como bundler

### Backend Recomendado
- **Python** 3.10+
- **FastAPI** para API REST
- **PostgreSQL** com **PostGIS** para dados geoespaciais
- **SQLAlchemy** como ORM
- **Pydantic** para validação

## 📝 Licença

Este é um projeto de demonstração para portfolio.

## 🤝 Contribuindo

Para melhorias no design ou funcionalidades:

1. Clone o repositório
2. Crie uma branch (`git checkout -b feature/nova-feature`)
3. Commit suas mudanças (`git commit -m 'Adiciona nova feature'`)
4. Push para a branch (`git push origin feature/nova-feature`)
5. Abra um Pull Request

## 👨‍💻 Autor

Desenvolvido com foco em **UX/UI clean** e **integração Python**.

---

**ConcursoLocal** - Encontre oportunidades perto de você 🎯
