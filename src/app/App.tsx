import { useState, useEffect } from 'react';
import { MapPin, Search, SlidersHorizontal, Navigation, ExternalLink, Calendar, Users, GraduationCap, Map as MapIcon, List, X } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, Circle } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Skeleton } from './components/ui/skeleton';
import './map-styles.css';

const DEFAULT_USER_COORDS = {
  latitude: -23.5505,
  longitude: -46.6333,
};

const DEFAULT_LOCATION_LABEL = 'São Paulo, SP';
const URGENCY_THRESHOLD_DAYS = 7;
const DEFAULT_RADIUS_KM = 10;
const MAX_RADIUS_KM = 100;
const RADIUS_STEP_KM = 10;

interface UserCoords {
  latitude: number;
  longitude: number;
}

type SortOption = 'proximidade' | 'salario' | 'vagas' | 'inscricoes';
type ConcursoArea = 'administrativa' | 'educacao' | 'fiscal' | 'juridica' | 'saude' | 'seguranca' | 'tecnologia';

const AREA_OPTIONS: Array<{ value: ConcursoArea; label: string }> = [
  { value: 'administrativa', label: 'Administrativa' },
  { value: 'educacao', label: 'Educação' },
  { value: 'fiscal', label: 'Fiscal' },
  { value: 'juridica', label: 'Jurídica' },
  { value: 'saude', label: 'Saúde' },
  { value: 'seguranca', label: 'Segurança' },
  { value: 'tecnologia', label: 'Tecnologia' },
];

interface FilterState {
  niveis: Array<'fundamental' | 'medio' | 'superior'>;
  areas: ConcursoArea[];
  salarioMin: number;
}

const DEFAULT_FILTERS: FilterState = {
  niveis: ['fundamental', 'medio', 'superior'],
  areas: AREA_OPTIONS.map((area) => area.value),
  salarioMin: 0,
};

const DEFAULT_SORT: SortOption = 'proximidade';

