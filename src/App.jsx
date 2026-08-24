import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer 
} from 'recharts';
import { 
  Activity, Wind, MapPin, WifiOff, RefreshCw, BarChart3, Radio, ShieldAlert, 
  BrainCircuit, Info, Thermometer, Droplets, Gauge, Calendar, Send, Download
} from 'lucide-react';

const API_URL = 'https://apiuso-production.up.railway.app';
const TELEGRAM_BOT_USERNAME = "OreoSolitaBot"; 

const PARQUES = [
  { id: 'bf9b2ec293a9f9b528lkdl', name: 'Cara Sucia', status: 'online' },
  { id: 'bfbb9424274a58f7c805lh', name: 'Nahuizalco', status: 'offline' },
  { id: 'bfc04053ebf458efd9dil7', name: 'Juayúa', status: 'offline' },
];

const METRICAS_DISPONIBLES = [
  { key: 'temp_current', name: 'Temperatura', unit: '°C', color: '#3b82f6' },
  { key: 'humidity_value', name: 'Humedad', unit: '%', color: '#06b6d4' },
  { key: 'co2_value', name: 'Dióxido de Carbono', unit: 'ppm', color: '#10b981' },
  { key: 'pm25_value', name: 'Material Particulado PM2.5', unit: 'μg/m³', color: '#f43f5e' },
  { key: 'pm10', name: 'Material Particulado PM10', unit: 'μg/m³', color: '#6366f1' }
];

const SENSOR_META = {
  temp_current: { name: 'Temperatura', unit: '°C', icon: Thermometer, color: 'text-amber-400 bg-amber-400/10 border-amber-500/30' },
  humidity_value: { name: 'Humedad', unit: '%', icon: Droplets, color: 'text-cyan-400 bg-cyan-400/10 border-cyan-500/30' },
  co2_value: { name: 'Dióxido de Carbono', unit: 'ppm', icon: Gauge, color: 'text-emerald-400 bg-emerald-400/10 border-emerald-500/30' },
  pm25_value: { name: 'Material Particulado PM2.5', unit: 'μg/m³', icon: Wind, color: 'text-rose-400 bg-rose-400/10 border-rose-500/30' },
  pm10: { name: 'Material Particulado PM10', unit: 'μg/m³', icon: Wind, color: 'text-indigo-400 bg-indigo-400/10 border-indigo-500/30' },
  air_quality_index: { name: 'Calidad del Aire (ICCA)', unit: '', icon: Activity, color: 'text-blue-500 bg-blue-500/10 border-blue-500/30' }
};

// Función corregida con el ajuste exacto de -6 horas para El Salvador
const formatearFechaElSalvador = (fechaStr) => {
  if (!fechaStr) return '';
  try {
    const partes = fechaStr.match(/(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2}):(\d{2})/);
    if (partes) {
      const [, year, month, day, hour, minute, second] = partes;
      const fechaUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
      fechaUtc.setHours(fechaUtc.getHours() - 6);
      
      return fechaUtc.toLocaleString('es-SV', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      });
    }
    return fechaStr;
  } catch (e) {
    return fechaStr;
  }
};

