import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Save, Upload, Type, Image as ImageIcon, Trash2, X, ChevronDown, ChevronRight,
    Award, Timer, Users, Palette, ArrowLeft, Eye, Download, Undo2, Redo2, Copy,
    ZoomIn, ZoomOut, Maximize2, AlignCenterHorizontal, AlignCenterVertical,
    Layers, Sparkles, Grid, Loader2, ArrowUp, ArrowDown, RotateCcw
} from 'lucide-react';
import api from '../../../services/api';
import toast from 'react-hot-toast';
import { compressImage } from '../../../utils/imageCompressor';

// Canvas padrão (Stories 9:16)
const CANVAS_WIDTH = 1080;
const CANVAS_HEIGHT = 1920;
// PHP GD imagettftext usa pontos (pt) a 96 DPI: 1pt = 1.3333px
const GD_PT_TO_PX = 96 / 72;
const SNAP_THRESHOLD = 14;

interface Element {
    id: string;
    type: 'text' | 'image';
    x: number;
    y: number;
    width?: number;
    height?: number;
    fontSize?: number;
    color?: string;
    fontFamily?: string;
    align?: 'left' | 'center' | 'right';
    content?: string;
    label: string;
    zIndex: number;
    backgroundColor?: string;
    borderRadius?: number;
}

const AVAILABLE_FONTS = [
    { value: 'Arial', label: 'Arial (Padrão)' },
    { value: 'Roboto', label: 'Roboto' },
    { value: 'Roboto-Bold', label: 'Roboto Bold' },
    { value: 'Anton', label: 'Anton' },
    { value: 'Archivo Black', label: 'Archivo Black' },
    { value: 'Bebas Neue', label: 'Bebas Neue' },
    { value: 'Cinzel', label: 'Cinzel' },
    { value: 'Lato', label: 'Lato' },
    { value: 'Lexend', label: 'Lexend' },
    { value: 'Lora', label: 'Lora' },
    { value: 'Merriweather', label: 'Merriweather' },
    { value: 'Montserrat', label: 'Montserrat' },
    { value: 'Open Sans', label: 'Open Sans' },
    { value: 'Oswald', label: 'Oswald' },
    { value: 'Playfair Display', label: 'Playfair Display' },
    { value: 'Poppins', label: 'Poppins' },
    { value: 'Source Sans 3', label: 'Source Sans 3' },
    { value: 'Teko', label: 'Teko' },
];

const DYNAMIC_VARIABLES = [
    { token: '{JOGADOR}', sample: 'CARLOS SILVA', label: 'Jogador' },
    { token: '{CAMPEONATO}', sample: 'COPA VERÃO 2026', label: 'Campeonato' },
    { token: '{RODADA}', sample: 'FINAL', label: 'Rodada' },
    { token: '{CATEGORIA}', sample: 'ADULTO MASCULINO', label: 'Categoria' },
    { token: '{PLACAR_CASA}', sample: '2', label: 'Placar Casa' },
    { token: '{PLACAR_FORA}', sample: '1', label: 'Placar Fora' },
    { token: '{TEMPO}', sample: '00:42.18', label: 'Tempo' },
    { token: '{PREMIO}', sample: 'ARTILHEIRO', label: 'Prêmio' },
    { token: '{DATA}', sample: '21/12 19:30', label: 'Data' },
    { token: '{LOCAL}', sample: 'GINÁSIO MUNICIPAL', label: 'Local' },
];

const replaceSampleVariables = (text?: string) => {
    if (!text) return '';
    let result = text;
    for (const v of DYNAMIC_VARIABLES) {
        result = result.split(v.token).join(v.sample);
    }
    return result;
};

const DEFAULT_ELEMENTS: Element[] = [
    { id: 'player_photo', type: 'image', x: 540, y: 680, width: 700, height: 700, label: 'Foto do Jogador', zIndex: 1, content: 'player_photo', borderRadius: 0 },
    { id: 'player_name', type: 'text', x: 540, y: 1180, fontSize: 65, color: '#FFB700', align: 'center', label: 'Nome do Jogador', zIndex: 2, content: '{JOGADOR}', fontFamily: 'Roboto-Bold' },
    { id: 'team_badge_a', type: 'image', x: 265, y: 1360, width: 160, height: 160, label: 'Brasão Mandante', zIndex: 2, content: 'team_a' },
    { id: 'team_badge_b', type: 'image', x: 815, y: 1360, width: 160, height: 160, label: 'Brasão Visitante', zIndex: 2, content: 'team_b' },
    { id: 'score_home', type: 'text', x: 450, y: 1520, fontSize: 90, color: '#000000', align: 'center', label: 'Placar Casa', zIndex: 3, content: '{PLACAR_CASA}', fontFamily: 'Roboto-Bold' },
    { id: 'score_x', type: 'text', x: 540, y: 1520, fontSize: 55, color: '#000000', align: 'center', label: 'X (Divisor)', zIndex: 3, content: 'X', fontFamily: 'Roboto' },
    { id: 'score_away', type: 'text', x: 630, y: 1520, fontSize: 90, color: '#000000', align: 'center', label: 'Placar Visitante', zIndex: 3, content: '{PLACAR_FORA}', fontFamily: 'Roboto-Bold' },
    { id: 'championship', type: 'text', x: 540, y: 1680, fontSize: 38, color: '#FFFFFF', align: 'center', label: 'Nome Campeonato', zIndex: 2, content: '{CAMPEONATO}', fontFamily: 'Roboto' },
    { id: 'round', type: 'text', x: 540, y: 1745, fontSize: 28, color: '#FFFFFF', align: 'center', label: 'Rodada/Fase', zIndex: 2, content: '{RODADA}', fontFamily: 'Roboto' },
    { id: 'category', type: 'text', x: 540, y: 1805, fontSize: 28, color: '#FFB700', align: 'center', label: 'Categoria', zIndex: 2, content: '{CATEGORIA}', fontFamily: 'Roboto' },
];