function parseNumberParam(value: string | null, fallback: number) {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function getInitialUrlState() {
  if (typeof window === 'undefined') {
      return {
      raioKm: DEFAULT_RADIUS_KM,
      searchTerm: '',
      viewMode: 'lista' as const,
      sortBy: DEFAULT_SORT,
      filters: DEFAULT_FILTERS,
    };
  }

  const params = new URLSearchParams(window.location.search);
  const niveisParam = params.get('niveis');
  const areasParam = params.get('areas');
  const niveis = (niveisParam ? niveisParam.split(',') : DEFAULT_FILTERS.niveis).filter((nivel) =>
    ['fundamental', 'medio', 'superior'].includes(nivel)
  ) as FilterState['niveis'];
  const areas = (areasParam ? areasParam.split(',') : DEFAULT_FILTERS.areas).filter((area) =>
    AREA_OPTIONS.some((option) => option.value === area)
  ) as FilterState['areas'];
  const viewMode = params.get('view') === 'mapa' ? 'mapa' : 'lista';
  const sortByParam = params.get('sort');
  const sortBy = ['proximidade', 'salario', 'vagas', 'inscricoes'].includes(sortByParam || '')
    ? (sortByParam as SortOption)
    : DEFAULT_SORT;

  return {
    raioKm: parseNumberParam(params.get('raio'), DEFAULT_RADIUS_KM),
    searchTerm: params.get('q') || '',
    viewMode,
    sortBy,
    filters: {
      niveis: niveis.length > 0 ? niveis : DEFAULT_FILTERS.niveis,
      areas: areas.length > 0 ? areas : DEFAULT_FILTERS.areas,
      salarioMin: parseNumberParam(params.get('salarioMin'), 0),
    },
  };
}

function sortConcursos(concursos: Concurso[], sortBy: SortOption) {
  const sorted = [...concursos];

  if (sortBy === 'salario') {
    sorted.sort((first, second) => second.salario - first.salario);
  } else if (sortBy === 'vagas') {
    sorted.sort((first, second) => second.vagas - first.vagas);
  } else if (sortBy === 'inscricoes') {
    sorted.sort(
      (first, second) =>
        new Date(first.inscricoesAte).getTime() - new Date(second.inscricoesAte).getTime()
    );
  } else {
    sorted.sort((first, second) => first.distancia - second.distancia);
  }

  return sorted;
}

function getSortLabel(sortBy: SortOption) {
  if (sortBy === 'salario') {
    return 'Maior salário';
  }

  if (sortBy === 'vagas') {
    return 'Mais vagas';
  }

  if (sortBy === 'inscricoes') {
    return 'Inscrições mais próximas';
  }

  return 'Proximidade';
}

function hasEditalUrl(urlEdital?: string | null) {
  return Boolean(urlEdital && urlEdital.trim().length > 0);
}

function hasOrgaoUrl(urlOrgao?: string | null) {
  return Boolean(urlOrgao && urlOrgao.trim().length > 0);
}

function openEdital(urlEdital: string) {
  window.open(urlEdital, '_blank', 'noopener,noreferrer');
}

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

function calculateDistanceKm(
  latitude1: number,
  longitude1: number,
  latitude2: number,
  longitude2: number
) {
  const earthRadiusKm = 6371;
  const deltaLatitude = toRadians(latitude2 - latitude1);
  const deltaLongitude = toRadians(longitude2 - longitude1);
  const originLatitude = toRadians(latitude1);
  const destinationLatitude = toRadians(latitude2);

  const a =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(originLatitude) *
      Math.cos(destinationLatitude) *
      Math.sin(deltaLongitude / 2) ** 2;

  return earthRadiusKm * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function startOfDay(date: Date) {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function getDaysUntil(dateString: string) {
  const today = startOfDay(new Date());
  const targetDate = startOfDay(new Date(dateString));
  const millisecondsPerDay = 1000 * 60 * 60 * 24;
  return Math.ceil((targetDate.getTime() - today.getTime()) / millisecondsPerDay);
}

function getUrgencyLabel(dateString: string) {
  const daysUntil = getDaysUntil(dateString);

  if (daysUntil < 0 || daysUntil > URGENCY_THRESHOLD_DAYS) {
    return null;
  }

  if (daysUntil === 0) {
    return 'Encerrando hoje';
  }

  if (daysUntil === 1) {
    return 'Encerrando amanhã';
  }

  return `Encerrando em ${daysUntil} dias`;
}

// Fix Leaflet marker icons
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Modal de Detalhes
function ConcursoDetailsModal({ concurso, onClose }: any) {
  const hasDirectEdital = hasEditalUrl(concurso.urlEdital);
  const hasOrgaoLink = hasOrgaoUrl(concurso.urlOrgao);

  const formatSalario = (valor: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(valor);
  };

  const formatData = (dataStr: string) => {
    const data = new Date(dataStr);
    return data.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  const salaryLabel = concurso.salario > 0 ? formatSalario(concurso.salario) : 'A consultar';
  const vagasLabel = concurso.vagas > 0 ? concurso.vagas : 'A consultar';

  const getNivelLabel = (nivel: string) => {
    const labels = {
      fundamental: 'Ensino Fundamental',
      medio: 'Ensino Médio',
      superior: 'Ensino Superior',
    };
    return labels[nivel as keyof typeof labels];
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between rounded-t-3xl">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">{concurso.cargo}</h2>
            <p className="text-sm text-gray-500 mt-0.5">{concurso.orgao}</p>
          </div>
          <button onClick={onClose} className="w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors">
            <X className="w-5 h-5 text-gray-600" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Salário Destaque */}
          <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-2xl p-6 text-center">
            <p className="text-sm text-gray-600 mb-2">Remuneração Mensal</p>
            <p className="text-4xl font-bold text-green-700">{salaryLabel}</p>
          </div>

          {/* Informações Principais */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-gray-50 rounded-xl p-4">
              <div className="flex items-center gap-2 text-gray-600 mb-1">
                <MapPin className="w-4 h-4" />
                <span className="text-xs">Distância</span>
              </div>
              <p className="text-xl font-semibold text-gray-900">{concurso.distancia.toFixed(1)} km</p>
              <p className="text-xs text-gray-500 mt-1">de você</p>
            </div>

            <div className="bg-gray-50 rounded-xl p-4">
              <div className="flex items-center gap-2 text-gray-600 mb-1">
                <Users className="w-4 h-4" />
                <span className="text-xs">Vagas</span>
              </div>
              <p className="text-xl font-semibold text-gray-900">{vagasLabel}</p>
              <p className="text-xs text-gray-500 mt-1">disponíveis</p>
            </div>

            <div className="bg-gray-50 rounded-xl p-4">
              <div className="flex items-center gap-2 text-gray-600 mb-1">
                <Calendar className="w-4 h-4" />
                <span className="text-xs">Inscrições até</span>
              </div>
              <p className="text-sm font-semibold text-gray-900">{formatData(concurso.inscricoesAte)}</p>
            </div>

            <div className="bg-gray-50 rounded-xl p-4">
              <div className="flex items-center gap-2 text-gray-600 mb-1">
                <GraduationCap className="w-4 h-4" />
                <span className="text-xs">Escolaridade</span>
              </div>
              <p className="text-sm font-semibold text-gray-900">{getNivelLabel(concurso.nivel)}</p>
            </div>
          </div>

          {/* Data da Prova */}
          <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <Calendar className="w-5 h-5 text-orange-600 mt-0.5" />
              <div>
                <p className="font-medium text-gray-900">Data da Prova</p>
                <p className="text-sm text-gray-600 mt-1">{formatData(concurso.dataProva)}</p>
              </div>
            </div>
          </div>

          {!hasDirectEdital && (
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
              <p className="font-medium text-gray-900">Edital ainda não vinculado</p>
              <p className="text-sm text-gray-600 mt-1">
                Este card ainda usa dados mock. O botão será habilitado quando a API enviar o link direto do edital.
              </p>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 bg-white border-t border-gray-100 px-6 py-4 flex gap-3">
          <button
            onClick={() => {
              if (concurso.urlEdital) {
                openEdital(concurso.urlEdital);
              }
            }}
            disabled={!hasDirectEdital}
            className={`w-full px-6 py-4 rounded-xl font-semibold transition-colors flex items-center justify-center gap-2 ${
              hasDirectEdital
                ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-500/30'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
          >
            <ExternalLink className="w-5 h-5" />
            {hasDirectEdital ? 'Ver Edital Completo' : 'Edital indisponível'}
          </button>
          {hasOrgaoLink && (
            <button
              onClick={() => openEdital(concurso.urlOrgao)}
              className="px-5 py-4 bg-white border border-blue-100 text-blue-600 rounded-xl font-semibold hover:bg-blue-50 transition-colors"
            >
              Acompanhar órgão
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Card de Concurso Melhorado
function ConcursoCard({ concurso, onClick }: { concurso: any; onClick: () => void }) {
  const urgencyLabel = getUrgencyLabel(concurso.inscricoesAte);
  const hasDirectEdital = hasEditalUrl(concurso.urlEdital);
  const hasOrgaoLink = hasOrgaoUrl(concurso.urlOrgao);
  const areaLabel = AREA_OPTIONS.find((area) => area.value === concurso.area)?.label;

  const formatSalario = (valor: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(valor);
  };

  const formatData = (dataStr: string) => {
    const data = new Date(dataStr);
    return data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  };

  const salaryLabel = concurso.salario > 0 ? formatSalario(concurso.salario) : 'A consultar';
  const vagasLabel = concurso.vagas > 0 ? `${concurso.vagas} vagas` : 'Vagas a consultar';

  return (
    <div
      onClick={onClick}
      className="bg-white rounded-2xl border border-gray-100 p-5 hover:shadow-xl transition-all duration-300 hover:border-blue-200 cursor-pointer group"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-semibold shadow-md">
              <MapPin className="w-4 h-4" />
              {concurso.distancia.toFixed(1)} km
            </span>
            {areaLabel && (
              <span className="inline-flex items-center px-3 py-1.5 bg-slate-100 text-slate-700 rounded-lg text-sm font-medium">
                {areaLabel}
              </span>
            )}
            {urgencyLabel && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 text-amber-800 rounded-lg text-sm font-semibold">
                <span aria-hidden="true">⚠️</span>
                {urgencyLabel}
              </span>
            )}
          </div>
          <h3 className="text-lg font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">
            {concurso.cargo}
          </h3>
          <p className="text-sm text-gray-500 mt-0.5">{concurso.orgao}</p>
          {concurso.cidade && (
            <p className="text-xs text-gray-400 mt-1">{concurso.cidade}</p>
          )}
        </div>
      </div>

      <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl p-3 mb-3">
        <p className="text-xs text-gray-600 mb-0.5">Remuneração</p>
        <p className="text-2xl font-bold text-green-700">{salaryLabel}</p>
      </div>

      <div className="flex items-center justify-between text-sm mb-3">
        <span className="text-gray-600">Inscrições até: {formatData(concurso.inscricoesAte)}</span>
        <span className="text-gray-600">{vagasLabel}</span>
      </div>

      <div className="flex gap-2">
        <button className="flex-1 py-2.5 bg-blue-50 text-blue-600 rounded-lg font-medium hover:bg-blue-100 transition-colors flex items-center justify-center gap-2">
          Ver Detalhes
          <ExternalLink className="w-4 h-4" />
        </button>
        <button
          onClick={(event) => {
            event.stopPropagation();
            if (concurso.urlEdital) {
              openEdital(concurso.urlEdital);
            }
          }}
          disabled={!hasDirectEdital}
          className={`px-4 py-2.5 rounded-lg font-medium transition-colors ${
            hasDirectEdital
              ? 'bg-white border border-blue-100 text-blue-600 hover:bg-blue-50'
              : 'bg-gray-100 border border-gray-100 text-gray-400 cursor-not-allowed'
          }`}
        >
          {hasDirectEdital ? 'Ver Edital' : 'Sem edital'}
        </button>
        {hasOrgaoLink && (
          <button
            onClick={(event) => {
              event.stopPropagation();
              openEdital(concurso.urlOrgao);
            }}
            className="px-4 py-2.5 bg-white border border-blue-100 text-blue-600 rounded-lg font-medium hover:bg-blue-50 transition-colors"
          >
            Órgão
          </button>
        )}
      </div>
    </div>
  );
}

function ResultsSkeleton({ viewMode }: { viewMode: 'lista' | 'mapa' }) {
  if (viewMode === 'mapa') {
    return (
      <div className="mt-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-4">
          <Skeleton className="h-[500px] w-full rounded-2xl bg-blue-100/60" />
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-3">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 space-y-3">
              <Skeleton className="h-8 w-40 rounded-lg bg-blue-100/60" />
              <Skeleton className="h-6 w-56 bg-gray-100" />
              <Skeleton className="h-4 w-40 bg-gray-100" />
            </div>
          </div>
          <Skeleton className="h-20 w-full rounded-xl bg-green-100/60" />
          <div className="flex justify-between gap-4">
            <Skeleton className="h-4 w-36 bg-gray-100" />
            <Skeleton className="h-4 w-20 bg-gray-100" />
          </div>
          <Skeleton className="h-11 w-full rounded-lg bg-blue-100/60" />
        </div>
      ))}
    </div>
  );
}

// Modal de Filtros Avançados
function FilterModal({ onClose, raioKm, onRaioChange, filters, setFilters }: any) {
  const [localFilters, setLocalFilters] = useState(filters);

  const handleApply = () => {
    setFilters(localFilters);
    onClose();
  };

  const handleReset = () => {
    const reset = {
      ...DEFAULT_FILTERS,
      areas: [...DEFAULT_FILTERS.areas],
      niveis: [...DEFAULT_FILTERS.niveis],
    };
    setLocalFilters(reset);
    setFilters(reset);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg max-h-[85vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between rounded-t-3xl z-10">
          <h2 className="text-lg font-semibold text-gray-900">Filtros Avançados</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors">
            <X className="w-5 h-5 text-gray-600" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Raio de busca */}
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-3">
              Raio de busca: <span className="text-blue-600">{raioKm} km</span>
            </label>
            <input
              type="range"
              min="5"
              max={String(MAX_RADIUS_KM)}
              step="5"
              value={raioKm}
              onChange={(e) => onRaioChange(Number(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
            <div className="flex justify-between text-xs text-gray-400 mt-2">
              <span>5 km</span>
              <span>{Math.floor(MAX_RADIUS_KM / 2)} km</span>
              <span>{MAX_RADIUS_KM} km</span>
            </div>
          </div>

          {/* Nível de Escolaridade */}
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-3">
              Nível de Escolaridade
            </label>
            <div className="flex flex-wrap gap-2">
              {[
                { value: 'fundamental', label: 'Fundamental' },
                { value: 'medio', label: 'Médio' },
                { value: 'superior', label: 'Superior' },
              ].map((nivel) => (
                <button
                  key={nivel.value}
                  onClick={() => {
                    const current = localFilters.niveis || [];
                    const newNiveis = current.includes(nivel.value)
                      ? current.filter((n: string) => n !== nivel.value)
                      : [...current, nivel.value];
                    setLocalFilters({ ...localFilters, niveis: newNiveis });
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    (localFilters.niveis || []).includes(nivel.value)
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {nivel.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-900 mb-3">
              Área de Atuação
            </label>
            <div className="flex flex-wrap gap-2">
              {AREA_OPTIONS.map((area) => (
                <button
                  key={area.value}
                  onClick={() => {
                    const current = localFilters.areas || [];
                    const newAreas = current.includes(area.value)
                      ? current.filter((value: ConcursoArea) => value !== area.value)
                      : [...current, area.value];
                    setLocalFilters({ ...localFilters, areas: newAreas });
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    (localFilters.areas || []).includes(area.value)
                      ? 'bg-slate-900 text-white shadow-md'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {area.label}
                </button>
              ))}
            </div>
          </div>

          {/* Salário Mínimo */}
          <div>
            <label className="block text-sm font-medium text-gray-900 mb-3">
              Salário Mínimo: <span className="text-blue-600">
                {new Intl.NumberFormat('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                }).format(localFilters.salarioMin || 0)}
              </span>
            </label>
            <input
              type="range"
              min="0"
              max="30000"
              step="1000"
              value={localFilters.salarioMin || 0}
              onChange={(e) => setLocalFilters({ ...localFilters, salarioMin: Number(e.target.value) })}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
            <div className="flex justify-between text-xs text-gray-400 mt-2">
              <span>R$ 0</span>
              <span>R$ 15.000</span>
              <span>R$ 30.000+</span>
            </div>
          </div>
        </div>

        <div className="sticky bottom-0 bg-white border-t border-gray-100 px-6 py-4 flex gap-3 z-10">
          <button
            onClick={handleReset}
            className="flex-1 px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-900 rounded-xl font-medium transition-colors"
          >
            Limpar
          </button>
          <button
            onClick={handleApply}
            className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors shadow-lg shadow-blue-500/30"
          >
            Aplicar Filtros
          </button>
        </div>
      </div>
    </div>
  );
}

// Componente de Mapa
function MapView({
  concursos,
  raioKm,
  userLocation,
  userCoords,
}: {
  concursos: Concurso[];
  raioKm: number;
  userLocation: string;
  userCoords: UserCoords;
}) {
  const userPosition: [number, number] = [userCoords.latitude, userCoords.longitude];

  const formatSalario = (valor: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      maximumFractionDigits: 0,
    }).format(valor);
  };

  return (
    <div className="w-full h-[500px] rounded-2xl overflow-hidden border border-gray-200 shadow-lg">
      <MapContainer
        key={`${userCoords.latitude}-${userCoords.longitude}`}
        center={userPosition}
        zoom={11}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Círculo de Raio */}
        <Circle
          center={userPosition}
          radius={raioKm * 1000}
          pathOptions={{
            color: '#2563eb',
            fillColor: '#3b82f6',
            fillOpacity: 0.1,
            weight: 2,
          }}
        />

        {/* Marcador do Usuário */}
        <Marker position={userPosition}>
          <Popup>
            <div className="text-center p-2">
              <div className="w-3 h-3 bg-blue-600 rounded-full mx-auto mb-2"></div>
              <p className="font-semibold text-gray-900">Você está aqui</p>
              <p className="text-xs text-gray-600">{userLocation}</p>
            </div>
          </Popup>
        </Marker>

        {/* Marcadores dos Concursos */}
        {concursos.map((concurso: any) => (
          <Marker key={concurso.id} position={[concurso.latitude, concurso.longitude]}>
            <Popup>
              <div className="p-3 min-w-[250px]">
                <div className="mb-2">
                  <span className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs font-medium">
                    <MapPin className="w-3 h-3" />
                    {concurso.distancia.toFixed(1)} km
                  </span>
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">{concurso.cargo}</h3>
                <p className="text-sm text-gray-600 mb-3">{concurso.orgao}</p>
                {concurso.cidade && (
                  <p className="text-xs text-gray-500 mb-3">{concurso.cidade}</p>
                )}
                <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg p-2 text-center">
                  <p className="text-xs text-gray-600">Salário</p>
                  <p className="text-lg font-bold text-green-700">{formatSalario(concurso.salario)}</p>
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

interface Concurso {
  id: string;
  cargo: string;
  orgao: string;
  cidade?: string;
  area: ConcursoArea;
  salario: number;
  urlEdital?: string;
  urlOrgao?: string;
  inscricoesAte: string;
  dataProva: string;
  distancia: number;
  latitude: number;
  longitude: number;
  vagas: number;
  nivel: 'fundamental' | 'medio' | 'superior';
}

const mockConcursos: Omit<Concurso, 'distancia'>[] = [
  {
    id: 'real-suzano-1',
    cargo: 'Concurso Publico com 68 vagas',
    orgao: 'Prefeitura de Suzano',
    cidade: 'Suzano, SP',
    area: 'administrativa',
    salario: 0,
    urlEdital: 'https://suzano.sp.gov.br/prefeitura-de-suzano-realiza-concursos-publicos-para-68-vagas/',
    urlOrgao: 'https://suzano.sp.gov.br/concursos-publicos',
    inscricoesAte: '2026-04-03',
    dataProva: '2026-04-27',
    latitude: -23.5428,
    longitude: -46.3108,
    vagas: 68,
    nivel: 'medio',
  },
  {
    id: 'real-usp-1',
    cargo: 'Professor Doutor - Fisica de Plasmas e Fusao Termonuclear',
    orgao: 'USP - Instituto de Fisica',
    cidade: 'Sao Paulo, SP',
    area: 'educacao',
    salario: 0,
    urlEdital: 'https://portal.if.usp.br/ataac/pt-br/node/8008',
    urlOrgao: 'https://portal.if.usp.br/ataac/pt-br',
    inscricoesAte: '2026-04-14',
    dataProva: '2026-05-05',
    latitude: -23.5614,
    longitude: -46.7308,
    vagas: 1,
    nivel: 'superior',
  },
  {
    id: 'real-unicamp-1',
    cargo: 'Professor Titular - Ciencias Farmaceuticas',
    orgao: 'Unicamp - FCF',
    cidade: 'Campinas, SP',
    area: 'educacao',
    salario: 0,
    urlEdital: 'https://www.fcf.unicamp.br/publicado-edital-concurso-publico-para-professor-titular-nivel-ms-6/',
    urlOrgao: 'https://www.fcf.unicamp.br/concursos/',
    inscricoesAte: '2026-02-23',
    dataProva: '2026-03-20',
    latitude: -22.8184,
    longitude: -47.0647,
    vagas: 0,
    nivel: 'superior',
  },
  {
    id: 'real-fapesp-1',
    cargo: 'Analista Administrativo',
    orgao: 'FAPESP',
    cidade: 'Sao Paulo, SP',
    area: 'administrativa',
    salario: 6613.69,
    urlEdital: 'https://www.agenciasp.sp.gov.br/fapesp-abre-concurso-para-analista-administrativo-e-analista-de-sistemas/',
    urlOrgao: 'https://fapesp.br/',
    inscricoesAte: '2026-02-25',
    dataProva: '2026-03-22',
    latitude: -23.5613,
    longitude: -46.6696,
    vagas: 11,
    nivel: 'superior',
  },
  {
    id: 'real-fapesp-2',
    cargo: 'Analista de Sistemas',
    orgao: 'FAPESP',
    cidade: 'Sao Paulo, SP',
    area: 'tecnologia',
    salario: 10571.65,
    urlEdital: 'https://www.agenciasp.sp.gov.br/fapesp-abre-concurso-para-analista-administrativo-e-analista-de-sistemas/',
    urlOrgao: 'https://fapesp.br/',
    inscricoesAte: '2026-02-25',
    dataProva: '2026-03-22',
    latitude: -23.5613,
    longitude: -46.6696,
    vagas: 2,
    nivel: 'superior',
  },
  {
    id: 'real-artesp-1',
    cargo: 'Cargos de niveis medio e superior',
    orgao: 'ARTESP',
    cidade: 'Sao Paulo, SP',
    area: 'fiscal',
    salario: 3944.00,
    urlEdital: 'https://www.agenciasp.sp.gov.br/artesp-abre-concurso-publico/',
    urlOrgao: 'https://www.artesp.sp.gov.br/',
    inscricoesAte: '2025-12-12',
    dataProva: '2026-01-25',
    latitude: -23.5505,
    longitude: -46.6333,
    vagas: 142,
    nivel: 'medio',
  },
  {
    id: 'real-saude-1',
    cargo: 'Medico I - Medicina Intensiva',
    orgao: 'Hospital Geral de Sao Mateus',
    cidade: 'Sao Paulo, SP',
    area: 'saude',
    salario: 0,
    urlEdital: 'https://saude.sp.gov.br/coordenadoria-de-recursos-humanos/homepage/acesso-rapido/concurso-publico-e-processo-seletivo/candidato/concurso-publico-e-processo-seletivo-simplificado',
    urlOrgao: 'https://saude.sp.gov.br/',
    inscricoesAte: '2025-08-01',
    dataProva: '2025-09-01',
    latitude: -23.6097,
    longitude: -46.4871,
    vagas: 5,
    nivel: 'superior',
  },
];

export default function App() {

  const initialUrlState = getInitialUrlState();
  const [concursos] = useState(mockConcursos);
  const [filteredConcursos, setFilteredConcursos] = useState<Concurso[]>([]);
  const [raioKm, setRaioKm] = useState(initialUrlState.raioKm);
  const [searchTerm, setSearchTerm] = useState(initialUrlState.searchTerm);
  const [userLocation, setUserLocation] = useState(DEFAULT_LOCATION_LABEL);
  const [userCoords, setUserCoords] = useState<UserCoords>(DEFAULT_USER_COORDS);
  const [locationStatus, setLocationStatus] = useState<'loading' | 'granted' | 'fallback'>('loading');
  const [locationMessage, setLocationMessage] = useState('Buscando sua localização atual...');
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState<'lista' | 'mapa'>(initialUrlState.viewMode);
  const [sortBy, setSortBy] = useState<SortOption>(initialUrlState.sortBy);
  const [isLoadingResults, setIsLoadingResults] = useState(true);
  const [selectedConcurso, setSelectedConcurso] = useState<Concurso | null>(null);
  const [filters, setFilters] = useState<FilterState>(initialUrlState.filters);

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setLocationStatus('fallback');
      setLocationMessage('Geolocalização não disponível. Exibindo resultados a partir de São Paulo, SP.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextCoords = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };

        setUserCoords(nextCoords);
        setUserLocation('sua localização atual');
        setLocationStatus('granted');
        setLocationMessage('Resultados atualizados com base na sua localização real.');
      },
      () => {
        setLocationStatus('fallback');
        setLocationMessage('Não foi possível acessar sua localização. Exibindo resultados a partir de São Paulo, SP.');
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 5 * 60 * 1000,
      }
    );
  }, []);

  useEffect(() => {
    setIsLoadingResults(true);

    let nextFiltered = concursos
      .map((concurso) => ({
        ...concurso,
        distancia: calculateDistanceKm(
          userCoords.latitude,
          userCoords.longitude,
          concurso.latitude,
          concurso.longitude
        ),
      }));

    // Filtro de busca
    if (searchTerm) {
      nextFiltered = nextFiltered.filter(
        (c) =>
          c.cargo.toLowerCase().includes(searchTerm.toLowerCase()) ||
          c.orgao.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (c.cidade || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
          AREA_OPTIONS.find((area) => area.value === c.area)?.label.toLowerCase().includes(searchTerm.toLowerCase())
      );
    } else {
      nextFiltered = nextFiltered.filter((concurso) => concurso.distancia <= raioKm);
    }

    // Filtro de nível
    if (filters.niveis.length > 0) {
      nextFiltered = nextFiltered.filter((c) => filters.niveis.includes(c.nivel));
    }

    if (filters.areas.length > 0) {
      nextFiltered = nextFiltered.filter((c) => filters.areas.includes(c.area));
    }

    // Filtro de salário
    if (filters.salarioMin > 0) {
      nextFiltered = nextFiltered.filter((c) => c.salario >= filters.salarioMin);
    }

    const sorted = sortConcursos(nextFiltered, sortBy);
    const timeoutId = window.setTimeout(() => {
      setFilteredConcursos(sorted);
      setIsLoadingResults(false);
    }, 250);

    return () => window.clearTimeout(timeoutId);
  }, [concursos, raioKm, searchTerm, filters, userCoords, sortBy]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const params = new URLSearchParams();

    if (searchTerm) {
      params.set('q', searchTerm);
    }

    if (raioKm !== DEFAULT_RADIUS_KM) {
      params.set('raio', String(raioKm));
    }

    if (filters.salarioMin > 0) {
      params.set('salarioMin', String(filters.salarioMin));
    }

    if (filters.niveis.length !== DEFAULT_FILTERS.niveis.length) {
      params.set('niveis', filters.niveis.join(','));
    }

    if (filters.areas.length !== DEFAULT_FILTERS.areas.length) {
      params.set('areas', filters.areas.join(','));
    }

    if (sortBy !== DEFAULT_SORT) {
      params.set('sort', sortBy);
    }

    if (viewMode !== 'lista') {
      params.set('view', viewMode);
    }

    const nextSearch = params.toString();
    const nextUrl = nextSearch ? `${window.location.pathname}?${nextSearch}` : window.location.pathname;
    window.history.replaceState({}, '', nextUrl);
  }, [filters, raioKm, searchTerm, sortBy, viewMode]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-50 backdrop-blur-sm bg-white/80">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-blue-700 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/30">
                <MapPin className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">ConcursoLocal</h1>
                <div className="flex items-center gap-1.5 text-xs">
                  <div
                    className={`w-2 h-2 rounded-full ${
                      locationStatus === 'granted' ? 'bg-green-500 animate-pulse' : 'bg-amber-500'
                    }`}
                  ></div>
                  <Navigation className="w-3 h-3 text-gray-500" />
                  <span className="text-gray-600 font-medium">Mostrando vagas em {userLocation}</span>
                </div>
              </div>
            </div>
            <button
              onClick={() => setShowFilters(true)}
              className="p-2.5 rounded-xl bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              <SlidersHorizontal className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-4">
          <div
            className={`rounded-xl px-4 py-3 text-sm ${
              locationStatus === 'granted'
                ? 'bg-green-50 text-green-800'
                : locationStatus === 'loading'
                  ? 'bg-blue-50 text-blue-800'
                  : 'bg-amber-50 text-amber-800'
            }`}
          >
            {locationMessage} Os resultados ainda estão em modo demonstração local até a API real entrar.
          </div>

          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Buscar cargo, órgão ou cidade..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border-0 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <p className="text-xs text-gray-500">
            Buscando por cidade ou localidade, mostramos os concursos encontrados mesmo fora do raio selecionado.
          </p>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-600">Raio de busca</span>
              <span className="text-sm font-semibold text-blue-600">{raioKm} km</span>
            </div>
            <input
              type="range"
              min="5"
              max={String(MAX_RADIUS_KM)}
              step="5"
              value={raioKm}
              onChange={(e) => setRaioKm(Number(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
            />
            <div className="flex justify-between text-xs text-gray-400">
              <span>5 km</span>
              <span>{MAX_RADIUS_KM} km</span>
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <p className="text-sm text-gray-600">
              <span className="font-semibold text-gray-900">{filteredConcursos.length}</span>{' '}
              {filteredConcursos.length === 1 ? 'concurso encontrado' : 'concursos encontrados'}
            </p>
            {!isLoadingResults && filteredConcursos.length > 0 && (
              <span className="text-xs text-gray-400 hidden sm:block">
                • Ordenado por {getSortLabel(sortBy).toLowerCase()}
              </span>
            )}
          </div>

          {/* Botões de alternância Lista/Mapa */}
          <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-xl">
            <button
              onClick={() => setViewMode('lista')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
                viewMode === 'lista'
                  ? 'bg-white text-gray-900 shadow-md'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <List className="w-4 h-4" />
              Lista
            </button>
            <button
              onClick={() => setViewMode('mapa')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
                viewMode === 'mapa'
                  ? 'bg-white text-gray-900 shadow-md'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <MapIcon className="w-4 h-4" />
              Mapa
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-gray-500">
            O estado atual fica salvo na URL para compartilhar a mesma busca.
          </p>
          <div className="flex items-center gap-3">
            <label htmlFor="sort-by" className="text-sm font-medium text-gray-700">
              Ordenar por
            </label>
            <select
              id="sort-by"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SortOption)}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-900 outline-none transition focus:border-blue-400"
            >
              <option value="proximidade">Proximidade</option>
              <option value="salario">Maior salário</option>
              <option value="vagas">Mais vagas</option>
              <option value="inscricoes">Inscrições mais próximas</option>
            </select>
          </div>
        </div>

        {/* Vista de Mapa */}
        {isLoadingResults ? (
          <ResultsSkeleton viewMode={viewMode} />
        ) : viewMode === 'mapa' ? (
          <div className="mt-4">
            {filteredConcursos.length > 0 ? (
              <MapView
                concursos={filteredConcursos}
                raioKm={raioKm}
                userLocation={userLocation}
                userCoords={userCoords}
              />
            ) : (
              <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <MapIcon className="w-8 h-8 text-gray-400" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  Nenhum concurso no mapa
                </h3>
                <p className="text-sm text-gray-500 mb-4">
                  Não encontramos concursos em um raio de {raioKm}km
                </p>
                <button
                  onClick={() => setRaioKm(Math.min(MAX_RADIUS_KM, raioKm + RADIUS_STEP_KM))}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors"
                >
                  Aumentar para {Math.min(MAX_RADIUS_KM, raioKm + RADIUS_STEP_KM)} km
                </button>
              </div>
            )}
          </div>
        ) : null}

        {/* Vista de Lista */}
        {!isLoadingResults && viewMode === 'lista' && (
          <div className="mt-4 space-y-3">
            {filteredConcursos.map((concurso) => (
              <ConcursoCard
                key={concurso.id}
                concurso={concurso}
                onClick={() => setSelectedConcurso(concurso)}
              />
            ))}

            {filteredConcursos.length === 0 && (
              <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
                <div className="w-20 h-20 bg-gradient-to-br from-gray-100 to-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                  <MapPin className="w-10 h-10 text-gray-400" />
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">
                  Nenhum concurso encontrado
                </h3>
                <p className="text-sm text-gray-500 mb-6 max-w-md mx-auto">
                  {raioKm < MAX_RADIUS_KM
                    ? `Não encontramos concursos em um raio de ${raioKm}km. Que tal aumentar a área de busca?`
                    : 'Não encontramos concursos que correspondam aos seus filtros. Tente ajustar os critérios de busca.'}
                </p>
                {raioKm < MAX_RADIUS_KM && (
                  <button
                    onClick={() => setRaioKm(Math.min(MAX_RADIUS_KM, raioKm + RADIUS_STEP_KM))}
                    className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold transition-colors shadow-lg shadow-blue-500/30 inline-flex items-center gap-2"
                  >
                    <MapPin className="w-5 h-5" />
                    Aumentar para {Math.min(MAX_RADIUS_KM, raioKm + RADIUS_STEP_KM)} km
                  </button>
                )}
                {raioKm >= MAX_RADIUS_KM && (
                  <button
                    onClick={() => {
                      setFilters({
                        ...DEFAULT_FILTERS,
                        areas: [...DEFAULT_FILTERS.areas],
                        niveis: [...DEFAULT_FILTERS.niveis],
                      });
                      setSearchTerm('');
                    }}
                    className="px-8 py-3 bg-gray-100 hover:bg-gray-200 text-gray-900 rounded-xl font-semibold transition-colors inline-flex items-center gap-2"
                  >
                    Limpar todos os filtros
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modais */}
      {showFilters && (
        <FilterModal
          onClose={() => setShowFilters(false)}
          raioKm={raioKm}
          onRaioChange={setRaioKm}
          filters={filters}
          setFilters={setFilters}
        />
      )}

      {selectedConcurso && (
        <ConcursoDetailsModal
          concurso={selectedConcurso}
          onClose={() => setSelectedConcurso(null)}
        />
      )}
    </div>
  );
}