const clasificarCalidadAire = (pm25, pm10, co2) => {
  if (pm25 === null || pm25 === undefined || pm10 === null || pm10 === undefined || co2 === null || co2 === undefined) {
    return "Desconocido";
  }
  const nPm25 = Number(pm25);
  const nPm10 = Number(pm10);
  const nCo2 = Number(co2);

  if (nPm25 > 65 || nPm10 > 150 || nCo2 > 1000) return "Crítico";
  if (nPm25 <= 15 && nPm10 <= 45 && nCo2 <= 600) return "Óptimo";
  return "Moderado";
};

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('realtime');
  
  const [selectedDevice, setSelectedDevice] = useState(PARQUES[0]);
  const [realtimeData, setRealtimeData] = useState(null);
  const [loadingRealtime, setLoadingRealtime] = useState(false);
  const [latestPrediction, setLatestPrediction] = useState(null);

  const [historyData, setHistoryData] = useState({});
  const [rawHistoryData, setRawHistoryData] = useState({});
  const [selectedHistoryDevice, setSelectedHistoryDevice] = useState('Cara Sucia');
  
  const [metricaPrincipal, setMetricaPrincipal] = useState('temp_current');
  const [metricaSecundaria, setMetricaSecundaria] = useState('pm25_value');

  const todayStr = new Date().toISOString().split('T')[0];
  const pastStr = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  
  const [startDate, setStartDate] = useState(pastStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const fetchRealtime = async () => {
    if (selectedDevice.status === 'offline') {
      setRealtimeData(null);
      setLatestPrediction(null);
      return;
    }
    setLoadingRealtime(true);
    try {
      const [resDirect, resLogs] = await Promise.all([
        axios.get(`${API_URL}/api/sensors/live-direct?device_id=${selectedDevice.id}`),
        axios.get(`${API_URL}/api/historial`)
      ]);
      
      if (resDirect.data && resDirect.data.data) {
        const rawSensors = resDirect.data.data;
        const pm25Obj = rawSensors.find(i => i.code === 'pm25_value');
        const pm10Obj = rawSensors.find(i => i.code === 'pm10');
        const co2Obj = rawSensors.find(i => i.code === 'co2_value');

        const iccaCalculado = clasificarCalidadAire(
          pm25Obj ? pm25Obj.value : null,
          pm10Obj ? pm10Obj.value : null,
          co2Obj ? co2Obj.value : null
        );

        const formattedSensors = rawSensors.map(item => ({
          code: item.code,
          meta: SENSOR_META[item.code] || { name: item.code, unit: '', icon: Activity, color: 'text-slate-400 bg-slate-800 border-slate-700' },
          value: item.code === 'air_quality_index' ? iccaCalculado : item.value
        }));

        setRealtimeData({ sensors: formattedSensors });
      } else {
        setRealtimeData(null);
      }

      if (resLogs.data && resLogs.data.length > 0) {
        setLatestPrediction(resLogs.data[0]);
      }

    } catch (error) {
      console.error("Error obteniendo datos en tiempo real", error);
      setRealtimeData(null);
    }
    setLoadingRealtime(false);
  };

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await axios.get(`${API_URL}/api/metrics/all?limit=5000`);
      if (res.data && res.data.success) {
        setRawHistoryData(res.data.data);
        aplicarFiltroFechas(res.data.data, startDate, endDate);
      }
    } catch (error) {
      console.error("Error obteniendo el historial", error);
    }
    setLoadingHistory(false);
  };

  const aplicarFiltroFechas = (datosOriginales, inicio, fin) => {
    const filtrado = {};
    Object.keys(datosOriginales).forEach(parque => {
      const registros = datosOriginales[parque] || [];
      filtrado[parque] = registros.filter(item => {
        const fechaItem = item.recorded_at.split(' ')[0];
        return fechaItem >= inicio && fechaItem <= fin;
      });
    });
    setHistoryData(filtrado);
  };

  const handleFiltrarClick = () => {
    if (Object.keys(rawHistoryData).length > 0) {
      aplicarFiltroFechas(rawHistoryData, startDate, endDate);
    } else {
      fetchHistory();
    }
  };

  const descargarCSV = () => {
    const datosActuales = historyData[selectedHistoryDevice] || [];
    if (datosActuales.length === 0) {
      alert("No hay datos en el rango seleccionado para exportar.");
      return;
    }

    const cabeceras = ["Fecha/Hora (El Salvador)", "Temperatura (°C)", "Humedad (%)", "CO2 (ppm)", "PM2.5 (ug/m3)", "PM10 (ug/m3)", "Calidad Aire (ICCA)"];
    const filas = datosActuales.map(d => [
      formatearFechaElSalvador(d.recorded_at),
      d.temp_current ?? '',
      d.humidity_value ?? '',
      d.co2_value ?? '',
      d.pm25_value ?? '',
      d.pm10 ?? '',
      d.air_quality_index ?? ''
    ]);

    let contenidoCSV = "data:text/csv;charset=utf-8," + [cabeceras.join(","), ...filas.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(contenidoCSV);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `reporte_ecosentinel_${selectedHistoryDevice.replace(/\s+/g, '_')}_${startDate}_a_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  useEffect(() => {
    if (activeTab === 'realtime') fetchRealtime();
    if (activeTab === 'history') fetchHistory();
  }, [activeTab, selectedDevice]);

  const getObjMetrica = (key) => METRICAS_DISPONIBLES.find(m => m.key === key) || METRICAS_DISPONIBLES[0];

  const getPredictionCardStyle = (category) => {
    if (category === 'Óptimo') return { wrapper: 'bg-emerald-950/40 border-emerald-500/50 shadow-lg text-white', badge: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/50', accent: 'text-emerald-400' };
    if (category === 'Moderado') return { wrapper: 'bg-amber-950/40 border-amber-500/50 shadow-lg text-white', badge: 'bg-amber-500/20 text-amber-400 border-amber-500/50', accent: 'text-amber-400' };
    if (category === 'Crítico') return { wrapper: 'bg-rose-950/40 border-rose-500/50 shadow-lg text-white', badge: 'bg-rose-500/20 text-rose-400 border-rose-500/50', accent: 'text-rose-400' };
    return { wrapper: 'bg-slate-900 border-slate-700 shadow-xl text-white', badge: 'bg-slate-800 text-slate-400 border-slate-700', accent: 'text-blue-400' };
  };

  return (
    <div className="min-h-screen bg-slate-950 font-sans text-slate-300 text-base">
      
      {/* HEADER PRINCIPAL */}
      <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-20 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-tr from-blue-500 to-indigo-500 rounded-2xl shadow-md text-white">
              <Wind size={26} />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">EcoSentinel</h1>
              <p className="text-xs sm:text-sm font-semibold text-slate-400">Sistema de Monitoreo Ambiental Predictivo</p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs sm:text-sm font-bold bg-emerald-950 text-emerald-400 border border-emerald-800 shadow-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Red de Monitoreo Activa
            </span>
          </div>
        </div>

        {/* NAVEGACIÓN POR PESTAÑAS */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex overflow-x-auto gap-2 border-t border-slate-800 scrollbar-hide">
          {[
            { id: 'realtime', label: 'Tiempo Real & Pronóstico', icon: Radio },
            { id: 'history', label: 'Tendencias Históricas', icon: BarChart3 },
            { id: 'telegram', label: 'Asistente IA en Telegram', icon: Send }
          ].map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-4 px-4 sm:px-6 flex items-center gap-2.5 font-bold text-sm sm:text-base whitespace-nowrap border-b-2 transition-all duration-200 ${
                  isActive ? 'border-blue-500 text-blue-400 bg-blue-500/10' : 'border-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'
                }`}
              >
                <Icon size={20} className={isActive ? 'text-blue-400' : 'text-slate-500'} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        
        {/* PESTAÑA 1: TIEMPO REAL */}
        {activeTab === 'realtime' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {PARQUES.map(parque => {
                const isSelected = selectedDevice.id === parque.id;
                const isOnline = parque.status === 'online';
                return (
                  <button
                    key={parque.id}
                    onClick={() => setSelectedDevice(parque)}
                    className={`relative p-6 rounded-2xl border transition-all duration-200 text-left flex items-center justify-between ${
                      isSelected ? 'bg-slate-800 border-blue-500 shadow-lg shadow-blue-900/20 ring-1 ring-blue-500/50' : 'bg-slate-900 border-slate-800 hover:bg-slate-800/80 hover:border-slate-700 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`p-3.5 rounded-xl ${isSelected ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400'}`}>
                        <MapPin size={24} />
                      </div>
                      <div>
                        <h3 className="font-bold text-white text-lg sm:text-xl">{parque.name}</h3>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium">Estación de Monitoreo</p>
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                      isOnline ? 'bg-emerald-950 text-emerald-400 border-emerald-800/50' : 'bg-rose-950 text-rose-400 border-rose-800/50'
                    }`}>
                      <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                      {isOnline ? 'En Línea' : 'Offline'}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedDevice.status === 'online' && latestPrediction && (() => {
              const predStyle = getPredictionCardStyle(latestPrediction.prediccion_icca);
              return (
                <div className={`p-6 sm:p-8 rounded-3xl border ${predStyle.wrapper} relative overflow-hidden transition-all duration-300`}>
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6 mb-6">
                    <div className="flex items-center gap-3">
                      <div className="p-3.5 bg-black/20 rounded-2xl backdrop-blur-md border border-white/5">
                        <BrainCircuit size={30} className={predStyle.accent} />
                      </div>
                      <div>
                        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">Pronóstico para la Siguiente Hora</h2>
                        <p className="text-xs sm:text-sm text-white/60">Calculado por nuestra Inteligencia Artificial</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold border backdrop-blur-md ${predStyle.badge}`}>● Pronóstico Activo</span>
                      <span className="text-xs sm:text-sm text-white/60 font-mono bg-black/20 px-3.5 py-1.5 rounded-full border border-white/5">
                        {formatearFechaElSalvador(latestPrediction.recorded_at)}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
                    <div className="bg-black/20 backdrop-blur-md p-6 rounded-2xl border border-white/5">
                      <span className="text-xs sm:text-sm text-white/60 font-semibold">Estado Proyectado del Aire</span>
                      <div className={`text-3xl sm:text-4xl font-black mt-2 ${predStyle.accent}`}>{latestPrediction.prediccion_icca}</div>
                    </div>
                    <div className="bg-black/20 backdrop-blur-md p-6 rounded-2xl border border-white/5">
                      <span className="text-xs sm:text-sm text-white/60 font-semibold">Estimación de PM2.5</span>
                      <div className="text-3xl sm:text-4xl font-black mt-2 text-white">{latestPrediction.valor_predicho_pm25?.toFixed(2)} <span className="text-base font-normal text-white/50">μg/m³</span></div>
                    </div>
                    <div className="bg-black/20 backdrop-blur-md p-6 rounded-2xl border border-white/5 flex items-start gap-3.5">
                      <Info size={24} className={`${predStyle.accent} shrink-0 mt-0.5`} />
                      <p className="text-xs sm:text-sm leading-relaxed text-white/80">
                        <strong>Según nuestra Inteligencia Artificial:</strong> El aire se mantendrá en nivel <strong>{latestPrediction.prediccion_icca}</strong> evaluando las variaciones proyectadas de material particulado y condiciones atmosféricas.
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="bg-slate-900 rounded-3xl shadow-sm border border-slate-800 p-6 sm:p-8 min-h-[350px]">
              <div className="flex justify-between items-center mb-8 pb-4 border-b border-slate-800">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-white">Lecturas en Tiempo Real: {selectedDevice.name}</h2>
                  <p className="text-xs sm:text-sm text-slate-500">Métricas capturadas por los sensores ambientales</p>
                </div>
                <button 
                  onClick={fetchRealtime} 
                  disabled={loadingRealtime}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold text-xs sm:text-sm transition-all active:scale-95 disabled:opacity-50 border border-slate-700"
                >
                  <RefreshCw size={18} className={loadingRealtime ? 'animate-spin' : ''} />
                  {loadingRealtime ? 'Actualizando...' : 'Refrescar'}
                </button>
              </div>

              {selectedDevice.status === 'offline' ? (
                <div className="flex flex-col items-center justify-center text-slate-500 py-16">
                  <div className="p-5 bg-slate-800/50 rounded-full mb-4 border border-slate-700"><WifiOff size={48} className="text-slate-600" /></div>
                  <h3 className="text-xl font-bold text-slate-400 mb-1">Estación Fuera de Línea</h3>
                  <p className="text-sm text-slate-600 max-w-sm text-center">La estación ubicada en {selectedDevice.name} no se encuentra enviando señales en este momento.</p>
                </div>
              ) : loadingRealtime ? (
                <div className="flex items-center justify-center text-slate-500 py-16"><p className="text-base font-semibold animate-pulse">Consultando sensores en tiempo real...</p></div>
              ) : realtimeData?.sensors ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {realtimeData.sensors.map((sensor, idx) => {
                    const Meta = sensor.meta;
                    const Icon = Meta.icon;
                    return (
                      <div key={idx} className="p-6 rounded-2xl bg-slate-800/50 border border-slate-700/50 hover:border-slate-600 hover:bg-slate-800 transition-all duration-200 flex items-center justify-between">
                        <div className="space-y-1">
                          <span className="text-xs sm:text-sm font-bold text-slate-400 tracking-wide uppercase">{Meta.name}</span>
                          <div className="text-3xl sm:text-4xl font-black text-white">
                            {typeof sensor.value === 'boolean' ? (sensor.value ? 'Sí' : 'No') : sensor.value}{' '}
                            <span className="text-sm font-bold text-slate-500">{Meta.unit}</span>
                          </div>
                        </div>
                        <div className={`p-4 rounded-2xl border ${Meta.color}`}><Icon size={26} /></div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-rose-500 py-12">
                  <ShieldAlert size={48} className="mb-2" />
                  <p className="text-base font-semibold">No se pudo obtener la lectura actual de la estación.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PESTAÑA 2: GRÁFICAS HISTÓRICAS DINÁMICAS & EXPORTACIÓN CSV */}
        {activeTab === 'history' && (
          <div className="space-y-6">
            <div className="bg-slate-900 rounded-3xl shadow-sm border border-slate-800 p-6 sm:p-8">
              
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8 pb-6 border-b border-slate-800">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-white">Tendencias Históricas Avanzadas</h2>
                  <p className="text-xs sm:text-sm text-slate-500">Hora local (El Salvador) integrada para análisis preciso</p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Estación:</label>
                    <select 
                      className="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                      value={selectedHistoryDevice}
                      onChange={(e) => setSelectedHistoryDevice(e.target.value)}
                    >
                      <option value="Cara Sucia">Cara Sucia</option>
                      <option value="Nahuizalco">Nahuizalco</option>
                      <option value="Juayúa">Juayúa</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Desde:</label>
                    <input 
                      type="date" 
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500 [color-scheme:dark]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">Hasta:</label>
                    <input 
                      type="date" 
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500 [color-scheme:dark]"
                    />
                  </div>

                  <div className="self-end flex gap-2">
                    <button 
                      onClick={handleFiltrarClick}
                      disabled={loadingHistory}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs sm:text-sm transition-all shadow-md shadow-blue-900/50 active:scale-95 disabled:opacity-50"
                    >
                      <Calendar size={18} />
                      {loadingHistory ? 'Cargando...' : 'Filtrar'}
                    </button>

                    <button 
                      onClick={descargarCSV}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs sm:text-sm transition-all shadow-md shadow-emerald-900/50 active:scale-95"
                      title="Descargar rango seleccionado en CSV"
                    >
                      <Download size={18} />
                      CSV
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 bg-slate-800/40 p-4 rounded-2xl border border-slate-800">
                <div>
                  <label className="block text-xs font-bold text-blue-400 mb-1">📈 Métrica Principal (Eje Izquierdo):</label>
                  <select 
                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                    value={metricaPrincipal}
                    onChange={(e) => setMetricaPrincipal(e.target.value)}
                  >
                    {METRICAS_DISPONIBLES.map(m => (
                      <option key={m.key} value={m.key}>{m.name} ({m.unit})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-rose-400 mb-1">📉 Métrica Secundaria (Eje Derecho - Opcional):</label>
                  <select 
                    className="w-full bg-slate-800 border border-slate-700 text-white rounded-xl px-3 py-2 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-rose-500"
                    value={metricaSecundaria}
                    onChange={(e) => setMetricaSecundaria(e.target.value)}
                  >
                    {METRICAS_DISPONIBLES.map(m => (
                      <option key={m.key} value={m.key}>{m.name} ({m.unit})</option>
                    ))}
                  </select>
                </div>
              </div>

              {historyData[selectedHistoryDevice] && historyData[selectedHistoryDevice].length > 0 ? (
                <div className="h-[420px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={historyData[selectedHistoryDevice]}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" />
                      <XAxis dataKey="recorded_at" tickFormatter={(timeStr) => timeStr.split(' ')[0] || timeStr} tick={{fill: '#94a3b8', fontSize: 12}} />
                      <YAxis yAxisId="left" tick={{fill: '#94a3b8', fontSize: 12}} />
                      <YAxis yAxisId="right" orientation="right" tick={{fill: '#94a3b8', fontSize: 12}} />
                      <Tooltip contentStyle={{ backgroundColor: '#1e293b', borderRadius: '12px', border: '1px solid #334155', color: '#f8fafc', fontSize: '13px' }} />
                      <Legend wrapperStyle={{ paddingTop: '20px', fontSize: '13px', color: '#cbd5e1' }} />
                      
                      <Line 
                        yAxisId="left" 
                        type="monotone" 
                        dataKey={metricaPrincipal} 
                        name={`${getObjMetrica(metricaPrincipal).name} (${getObjMetrica(metricaPrincipal).unit})`} 
                        stroke={getObjMetrica(metricaPrincipal).color} 
                        strokeWidth={3} 
                        dot={false} 
                      />
                      
                      {metricaSecundaria && metricaSecundaria !== metricaPrincipal && (
                        <Line 
                          yAxisId="right" 
                          type="monotone" 
                          dataKey={metricaSecundaria} 
                          name={`${getObjMetrica(metricaSecundaria).name} (${getObjMetrica(metricaSecundaria).unit})`} 
                          stroke={getObjMetrica(metricaSecundaria).color} 
                          strokeWidth={3} 
                          dot={false} 
                        />
                      )}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[350px] flex items-center justify-center text-slate-500 bg-slate-800/30 rounded-2xl border border-dashed border-slate-700">
                  <p className="text-sm font-semibold">Sin registros disponibles para el rango de fechas seleccionado en {selectedHistoryDevice}.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* PESTAÑA 3: ASISTENTE DE TELEGRAM */}
        {activeTab === 'telegram' && (
          <div className="flex flex-col items-center justify-center py-12 px-4">
            <div className="bg-slate-900 border border-slate-800 p-8 sm:p-12 rounded-3xl text-center max-w-xl shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-blue-500 via-cyan-500 to-indigo-500"></div>
              <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-600/20 rounded-full blur-3xl pointer-events-none"></div>

              <div className="bg-slate-800/50 p-4 rounded-2xl inline-block mb-6 border border-slate-700/50">
                <Send size={48} className="text-blue-400" />
              </div>
              
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white mb-4">
                Asistente Inteligente en Telegram
              </h2>
              <p className="text-slate-400 mb-8 leading-relaxed text-sm sm:text-base">
                Nuestra Inteligencia Artificial y Sistema de Alertas también están disponibles directamente en tu dispositivo móvil. Escanea el código para recibir reportes y notificaciones ante eventos ambientales críticos.
              </p>

              <div className="bg-slate-800 p-4 sm:p-6 rounded-2xl inline-block mb-8 border border-slate-700 shadow-inner">
                <img 
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=https://t.me/${TELEGRAM_BOT_USERNAME}&color=255-255-255&bgcolor=1e293b`} 
                  alt="QR Code Bot Telegram" 
                  className="rounded-xl w-32 h-32 sm:w-40 sm:h-40 opacity-90 hover:opacity-100 transition-opacity mx-auto" 
                />
              </div>

              <div>
                <a 
                  href={`https://t.me/${TELEGRAM_BOT_USERNAME}`} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="inline-flex items-center gap-2 px-8 py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-900/50 text-sm sm:text-base"
                >
                  <Send size={20} />
                  Abrir Bot en Telegram
                </a>
              </div>
            </div>
          </div>
        )}

      </main>
    </div>
  );
}