export function ArtEditor() {
    const [editorMode, setEditorMode] = useState<'select' | 'classic' | 'timing'>('select');

    const [elements, setElements] = useState<Element[]>(DEFAULT_ELEMENTS);
    const [history, setHistory] = useState<Element[][]>([DEFAULT_ELEMENTS]);
    const [historyIndex, setHistoryIndex] = useState(0);

    const [activeElementId, setActiveElementId] = useState<string | null>(null);
    const [templateName, setTemplateName] = useState('Craque do Jogo');
    const [bgImage, setBgImage] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    // Visualização & UX
    const [zoom, setZoom] = useState(0.36);
    const [showSampleData, setShowSampleData] = useState(true);
    const [showGuides, setShowGuides] = useState(true);
    const [snapGuides, setSnapGuides] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });

    // Modal de Prévia Real do Servidor (PHP GD)
    const [serverPreviewUrl, setServerPreviewUrl] = useState<string | null>(null);
    const [generatingPreview, setGeneratingPreview] = useState(false);

    // Sidebar sections
    const [showSettings, setShowSettings] = useState(true);
    const [showElements, setShowElements] = useState(true);
    const [showProps, setShowProps] = useState(true);

    const [selectedSport, setSelectedSport] = useState('futebol');
    const [persistedBgUrl, setPersistedBgUrl] = useState<string | null>(null);
    const [allSports, setAllSports] = useState<any[]>([]);
    const [championships, setChampionships] = useState<any[]>([]);
    const [selectedChampionship, setSelectedChampionship] = useState<string>('');

    const canvasContainerRef = useRef<HTMLDivElement | null>(null);

    // Histórico Undo/Redo
    const commitElements = useCallback((nextElements: Element[]) => {
        setElements(nextElements);
        setHistory(prev => {
            const sliced = prev.slice(0, historyIndex + 1);
            const updated = [...sliced, nextElements].slice(-30);
            setHistoryIndex(updated.length - 1);
            return updated;
        });
    }, [historyIndex]);

    const handleUndo = useCallback(() => {
        if (historyIndex > 0) {
            const nextIdx = historyIndex - 1;
            setHistoryIndex(nextIdx);
            setElements(history[nextIdx]);
        }
    }, [history, historyIndex]);

    const handleRedo = useCallback(() => {
        if (historyIndex < history.length - 1) {
            const nextIdx = historyIndex + 1;
            setHistoryIndex(nextIdx);
            setElements(history[nextIdx]);
        }
    }, [history, historyIndex]);

    const handleFitZoom = useCallback(() => {
        if (!canvasContainerRef.current) return;
        const rect = canvasContainerRef.current.getBoundingClientRect();
        const padX = 80;
        const padY = 80;
        const scaleX = (rect.width - padX) / CANVAS_WIDTH;
        const scaleY = (rect.height - padY) / CANVAS_HEIGHT;
        const best = Math.max(0.18, Math.min(0.8, Math.min(scaleX, scaleY)));
        setZoom(Number(best.toFixed(2)));
    }, []);

    useEffect(() => {
        if (editorMode !== 'select') {
            setTimeout(handleFitZoom, 150);
        }
    }, [editorMode, handleFitZoom]);

    const isTimingSportObj = (s: any) => {
        if (!s) return false;
        const slug = (s.slug || '').toLowerCase();
        const type = (s.category_type || '').toLowerCase();
        return type === 'racing' || slug.includes('natacao') || slug.includes('corrida') || slug.includes('ciclismo') || slug.includes('atletismo');
    };

    const isTimingChampionship = (c: any) => {
        if (!c) return false;
        const format = (c.format || '').toLowerCase();
        const name = (c.name || '').toLowerCase();
        return (
            format === 'racing' ||
            format === 'laps' ||
            format === 'time_ranking' ||
            isTimingSportObj(c.sport) ||
            name.includes('natação') ||
            name.includes('natacao') ||
            name.includes('corrida') ||
            name.includes('voltas') ||
            name.includes('tempo')
        );
    };

    useEffect(() => {
        if (editorMode !== 'select') {
            loadTemplate();
        }
    }, [templateName, selectedSport, selectedChampionship, editorMode]);

    useEffect(() => {
        api.get('/sports').then(res => {
            if (res.data) setAllSports(res.data);
        }).catch(console.error);

        api.get('/admin/championships').then(res => {
            if (res.data) setChampionships(res.data);
        }).catch(console.error);
    }, []);

    const getDefaultBg = (name: string, sport: string) => {
        const baseUrl = api.defaults.baseURL;
        const s = (sport || 'futebol').toLowerCase();
        if (name === 'Craque do Jogo') return `${baseUrl}/assets-templates/fundo_craque_do_jogo.jpg`;
        if (name === 'Jogo Programado') {
            if (s.includes('volei')) return `${baseUrl}/assets-templates/volei_confronto.jpg`;
            return `${baseUrl}/assets-templates/fundo_confronto.jpg`;
        }
        if (name === 'Confronto') return `${baseUrl}/assets-templates/fundo_confronto.jpg`;
        if (name === 'Defesa Menos Vazada') return `${baseUrl}/assets-templates/fundo_craque_do_jogo.jpg`;
        return null;
    };

    const loadDefaults = (name: string) => {
        setBgImage(getDefaultBg(name, selectedSport));
        setPersistedBgUrl(null);
        let defs: Element[] = [];

        if (name === 'Craque do Jogo') {
            defs = DEFAULT_ELEMENTS;
        } else if (name === 'Jogo Programado') {
            defs = [
                { id: 'championship', type: 'text', x: 540, y: 250, fontSize: 45, color: '#FFFFFF', align: 'center', label: 'Campeonato', zIndex: 2, content: '{CAMPEONATO}', fontFamily: 'Roboto' },
                { id: 'round', type: 'text', x: 540, y: 320, fontSize: 35, color: '#FFB700', align: 'center', label: 'Rodada/Fase', zIndex: 2, content: '{RODADA}', fontFamily: 'Roboto' },
                { id: 'category', type: 'text', x: 540, y: 380, fontSize: 30, color: '#FFFFFF', align: 'center', label: 'Categoria', zIndex: 2, content: '{CATEGORIA}', fontFamily: 'Roboto' },
                { id: 'team_a', type: 'image', x: 250, y: 800, width: 350, height: 350, label: 'Brasão Mandante', zIndex: 2, content: 'team_a' },
                { id: 'team_b', type: 'image', x: 830, y: 800, width: 350, height: 350, label: 'Brasão Visitante', zIndex: 2, content: 'team_b' },
                { id: 'vs', type: 'text', x: 540, y: 800, fontSize: 80, color: '#FFB700', align: 'center', label: 'X (Versus)', zIndex: 2, content: 'X', fontFamily: 'Roboto-Bold' },
                { id: 'date', type: 'text', x: 540, y: 1500, fontSize: 50, color: '#FFB700', align: 'center', label: 'Data', zIndex: 2, content: '{DATA}', fontFamily: 'Roboto' },
                { id: 'local', type: 'text', x: 540, y: 1600, fontSize: 35, color: '#FFFFFF', align: 'center', label: 'Local', zIndex: 2, content: '{LOCAL}', fontFamily: 'Roboto' },
            ];
        } else if (name === 'Confronto') {
            defs = [
                { id: 'championship', type: 'text', x: 540, y: 250, fontSize: 45, color: '#FFFFFF', align: 'center', label: 'Campeonato', zIndex: 2, content: '{CAMPEONATO}', fontFamily: 'Roboto' },
                { id: 'category', type: 'text', x: 540, y: 310, fontSize: 35, color: '#FFB700', align: 'center', label: 'Categoria', zIndex: 2, content: '{CATEGORIA}', fontFamily: 'Roboto' },
                { id: 'team_a', type: 'image', x: 250, y: 800, width: 350, height: 350, label: 'Brasão Mandante', zIndex: 2, content: 'team_a' },
                { id: 'team_b', type: 'image', x: 830, y: 800, width: 350, height: 350, label: 'Brasão Visitante', zIndex: 2, content: 'team_b' },
                { id: 'score_home', type: 'text', x: 400, y: 1080, fontSize: 130, color: '#FFB700', align: 'center', label: 'Placar Casa', zIndex: 3, content: '{PLACAR_CASA}', fontFamily: 'Roboto-Bold' },
                { id: 'vs', type: 'text', x: 540, y: 1080, fontSize: 70, color: '#FFFFFF', align: 'center', label: 'X (Versus)', zIndex: 2, content: 'X', fontFamily: 'Roboto' },
                { id: 'score_away', type: 'text', x: 680, y: 1080, fontSize: 130, color: '#FFB700', align: 'center', label: 'Placar Visitante', zIndex: 3, content: '{PLACAR_FORA}', fontFamily: 'Roboto-Bold' },
                { id: 'date', type: 'text', x: 540, y: 1500, fontSize: 45, color: '#FFB700', align: 'center', label: 'Data', zIndex: 2, content: '{DATA}', fontFamily: 'Roboto' },
                { id: 'local', type: 'text', x: 540, y: 1600, fontSize: 35, color: '#FFFFFF', align: 'center', label: 'Local', zIndex: 2, content: '{LOCAL}', fontFamily: 'Roboto' },
            ];
        } else if (name === 'Defesa Menos Vazada') {
            defs = [
                { id: 'team_logo', type: 'image', x: 540, y: 750, width: 650, height: 650, label: 'Logo do Time', zIndex: 1, content: 'team_logo' },
                { id: 'team_name', type: 'text', x: 540, y: 1200, fontSize: 75, color: '#FFB700', align: 'center', label: 'Nome do Time', zIndex: 2, content: '{JOGADOR}', fontFamily: 'Roboto-Bold' },
                { id: 'title', type: 'text', x: 540, y: 1320, fontSize: 48, color: '#FFFFFF', align: 'center', label: 'Título', zIndex: 2, content: 'DEFESA MENOS VAZADA', fontFamily: 'Roboto' },
                { id: 'championship', type: 'text', x: 540, y: 1650, fontSize: 40, color: '#FFFFFF', align: 'center', label: 'Campeonato', zIndex: 2, content: '{CAMPEONATO}' },
                { id: 'category', type: 'text', x: 540, y: 1720, fontSize: 35, color: '#AAAAAA', align: 'center', label: 'Categoria', zIndex: 2, content: '{CATEGORIA}' }
            ];
        } else if (name === 'Premiação (Jogador)' || name === 'Premiação (Atleta)') {
            defs = [
                { id: 'player_photo', type: 'image', x: 540, y: 650, width: 700, height: 700, label: 'Foto do Jogador', zIndex: 1, content: 'player_photo', borderRadius: 0 },
                { id: 'player_name', type: 'text', x: 540, y: 1200, fontSize: 75, color: '#FFB700', align: 'center', label: 'Nome do Jogador', zIndex: 2, content: '{JOGADOR}', fontFamily: 'Roboto-Bold' },
                { id: 'team_badge', type: 'image', x: 540, y: 1020, width: 180, height: 180, label: 'Brasão do Time', zIndex: 2, content: 'team_logo' },
                { id: 'award_name', type: 'text', x: 540, y: 1350, fontSize: 55, color: '#FFFFFF', align: 'center', label: 'Nome do Prêmio', zIndex: 2, content: '{PREMIO}', fontFamily: 'Roboto' },
                { id: 'championship', type: 'text', x: 540, y: 1650, fontSize: 40, color: '#FFFFFF', align: 'center', label: 'Campeonato', zIndex: 2, content: '{CAMPEONATO}' },
                { id: 'category', type: 'text', x: 540, y: 1720, fontSize: 35, color: '#AAAAAA', align: 'center', label: 'Categoria', zIndex: 2, content: '{CATEGORIA}' }
            ];
        } else if (name === 'Melhor Tempo' || name === 'Melhor Volta') {
            defs = [
                { id: 'player_photo', type: 'image', x: 540, y: 620, width: 700, height: 700, label: 'Foto do Atleta', zIndex: 1, content: 'player_photo', borderRadius: 0 },
                { id: 'player_name', type: 'text', x: 540, y: 1180, fontSize: 75, color: '#FFB700', align: 'center', label: 'Nome do Atleta', zIndex: 2, content: '{JOGADOR}', fontFamily: 'Roboto-Bold' },
                { id: 'title', type: 'text', x: 540, y: 1330, fontSize: 55, color: '#FFFFFF', align: 'center', label: 'Título', zIndex: 2, content: name.toUpperCase(), fontFamily: 'Roboto' },
                { id: 'record_time', type: 'text', x: 540, y: 1460, fontSize: 85, color: '#FFB700', align: 'center', label: 'Tempo Registrado', zIndex: 3, content: '{TEMPO}', fontFamily: 'Roboto-Bold' },
                { id: 'championship', type: 'text', x: 540, y: 1680, fontSize: 40, color: '#FFFFFF', align: 'center', label: 'Nome Campeonato', zIndex: 2, content: '{CAMPEONATO}' },
                { id: 'category', type: 'text', x: 540, y: 1750, fontSize: 30, color: '#AAAAAA', align: 'center', label: 'Categoria', zIndex: 2, content: '{CATEGORIA}' }
            ];
        } else if (name === 'Bateria Programada') {
            defs = [
                { id: 'championship', type: 'text', x: 540, y: 250, fontSize: 45, color: '#FFFFFF', align: 'center', label: 'Campeonato', zIndex: 2, content: '{CAMPEONATO}', fontFamily: 'Roboto' },
                { id: 'round', type: 'text', x: 540, y: 320, fontSize: 35, color: '#FFB700', align: 'center', label: 'Rodada/Fase', zIndex: 2, content: '{RODADA}', fontFamily: 'Roboto' },
                { id: 'category', type: 'text', x: 540, y: 380, fontSize: 30, color: '#FFFFFF', align: 'center', label: 'Categoria', zIndex: 2, content: '{CATEGORIA}', fontFamily: 'Roboto' },
                { id: 'title', type: 'text', x: 540, y: 800, fontSize: 75, color: '#FFFFFF', align: 'center', label: 'Título Bateria', zIndex: 2, content: 'BATERIA PROGRAMADA', fontFamily: 'Roboto-Bold' },
                { id: 'date', type: 'text', x: 540, y: 1300, fontSize: 55, color: '#FFB700', align: 'center', label: 'Data/Hora', zIndex: 2, content: '{DATA}', fontFamily: 'Roboto' },
                { id: 'local', type: 'text', x: 540, y: 1400, fontSize: 35, color: '#FFFFFF', align: 'center', label: 'Local', zIndex: 2, content: '{LOCAL}', fontFamily: 'Roboto' }
            ];
        } else if (name === 'Premiação (Equipe)') {
            defs = [
                { id: 'team_logo', type: 'image', x: 540, y: 650, width: 650, height: 650, label: 'Logo da Equipe', zIndex: 1, content: 'player_photo' },
                { id: 'team_name', type: 'text', x: 540, y: 1200, fontSize: 75, color: '#FFB700', align: 'center', label: 'Nome da Equipe', zIndex: 2, content: '{JOGADOR}', fontFamily: 'Roboto-Bold' },
                { id: 'award_name', type: 'text', x: 540, y: 1350, fontSize: 55, color: '#FFFFFF', align: 'center', label: 'Nome do Prêmio', zIndex: 2, content: '{PREMIO}', fontFamily: 'Roboto' },
                { id: 'championship', type: 'text', x: 540, y: 1650, fontSize: 40, color: '#FFFFFF', align: 'center', label: 'Campeonato', zIndex: 2, content: '{CAMPEONATO}' },
                { id: 'category', type: 'text', x: 540, y: 1720, fontSize: 35, color: '#AAAAAA', align: 'center', label: 'Categoria', zIndex: 2, content: '{CATEGORIA}' }
            ];
        }

        setElements(defs);
        setHistory([defs]);
        setHistoryIndex(0);
    };

    const loadTemplate = async () => {
        setLoading(true);
        try {
            const params: any = { name: templateName, sport: selectedSport };
            if (selectedChampionship) params.championship_id = selectedChampionship;

            const res = await api.get('/admin/art-templates', { params });
            if (res.data && res.data.elements) {
                const loadedElements: Element[] = [...res.data.elements];
                if (templateName === 'Jogo Programado' && !loadedElements.find(e => String(e.content).includes('{RODADA}'))) {
                    loadedElements.push({
                        id: 'round_' + Date.now(),
                        type: 'text', x: 540, y: 320, fontSize: 35, color: '#FFFFFF', align: 'center', label: 'Rodada/Fase', zIndex: 2, content: '{RODADA}', fontFamily: 'Roboto'
                    });
                }

                setElements(loadedElements);
                setHistory([loadedElements]);
                setHistoryIndex(0);

                let bgToUse = res.data.bg_url;
                const isSystemAsset = (url: string) => url && url.includes('/assets-templates/');
                if (bgToUse && isSystemAsset(bgToUse) && res.data.preview_bg_url) {
                    bgToUse = res.data.preview_bg_url;
                }
                if (!bgToUse) {
                    bgToUse = res.data.preview_bg_url || getDefaultBg(templateName, selectedSport);
                }

                setPersistedBgUrl(res.data.bg_url || null);
                setBgImage(bgToUse);
            } else {
                loadDefaults(templateName);
            }
        } catch (error) {
            console.error('Erro ao carregar template', error);
            loadDefaults(templateName);
        } finally {
            setLoading(false);
        }
    };

    const handleElementChange = useCallback((id: string, updates: Partial<Element>, saveToHistory = true) => {
        setElements(prev => {
            const next = prev.map(el => el.id === id ? { ...el, ...updates } : el);
            if (saveToHistory) {
                setHistory(h => {
                    const sliced = h.slice(0, historyIndex + 1);
                    const updated = [...sliced, next].slice(-30);
                    setHistoryIndex(updated.length - 1);
                    return updated;
                });
            }
            return next;
        });
    }, [historyIndex]);

    const handleDuplicateElement = useCallback((id: string) => {
        const src = elements.find(e => e.id === id);
        if (!src) return;
        const copy: Element = {
            ...src,
            id: `${src.id}_copy_${Date.now()}`,
            label: `${src.label} (Cópia)`,
            x: Math.min(CANVAS_WIDTH - 40, src.x + 30),
            y: Math.min(CANVAS_HEIGHT - 40, src.y + 30),
            zIndex: Math.max(...elements.map(e => e.zIndex), 0) + 1
        };
        commitElements([...elements, copy]);
        setActiveElementId(copy.id);
        toast.success('Elemento duplicado!');
    }, [elements, commitElements]);

    const handleDeleteElement = useCallback((id: string) => {
        commitElements(elements.filter(el => el.id !== id));
        if (activeElementId === id) setActiveElementId(null);
    }, [elements, activeElementId, commitElements]);

    // Atalhos de teclado (Setas, Ctrl+Z, Ctrl+Y, Ctrl+D, Delete)
    useEffect(() => {
        if (editorMode === 'select') return;

        const onKeyDown = (e: KeyboardEvent) => {
            const tag = (e.target as HTMLElement)?.tagName;
            const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                if (isTyping) return;
                e.preventDefault();
                if (e.shiftKey) handleRedo();
                else handleUndo();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                if (isTyping) return;
                e.preventDefault();
                handleRedo();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && activeElementId) {
                if (isTyping) return;
                e.preventDefault();
                handleDuplicateElement(activeElementId);
                return;
            }
            if (isTyping || !activeElementId) return;

            const active = elements.find(el => el.id === activeElementId);
            if (!active) return;

            const step = e.shiftKey ? 10 : 1;
            if (e.key === 'ArrowLeft') { e.preventDefault(); handleElementChange(active.id, { x: active.x - step }); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); handleElementChange(active.id, { x: active.x + step }); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); handleElementChange(active.id, { y: active.y - step }); }
            else if (e.key === 'ArrowDown') { e.preventDefault(); handleElementChange(active.id, { y: active.y + step }); }
            else if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                handleDeleteElement(active.id);
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [editorMode, activeElementId, elements, handleUndo, handleRedo, handleDuplicateElement, handleDeleteElement, handleElementChange]);

    // Arrastar elemento com precisão pixel-perfect independente do Zoom + Snap ao centro
    const startDragElement = (e: React.PointerEvent, el: Element) => {
        e.stopPropagation();
        setActiveElementId(el.id);

        const startClientX = e.clientX;
        const startClientY = e.clientY;
        const startX = el.x;
        const startY = el.y;
        let finalX = startX;
        let finalY = startY;

        const onPointerMove = (moveEvent: PointerEvent) => {
            const dx = (moveEvent.clientX - startClientX) / zoom;
            const dy = (moveEvent.clientY - startClientY) / zoom;
            let nextX = Math.round(startX + dx);
            let nextY = Math.round(startY + dy);

            let snappedX = false;
            let snappedY = false;

            if (Math.abs(nextX - CANVAS_WIDTH / 2) <= SNAP_THRESHOLD) {
                nextX = CANVAS_WIDTH / 2;
                snappedX = true;
            }
            if (Math.abs(nextY - CANVAS_HEIGHT / 2) <= SNAP_THRESHOLD) {
                nextY = CANVAS_HEIGHT / 2;
                snappedY = true;
            }

            finalX = nextX;
            finalY = nextY;
            setSnapGuides({ x: snappedX, y: snappedY });
            setElements(prev => prev.map(item => item.id === el.id ? { ...item, x: nextX, y: nextY } : item));
        };

        const onPointerUp = () => {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            setSnapGuides({ x: false, y: false });
            if (finalX !== startX || finalY !== startY) {
                setElements(prev => {
                    const updated = prev.map(item => item.id === el.id ? { ...item, x: finalX, y: finalY } : item);
                    setHistory(h => {
                        const sliced = h.slice(0, historyIndex + 1);
                        const nextH = [...sliced, updated].slice(-30);
                        setHistoryIndex(nextH.length - 1);
                        return nextH;
                    });
                    return updated;
                });
            }
        };

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
    };

    // Redimensionar imagem diretamente no canvas pela alça do canto inferior direito
    const startResizeImage = (e: React.PointerEvent, el: Element) => {
        e.stopPropagation();
        const startClientX = e.clientX;
        const startClientY = e.clientY;
        const startW = el.width || 200;
        const startH = el.height || 200;
        const ratio = startW / Math.max(1, startH);
        let finalW = startW;
        let finalH = startH;

        const onPointerMove = (moveEvent: PointerEvent) => {
            const dx = ((moveEvent.clientX - startClientX) / zoom) * 2;
            const dy = ((moveEvent.clientY - startClientY) / zoom) * 2;
            let nextW = Math.max(40, Math.round(startW + dx));
            let nextH = Math.max(40, Math.round(startH + dy));
            if (moveEvent.shiftKey) {
                nextH = Math.max(40, Math.round(nextW / ratio));
            }
            finalW = nextW;
            finalH = nextH;
            setElements(prev => prev.map(item => item.id === el.id ? { ...item, width: nextW, height: nextH } : item));
        };

        const onPointerUp = () => {
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            if (finalW !== startW || finalH !== startH) {
                setElements(prev => {
                    const updated = prev.map(item => item.id === el.id ? { ...item, width: finalW, height: finalH } : item);
                    setHistory(h => {
                        const sliced = h.slice(0, historyIndex + 1);
                        const nextH = [...sliced, updated].slice(-30);
                        setHistoryIndex(nextH.length - 1);
                        return nextH;
                    });
                    return updated;
                });
            }
        };

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
    };

    const handleAddTextElement = () => {
        const newEl: Element = {
            id: 'new_text_' + Date.now(),
            type: 'text',
            x: CANVAS_WIDTH / 2,
            y: CANVAS_HEIGHT / 2,
            fontSize: 45,
            color: '#FFFFFF',
            align: 'center',
            label: 'Novo Texto',
            zIndex: Math.max(...elements.map(e => e.zIndex), 0) + 1,
            content: 'Novo Texto',
            fontFamily: 'Roboto-Bold'
        };
        commitElements([...elements, newEl]);
        setActiveElementId(newEl.id);
        setShowProps(true);
    };

    const handleAddImageElement = () => {
        const newEl: Element = {
            id: 'new_img_' + Date.now(),
            type: 'image',
            x: CANVAS_WIDTH / 2,
            y: CANVAS_HEIGHT / 2,
            width: 300,
            height: 300,
            label: 'Nova Imagem',
            zIndex: Math.max(...elements.map(e => e.zIndex), 0) + 1,
            content: 'custom_image',
            borderRadius: 0
        };
        commitElements([...elements, newEl]);
        setActiveElementId(newEl.id);
        setShowProps(true);
    };

    const handleCustomImageUpload = async (id: string, file: File) => {
        const toastId = toast.loading('Enviando imagem...');
        try {
            const compressed = await compressImage(file, 5 * 1024 * 1024, 2000, 0.9);
            const formData = new FormData();
            formData.append('image', compressed);
            formData.append('folder', 'art-elements');
            const res = await api.post('/admin/upload/generic', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            if (res.data?.url) {
                handleElementChange(id, { content: res.data.url });
                toast.success('Imagem enviada!', { id: toastId });
            }
        } catch (err) {
            console.error(err);
            toast.error('Erro ao enviar imagem', { id: toastId });
        }
    };

    const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files?.length) return;
        const file = e.target.files[0];
        const toastId = toast.loading('Processando e enviando fundo...');
        try {
            const compressed = await compressImage(file, 5 * 1024 * 1024, 3000, 0.9);
            const formData = new FormData();
            formData.append('image', compressed);
            formData.append('folder', 'art-backgrounds');
            const res = await api.post('/admin/upload/generic', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            if (res.data?.url) {
                setBgImage(res.data.url);
                setPersistedBgUrl(res.data.url);
                toast.success('Fundo atualizado!', { id: toastId });
            }
        } catch (err) {
            console.error(err);
            toast.error('Erro ao enviar imagem', { id: toastId });
        }
    };

    const saveTemplate = async () => {
        setLoading(true);
        try {
            const backendKey =
                templateName === 'Premiação (Equipe)' ? 'art_layout_custom_premiacao-equipe' :
                templateName === 'Premiação (Jogador)' ? 'art_layout_custom_premiacao-jogador' :
                templateName === 'Melhor Tempo' ? 'art_layout_custom_melhor-tempo' :
                templateName === 'Melhor Volta' ? 'art_layout_custom_melhor-volta' :
                templateName === 'Bateria Programada' ? 'art_layout_custom_bateria-programada' :
                templateName;

            await api.post('/admin/art-templates', {
                name: backendKey,
                bg_url: persistedBgUrl,
                elements,
                canvas: { width: CANVAS_WIDTH, height: CANVAS_HEIGHT },
                championship_id: selectedChampionship || null
            });
            toast.success('Template salvo com sucesso!');
        } catch (error) {
            console.error(error);
            toast.error('Erro ao salvar template.');
        } finally {
            setLoading(false);
        }
    };

    const generateServerPreview = async () => {
        setGeneratingPreview(true);
        const toastId = toast.loading('Renderizando prévia real no servidor (GD)...');
        try {
            const res = await api.post(
                '/admin/art-templates/preview',
                {
                    bg_url: persistedBgUrl || bgImage,
                    elements,
                    sport: selectedSport,
                    template_name: templateName,
                },
                { responseType: 'blob' }
            );
            const url = URL.createObjectURL(res.data);
            if (serverPreviewUrl) URL.revokeObjectURL(serverPreviewUrl);
            setServerPreviewUrl(url);
            toast.success('Prévia real gerada!', { id: toastId });
        } catch (error) {
            console.error(error);
            toast.error('Erro ao gerar prévia no servidor.', { id: toastId });
        } finally {
            setGeneratingPreview(false);
        }
    };

    const resetTemplate = () => {
        if (confirm('Tem certeza que deseja restaurar o padrão? Suas alterações não salvas serão perdidas.')) {
            loadDefaults(templateName);
            toast.success('Padrão restaurado!');
        }
    };

    const activeElement = elements.find(el => el.id === activeElementId);
    const sortedElements = [...elements].sort((a, b) => a.zIndex - b.zIndex);

    return (
        <div className="h-[calc(100vh-64px)] bg-slate-100 overflow-hidden font-sans relative flex flex-col">
            <style>{`
                @font-face { font-family: 'Roboto'; src: url('${api.defaults.baseURL}/assets-fonts/Roboto.ttf'); font-display: block; }
                @font-face { font-family: 'Roboto-Bold'; src: url('${api.defaults.baseURL}/assets-fonts/Roboto-Bold.ttf'); font-display: block; }
                @font-face { font-family: 'Anton'; src: url('${api.defaults.baseURL}/assets-fonts/Anton.ttf'); font-display: block; }
                @font-face { font-family: 'Archivo Black'; src: url('${api.defaults.baseURL}/assets-fonts/Archivo Black.ttf'); font-display: block; }
                @font-face { font-family: 'Bebas Neue'; src: url('${api.defaults.baseURL}/assets-fonts/Bebas Neue.ttf'); font-display: block; }
                @font-face { font-family: 'Cinzel'; src: url('${api.defaults.baseURL}/assets-fonts/Cinzel.ttf'); font-display: block; }
                @font-face { font-family: 'Lato'; src: url('${api.defaults.baseURL}/assets-fonts/Lato.ttf'); font-display: block; }
                @font-face { font-family: 'Lexend'; src: url('${api.defaults.baseURL}/assets-fonts/Lexend.ttf'); font-display: block; }
                @font-face { font-family: 'Lora'; src: url('${api.defaults.baseURL}/assets-fonts/Lora.ttf'); font-display: block; }
                @font-face { font-family: 'Merriweather'; src: url('${api.defaults.baseURL}/assets-fonts/Merriweather.ttf'); font-display: block; }
                @font-face { font-family: 'Montserrat'; src: url('${api.defaults.baseURL}/assets-fonts/Montserrat.ttf'); font-display: block; }
                @font-face { font-family: 'Open Sans'; src: url('${api.defaults.baseURL}/assets-fonts/Open Sans.ttf'); font-display: block; }
                @font-face { font-family: 'Oswald'; src: url('${api.defaults.baseURL}/assets-fonts/Oswald.ttf'); font-display: block; }
                @font-face { font-family: 'Playfair Display'; src: url('${api.defaults.baseURL}/assets-fonts/Playfair Display.ttf'); font-display: block; }
                @font-face { font-family: 'Poppins'; src: url('${api.defaults.baseURL}/assets-fonts/Poppins.ttf'); font-display: block; }
                @font-face { font-family: 'Source Sans 3'; src: url('${api.defaults.baseURL}/assets-fonts/Source Sans 3.ttf'); font-display: block; }
                @font-face { font-family: 'Teko'; src: url('${api.defaults.baseURL}/assets-fonts/Teko.ttf'); font-display: block; }
            `}</style>

            <AnimatePresence mode="wait">
                {editorMode === 'select' ? (
                    <motion.div
                        key="selection-screen"
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={{ duration: 0.25 }}
                        className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center p-6 text-white z-50 overflow-y-auto"
                    >
                        <div className="max-w-4xl w-full text-center mb-10">
                            <span className="text-xs font-black uppercase tracking-[0.3em] bg-indigo-500/20 text-indigo-300 px-4 py-1.5 rounded-full mb-4 inline-block border border-indigo-500/30">
                                Design Lab Pro
                            </span>
                            <h1 className="text-4xl md:text-5xl font-black uppercase italic tracking-tight leading-none">
                                Qual tipo de esporte você vai editar?
                            </h1>
                            <p className="text-slate-400 font-bold mt-3 text-sm md:text-base">
                                Editor com prévia fiel ao PHP GD, guias magnéticas de alinhamento e renderização real.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl w-full">
                            <button
                                onClick={() => { setEditorMode('classic'); setTemplateName('Craque do Jogo'); }}
                                className="group relative text-left bg-slate-800 border border-slate-700/60 p-8 rounded-[2.5rem] hover:border-indigo-500/80 hover:bg-slate-800/80 transition-all flex flex-col justify-between shadow-2xl min-h-[300px]"
                            >
                                <div className="p-4 bg-indigo-500/10 text-indigo-400 rounded-3xl w-max group-hover:scale-110 transition-transform">
                                    <Palette size={32} />
                                </div>
                                <div className="mt-8">
                                    <h3 className="text-xl font-black uppercase italic group-hover:text-indigo-400 transition-colors">Quadra & Campo</h3>
                                    <p className="text-xs text-slate-400 mt-2 font-bold uppercase">Esportes Coletivos Tradicionais</p>
                                    <p className="text-xs text-slate-400/80 font-medium mt-4">Craque do Jogo, Confronto, Jogo Programado, Defesa Menos Vazada e Premiação Individual.</p>
                                </div>
                            </button>

                            <button
                                onClick={() => { setEditorMode('timing'); setTemplateName('Melhor Tempo'); }}
                                className="group relative text-left bg-slate-800 border border-slate-700/60 p-8 rounded-[2.5rem] hover:border-orange-500/80 hover:bg-slate-800/80 transition-all flex flex-col justify-between shadow-2xl min-h-[300px]"
                            >
                                <div className="p-4 bg-orange-500/10 text-orange-400 rounded-3xl w-max group-hover:scale-110 transition-transform">
                                    <Timer size={32} />
                                </div>
                                <div className="mt-8">
                                    <h3 className="text-xl font-black uppercase italic group-hover:text-orange-400 transition-colors">Tempo & Voltas</h3>
                                    <p className="text-xs text-slate-400 mt-2 font-bold uppercase">Corrida, Natação e Cronometragem</p>
                                    <p className="text-xs text-slate-400/80 font-medium mt-4">Melhor Tempo, Melhor Volta, Baterias Programadas, Premiação de Equipes e Atletas.</p>
                                </div>
                            </button>

                            <a
                                href="/admin/championships"
                                className="group relative text-left bg-slate-800 border border-slate-700/60 p-8 rounded-[2.5rem] hover:border-emerald-500/80 hover:bg-slate-800/80 transition-all flex flex-col justify-between shadow-2xl min-h-[300px]"
                            >
                                <div className="p-4 bg-emerald-500/10 text-emerald-400 rounded-3xl w-max group-hover:scale-110 transition-transform">
                                    <Users size={32} />
                                </div>
                                <div className="mt-8">
                                    <h3 className="text-xl font-black uppercase italic group-hover:text-emerald-400 transition-colors">Individuais</h3>
                                    <p className="text-xs text-slate-400 mt-2 font-bold uppercase">Gestão por Campeonato</p>
                                    <p className="text-xs text-slate-400/80 font-medium mt-4">Gerencie artes de atletas confirmados e pódios diretamente pelo painel de cada campeonato.</p>
                                </div>
                            </a>
                        </div>
                    </motion.div>
                ) : (
                    <motion.div
                        key="main-editor"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="flex flex-col h-full w-full"
                    >
                        {/* Top Toolbar estilo Canva */}
                        <div className="h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-3 shrink-0 z-30 shadow-xs">
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => setEditorMode('select')}
                                    className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                                    title="Voltar à seleção"
                                >
                                    <ArrowLeft size={18} />
                                </button>
                                <div className="flex items-center gap-2">
                                    {editorMode === 'timing' ? <Timer className="w-5 h-5 text-orange-500" /> : <Palette className="w-5 h-5 text-indigo-600" />}
                                    <span className="font-black text-slate-800 text-sm uppercase tracking-tight hidden sm:inline">
                                        {templateName}
                                    </span>
                                </div>

                                <div className="h-6 w-px bg-slate-200 mx-1" />

                                {/* Undo / Redo */}
                                <div className="flex items-center gap-1">
                                    <button
                                        onClick={handleUndo}
                                        disabled={historyIndex <= 0}
                                        className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 disabled:opacity-30 transition-colors"
                                        title="Desfazer (Ctrl+Z)"
                                    >
                                        <Undo2 size={16} />
                                    </button>
                                    <button
                                        onClick={handleRedo}
                                        disabled={historyIndex >= history.length - 1}
                                        className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 disabled:opacity-30 transition-colors"
                                        title="Refazer (Ctrl+Y)"
                                    >
                                        <Redo2 size={16} />
                                    </button>
                                </div>
                            </div>

                            {/* Controles centrais: Zoom, Dados de Exemplo, Guias */}
                            <div className="flex items-center gap-2">
                                <div className="flex items-center bg-slate-100 rounded-lg p-1 gap-1">
                                    <button onClick={() => setZoom(z => Math.max(0.15, Number((z - 0.05).toFixed(2))))} className="p-1.5 hover:bg-white rounded text-slate-700" title="Diminuir Zoom">
                                        <ZoomOut size={14} />
                                    </button>
                                    <span className="text-xs font-mono font-bold text-slate-700 w-11 text-center">
                                        {Math.round(zoom * 100)}%
                                    </span>
                                    <button onClick={() => setZoom(z => Math.min(1, Number((z + 0.05).toFixed(2))))} className="p-1.5 hover:bg-white rounded text-slate-700" title="Aumentar Zoom">
                                        <ZoomIn size={14} />
                                    </button>
                                    <button onClick={handleFitZoom} className="p-1.5 hover:bg-white rounded text-slate-700" title="Ajustar à tela">
                                        <Maximize2 size={14} />
                                    </button>
                                </div>

                                <button
                                    onClick={() => setShowSampleData(v => !v)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-all ${
                                        showSampleData
                                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    }`}
                                    title="Alternar entre variáveis {JOGADOR} e dados reais de exemplo"
                                >
                                    <Sparkles size={14} />
                                    <span className="hidden md:inline">{showSampleData ? 'Dados de Exemplo' : 'Ver Variáveis'}</span>
                                </button>

                                <button
                                    onClick={() => setShowGuides(v => !v)}
                                    className={`p-2 rounded-lg border transition-all ${
                                        showGuides
                                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                            : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                                    }`}
                                    title="Mostrar/ocultar guias de centro"
                                >
                                    <Grid size={15} />
                                </button>
                            </div>

                            {/* Ações direita: Prévia Real + Salvar */}
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={generateServerPreview}
                                    disabled={generatingPreview}
                                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                                >
                                    {generatingPreview ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />}
                                    <span>Prévia Real</span>
                                </button>
                                <button
                                    onClick={saveTemplate}
                                    disabled={loading}
                                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
                                >
                                    <Save size={14} />
                                    <span>Salvar</span>
                                </button>
                            </div>
                        </div>

                        {/* Área Principal: Sidebar + Canvas */}
                        <div className="flex flex-1 overflow-hidden">
                            {/* Sidebar Esquerda */}
                            <div className="w-80 bg-white border-r border-slate-200 flex flex-col z-20 shadow-sm overflow-hidden shrink-0 h-full">
                                <div className="flex-1 overflow-y-auto">
                                    {/* Configurações Base */}
                                    <div className="border-b border-slate-100">
                                        <button
                                            className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
                                            onClick={() => setShowSettings(!showSettings)}
                                        >
                                            <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Configurações Base</span>
                                            {showSettings ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                        </button>

                                        {showSettings && (
                                            <div className="p-4 pt-0 space-y-3">
                                                <div>
                                                    <label className="text-[10px] font-black text-slate-500 block mb-1 uppercase">Campeonato (Contexto)</label>
                                                    <select
                                                        value={selectedChampionship}
                                                        onChange={e => setSelectedChampionship(e.target.value)}
                                                        className="w-full p-2 border border-slate-200 rounded-lg text-xs font-bold bg-white text-indigo-700"
                                                    >
                                                        <option value="">Padrão (Por Esporte)</option>
                                                        {championships
                                                            .filter(c => editorMode === 'timing' ? isTimingChampionship(c) : !isTimingChampionship(c))
                                                            .map(c => (
                                                                <option key={c.id} value={c.id}>{c.name}</option>
                                                            ))}
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="text-[10px] font-black text-slate-500 block mb-1 uppercase">Template</label>
                                                    <select
                                                        value={templateName}
                                                        onChange={e => { setTemplateName(e.target.value); setSelectedChampionship(''); }}
                                                        className="w-full p-2 border border-slate-200 rounded-lg text-xs font-bold bg-white"
                                                    >
                                                        {editorMode === 'timing' ? (
                                                            <>
                                                                <option>Melhor Tempo</option>
                                                                <option>Melhor Volta</option>
                                                                <option>Bateria Programada</option>
                                                                <option>Premiação (Equipe)</option>
                                                                <option>Premiação (Jogador)</option>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <option>Craque do Jogo</option>
                                                                <option>Jogo Programado</option>
                                                                <option>Confronto</option>
                                                                <option>Defesa Menos Vazada</option>
                                                                <option>Premiação (Jogador)</option>
                                                            </>
                                                        )}
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="text-[10px] font-black text-slate-500 block mb-1 uppercase">Esporte (Visualização)</label>
                                                    <select
                                                        value={selectedSport}
                                                        onChange={e => setSelectedSport(e.target.value)}
                                                        className="w-full p-2 border border-slate-200 rounded-lg text-xs font-bold bg-white"
                                                    >
                                                        {allSports.length > 0 ? (
                                                            allSports
                                                                .filter(s => editorMode === 'timing' ? isTimingSportObj(s) : !isTimingSportObj(s))
                                                                .map(s => <option key={s.slug} value={s.slug}>{s.name}</option>)
                                                        ) : (
                                                            <option value="futebol">Futebol</option>
                                                        )}
                                                    </select>
                                                </div>

                                                <div className="pt-2 border-t border-slate-100">
                                                    <label className="text-[10px] font-black text-slate-400 block mb-1 uppercase">Fundo Customizado (1080×1920)</label>
                                                    <div className="flex gap-2">
                                                        <label className="flex-1 cursor-pointer bg-slate-900 hover:bg-slate-800 text-white rounded-lg py-2 flex items-center justify-center gap-2 text-xs font-bold transition-colors">
                                                            <Upload size={14} /> Enviar Fundo
                                                            <input type="file" className="hidden" accept="image/*" onChange={handleBgUpload} />
                                                        </label>
                                                        {persistedBgUrl && (
                                                            <button
                                                                onClick={() => { setPersistedBgUrl(null); loadTemplate(); }}
                                                                className="p-2 text-red-500 hover:bg-red-50 rounded-lg border border-red-100"
                                                                title="Remover fundo customizado"
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Lista de Elementos / Camadas */}
                                    <div className="border-b border-slate-100">
                                        <div className="px-4 py-3 flex items-center justify-between">
                                            <button
                                                className="flex items-center gap-1.5 text-left"
                                                onClick={() => setShowElements(!showElements)}
                                            >
                                                <Layers size={13} className="text-slate-400" />
                                                <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Camadas ({elements.length})</span>
                                                {showElements ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
                                            </button>
                                            <div className="flex items-center gap-1">
                                                <button onClick={handleAddTextElement} className="p-1.5 hover:bg-indigo-50 rounded-lg text-indigo-600" title="Adicionar Texto">
                                                    <Type size={14} />
                                                </button>
                                                <button onClick={handleAddImageElement} className="p-1.5 hover:bg-indigo-50 rounded-lg text-indigo-600" title="Adicionar Imagem">
                                                    <ImageIcon size={14} />
                                                </button>
                                            </div>
                                        </div>

                                        {showElements && (
                                            <div className="px-4 pb-4 space-y-1.5 max-h-52 overflow-y-auto">
                                                {[...elements].sort((a, b) => b.zIndex - a.zIndex).map(el => (
                                                    <div
                                                        key={el.id}
                                                        onClick={() => { setActiveElementId(el.id); setShowProps(true); }}
                                                        className={`p-2 rounded-lg border flex items-center gap-2 cursor-pointer transition-all text-xs ${
                                                            activeElementId === el.id
                                                                ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                                                                : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                                                        }`}
                                                    >
                                                        {el.type === 'text' ? <Type size={13} className="text-indigo-500 shrink-0" /> : <ImageIcon size={13} className="text-emerald-500 shrink-0" />}
                                                        <span className="font-bold flex-1 truncate">{el.label}</span>
                                                        <span className="text-[10px] font-mono text-slate-400">z:{el.zIndex}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Propriedades do Elemento Ativo */}
                                    {activeElement && (
                                        <div className="bg-slate-50/70">
                                            <button
                                                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-100/80 transition-colors"
                                                onClick={() => setShowProps(!showProps)}
                                            >
                                                <span className="text-xs font-black text-indigo-600 uppercase truncate">
                                                    Propriedades: {activeElement.label}
                                                </span>
                                                {showProps ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                            </button>

                                            {showProps && (
                                                <div className="p-4 pt-0 space-y-3.5">
                                                    {/* Ações rápidas do elemento */}
                                                    <div className="flex items-center gap-1.5">
                                                        <button
                                                            onClick={() => handleElementChange(activeElement.id, { x: CANVAS_WIDTH / 2 })}
                                                            className="flex-1 py-1.5 px-2 bg-white border border-slate-200 hover:border-indigo-400 rounded-lg text-[10px] font-bold text-slate-700 flex items-center justify-center gap-1"
                                                            title="Centralizar Horizontalmente (X=540)"
                                                        >
                                                            <AlignCenterHorizontal size={13} /> Centro X
                                                        </button>
                                                        <button
                                                            onClick={() => handleElementChange(activeElement.id, { y: CANVAS_HEIGHT / 2 })}
                                                            className="flex-1 py-1.5 px-2 bg-white border border-slate-200 hover:border-indigo-400 rounded-lg text-[10px] font-bold text-slate-700 flex items-center justify-center gap-1"
                                                            title="Centralizar Verticalmente (Y=960)"
                                                        >
                                                            <AlignCenterVertical size={13} /> Centro Y
                                                        </button>
                                                        <button
                                                            onClick={() => handleDuplicateElement(activeElement.id)}
                                                            className="p-1.5 bg-white border border-slate-200 hover:border-indigo-400 rounded-lg text-slate-700"
                                                            title="Duplicar (Ctrl+D)"
                                                        >
                                                            <Copy size={13} />
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteElement(activeElement.id)}
                                                            className="p-1.5 bg-white border border-red-200 hover:bg-red-50 rounded-lg text-red-500"
                                                            title="Excluir (Del)"
                                                        >
                                                            <Trash2 size={13} />
                                                        </button>
                                                    </div>

                                                    {/* Nome do elemento */}
                                                    <div>
                                                        <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Nome da Camada</label>
                                                        <input
                                                            type="text"
                                                            value={activeElement.label}
                                                            onChange={e => handleElementChange(activeElement.id, { label: e.target.value }, false)}
                                                            className="w-full p-2 border border-slate-200 rounded-lg text-xs font-bold bg-white"
                                                        />
                                                    </div>

                                                    {/* Conteúdo de Texto + Variáveis Dinâmicas */}
                                                    {activeElement.type === 'text' && (
                                                        <div>
                                                            <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Texto / Conteúdo</label>
                                                            <textarea
                                                                rows={2}
                                                                value={activeElement.content || ''}
                                                                onChange={e => handleElementChange(activeElement.id, { content: e.target.value }, false)}
                                                                className="w-full p-2 border border-slate-200 rounded-lg text-xs font-medium bg-white resize-none"
                                                                placeholder="Digite o texto ou insira uma variável abaixo..."
                                                            />
                                                            <div className="flex flex-wrap gap-1 mt-1.5">
                                                                {DYNAMIC_VARIABLES.map(v => (
                                                                    <button
                                                                        key={v.token}
                                                                        type="button"
                                                                        onClick={() => handleElementChange(activeElement.id, { content: v.token })}
                                                                        className="px-1.5 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded text-[10px] font-bold border border-indigo-100 transition-colors"
                                                                        title={`Inserir ${v.token} (Ex: ${v.sample})`}
                                                                    >
                                                                        {v.label}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Posição X / Y + Camada zIndex */}
                                                    <div className="grid grid-cols-3 gap-2">
                                                        <div>
                                                            <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Pos X</label>
                                                            <input
                                                                type="number"
                                                                value={activeElement.x}
                                                                onChange={e => handleElementChange(activeElement.id, { x: parseInt(e.target.value) || 0 })}
                                                                className="w-full p-2 border border-slate-200 rounded-lg text-xs font-mono font-bold bg-white"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Pos Y</label>
                                                            <input
                                                                type="number"
                                                                value={activeElement.y}
                                                                onChange={e => handleElementChange(activeElement.id, { y: parseInt(e.target.value) || 0 })}
                                                                className="w-full p-2 border border-slate-200 rounded-lg text-xs font-mono font-bold bg-white"
                                                            />
                                                        </div>
                                                        <div>
                                                            <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Camada</label>
                                                            <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
                                                                <button
                                                                    onClick={() => handleElementChange(activeElement.id, { zIndex: Math.max(0, activeElement.zIndex - 1) })}
                                                                    className="p-2 hover:bg-slate-100 text-slate-600"
                                                                    title="Enviar para trás"
                                                                >
                                                                    <ArrowDown size={12} />
                                                                </button>
                                                                <span className="flex-1 text-center text-xs font-mono font-bold">{activeElement.zIndex}</span>
                                                                <button
                                                                    onClick={() => handleElementChange(activeElement.id, { zIndex: activeElement.zIndex + 1 })}
                                                                    className="p-2 hover:bg-slate-100 text-slate-600"
                                                                    title="Trazer para frente"
                                                                >
                                                                    <ArrowUp size={12} />
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {activeElement.type === 'text' && (
                                                        <>
                                                            <div className="grid grid-cols-2 gap-2">
                                                                <div>
                                                                    <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Fonte (pt)</label>
                                                                    <input
                                                                        type="number"
                                                                        value={activeElement.fontSize || 40}
                                                                        onChange={e => handleElementChange(activeElement.id, { fontSize: parseInt(e.target.value) || 12 })}
                                                                        className="w-full p-2 border border-slate-200 rounded-lg text-xs font-bold bg-white"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Cor</label>
                                                                    <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg p-1">
                                                                        <input
                                                                            type="color"
                                                                            value={activeElement.color || '#FFFFFF'}
                                                                            onChange={e => handleElementChange(activeElement.id, { color: e.target.value })}
                                                                            className="w-7 h-7 border-none cursor-pointer rounded"
                                                                        />
                                                                        <span className="text-[10px] font-mono font-bold text-slate-600 uppercase">{activeElement.color}</span>
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div>
                                                                <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Alinhamento</label>
                                                                <div className="flex p-1 bg-white border border-slate-200 rounded-xl">
                                                                    {(['left', 'center', 'right'] as const).map(a => (
                                                                        <button
                                                                            key={a}
                                                                            onClick={() => handleElementChange(activeElement.id, { align: a })}
                                                                            className={`flex-1 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all ${
                                                                                activeElement.align === a ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:bg-slate-50'
                                                                            }`}
                                                                        >
                                                                            {a === 'left' ? 'Esq' : a === 'center' ? 'Centro' : 'Dir'}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </div>

                                                            <div>
                                                                <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Tipografia ({AVAILABLE_FONTS.length} fontes)</label>
                                                                <select
                                                                    value={activeElement.fontFamily || 'Roboto'}
                                                                    onChange={e => handleElementChange(activeElement.id, { fontFamily: e.target.value })}
                                                                    className="w-full p-2 border border-slate-200 rounded-lg text-xs font-bold bg-white"
                                                                >
                                                                    {AVAILABLE_FONTS.map(f => (
                                                                        <option key={f.value} value={f.value}>{f.label}</option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                        </>
                                                    )}

                                                    {activeElement.type === 'image' && (
                                                        <>
                                                            <div className="grid grid-cols-2 gap-2">
                                                                <div>
                                                                    <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Largura (px)</label>
                                                                    <input
                                                                        type="number"
                                                                        value={activeElement.width || 200}
                                                                        onChange={e => handleElementChange(activeElement.id, { width: parseInt(e.target.value) || 40 })}
                                                                        className="w-full p-2 border border-slate-200 rounded-lg text-xs font-bold bg-white"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <label className="text-[10px] font-black text-slate-500 uppercase block mb-0.5">Altura (px)</label>
                                                                    <input
                                                                        type="number"
                                                                        value={activeElement.height || 200}
                                                                        onChange={e => handleElementChange(activeElement.id, { height: parseInt(e.target.value) || 40 })}
                                                                        className="w-full p-2 border border-slate-200 rounded-lg text-xs font-bold bg-white"
                                                                    />
                                                                </div>
                                                            </div>

                                                            <div>
                                                                <div className="flex items-center justify-between mb-1">
                                                                    <label className="text-[10px] font-black text-slate-500 uppercase">Borda Arredondada</label>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleElementChange(activeElement.id, {
                                                                            borderRadius: Math.round(Math.min(activeElement.width || 200, activeElement.height || 200) / 2)
                                                                        })}
                                                                        className="text-[10px] font-bold text-indigo-600 hover:underline"
                                                                    >
                                                                        Deixar Redonda
                                                                    </button>
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <input
                                                                        type="range"
                                                                        min={0}
                                                                        max={500}
                                                                        value={activeElement.borderRadius || 0}
                                                                        onChange={e => handleElementChange(activeElement.id, { borderRadius: parseInt(e.target.value) || 0 }, false)}
                                                                        className="flex-1 accent-indigo-600"
                                                                    />
                                                                    <span className="text-xs font-mono font-bold text-slate-600 w-10 text-right">{activeElement.borderRadius || 0}px</span>
                                                                </div>
                                                            </div>

                                                            {(activeElement.content === 'custom_image' || activeElement.content?.startsWith('http')) && (
                                                                <div>
                                                                    <label className="text-[10px] font-black text-slate-500 uppercase block mb-1">Arquivo de Imagem</label>
                                                                    <label className="w-full cursor-pointer bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 rounded-lg py-2 flex items-center justify-center gap-2 text-xs font-bold">
                                                                        <Upload size={13} /> Trocar Imagem
                                                                        <input
                                                                            type="file"
                                                                            className="hidden"
                                                                            accept="image/*"
                                                                            onChange={e => {
                                                                                const f = e.target.files?.[0];
                                                                                if (f) handleCustomImageUpload(activeElement.id, f);
                                                                            }}
                                                                        />
                                                                    </label>
                                                                </div>
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div className="p-3 border-t border-slate-200 bg-slate-50 shrink-0">
                                    <button
                                        onClick={resetTemplate}
                                        className="w-full py-2 bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                                    >
                                        <RotateCcw size={13} /> Restaurar Padrão
                                    </button>
                                </div>
                            </div>

                            {/* Área do Canvas */}
                            <div
                                ref={canvasContainerRef}
                                onClick={() => setActiveElementId(null)}
                                className="flex-1 overflow-auto bg-slate-200/90 flex items-center justify-center p-10 relative"
                            >
                                {loading && (
                                    <div className="absolute inset-0 bg-slate-900/15 backdrop-blur-xs flex items-center justify-center z-50">
                                        <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                                    </div>
                                )}

                                {/* Wrapper com dimensão exata já escalada (sem distorção de drag!) */}
                                <div
                                    className="bg-white shadow-2xl relative overflow-hidden select-none shrink-0 ring-1 ring-slate-900/10"
                                    style={{
                                        width: CANVAS_WIDTH * zoom,
                                        height: CANVAS_HEIGHT * zoom,
                                    }}
                                    onClick={e => e.stopPropagation()}
                                >
                                    {/* Background */}
                                    <div className="absolute inset-0 bg-slate-300 flex items-center justify-center text-slate-400 pointer-events-none">
                                        {bgImage ? (
                                            <img src={bgImage} className="w-full h-full object-cover" alt="Background" />
                                        ) : (
                                            <div className="text-center font-black opacity-30 text-lg uppercase px-4">
                                                {templateName}<br />Envie um fundo
                                            </div>
                                        )}
                                    </div>

                                    {/* Guias de centro */}
                                    {showGuides && (
                                        <>
                                            <div
                                                className={`absolute top-0 bottom-0 left-1/2 -translate-x-1/2 pointer-events-none z-[90] transition-opacity ${
                                                    snapGuides.x ? 'w-[2px] bg-pink-500 opacity-100' : 'w-px border-l border-dashed border-cyan-400/50 opacity-70'
                                                }`}
                                            />
                                            <div
                                                className={`absolute left-0 right-0 top-1/2 -translate-y-1/2 pointer-events-none z-[90] transition-opacity ${
                                                    snapGuides.y ? 'h-[2px] bg-pink-500 opacity-100' : 'h-px border-t border-dashed border-cyan-400/50 opacity-70'
                                                }`}
                                            />
                                        </>
                                    )}

                                    {/* Elementos */}
                                    {sortedElements.map(el => {
                                        const isSelected = activeElementId === el.id;
                                        const displayText = showSampleData ? replaceSampleVariables(el.content) : el.content;
                                        const calibratedFontSize = el.fontSize ? el.fontSize * GD_PT_TO_PX * zoom : undefined;

                                        return (
                                            <div
                                                key={el.id}
                                                onPointerDown={e => startDragElement(e, el)}
                                                onClick={e => { e.stopPropagation(); setActiveElementId(el.id); }}
                                                className={`absolute cursor-move group ${
                                                    isSelected ? 'ring-2 ring-indigo-500 ring-offset-1' : 'hover:ring-1 hover:ring-indigo-400/80'
                                                }`}
                                                style={{
                                                    left: el.x * zoom,
                                                    top: el.y * zoom,
                                                    width: el.width ? el.width * zoom : 'auto',
                                                    height: el.height ? el.height * zoom : 'auto',
                                                    fontSize: calibratedFontSize,
                                                    color: el.color,
                                                    fontFamily: el.fontFamily || 'Arial',
                                                    textAlign: el.align || 'left',
                                                    transform: el.type === 'text'
                                                        ? `translate(${el.align === 'left' ? '0' : el.align === 'right' ? '-100%' : '-50%'}, -50%)`
                                                        : 'translate(-50%, -50%)',
                                                    whiteSpace: 'pre',
                                                    lineHeight: 1.5,
                                                    zIndex: isSelected ? 80 : el.zIndex,
                                                    touchAction: 'none',
                                                }}
                                            >
                                                {el.type === 'image' ? (
                                                    <div
                                                        className="w-full h-full bg-slate-200/40 border border-dashed border-white/50 flex items-center justify-center relative overflow-hidden"
                                                        style={{ borderRadius: (el.borderRadius || 0) * zoom }}
                                                    >
                                                        {el.content === 'player_photo' ? (
                                                            <img src="https://ui-avatars.com/api/?name=Carlos+Silva&background=4f46e5&color=fff&size=512" className="w-full h-full object-cover pointer-events-none" alt="Atleta" />
                                                        ) : el.content?.includes('http') || el.content?.includes('data:image') ? (
                                                            <img src={el.content} className="w-full h-full object-contain pointer-events-none" alt={el.label} />
                                                        ) : (
                                                            <div className="text-center px-2">
                                                                <Award className="w-6 h-6 mx-auto text-slate-600/70" />
                                                                <span className="text-[10px] font-bold text-slate-700 block">{el.label}</span>
                                                            </div>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="pointer-events-none">{displayText}</span>
                                                )}

                                                {/* Tag de coordenadas */}
                                                {isSelected && (
                                                    <div className="absolute -top-6 left-0 bg-indigo-600 text-white text-[10px] font-mono px-1.5 py-0.5 rounded whitespace-nowrap pointer-events-none shadow">
                                                        {el.label} ({el.x}, {el.y})
                                                    </div>
                                                )}

                                                {/* Alça de redimensionamento para imagens */}
                                                {isSelected && el.type === 'image' && (
                                                    <div
                                                        onPointerDown={e => startResizeImage(e, el)}
                                                        className="absolute -bottom-2 -right-2 w-4 h-4 bg-white border-2 border-indigo-600 rounded-full cursor-nwse-resize shadow-md z-50"
                                                        title="Arraste para redimensionar (segure Shift para manter proporção)"
                                                    />
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Modal de Prévia Real (Renderizada pelo PHP GD do Servidor) */}
            {serverPreviewUrl && (
                <div
                    className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setServerPreviewUrl(null)}
                >
                    <div
                        className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[92vh]"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                            <div>
                                <h3 className="font-black text-slate-900 text-sm uppercase">Prévia Real (Servidor PHP GD)</h3>
                                <p className="text-[11px] text-slate-500">Exatamente como a arte será gerada em produção</p>
                            </div>
                            <button onClick={() => setServerPreviewUrl(null)} className="p-2 hover:bg-slate-100 rounded-xl text-slate-500">
                                <X size={18} />
                            </button>
                        </div>

                        <div className="p-4 bg-slate-100 flex-1 overflow-auto flex items-center justify-center">
                            <img src={serverPreviewUrl} alt="Prévia Real" className="max-h-[70vh] w-auto rounded-xl shadow-lg" />
                        </div>

                        <div className="p-4 border-t border-slate-100 flex gap-2">
                            <a
                                href={serverPreviewUrl}
                                download={`previa-${templateName.toLowerCase().replace(/\s+/g, '-')}.jpg`}
                                className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                            >
                                <Download size={15} /> Baixar Prévia
                            </a>
                            <button
                                onClick={() => setServerPreviewUrl(null)}
                                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-xs transition-colors"
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
