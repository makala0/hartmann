import { useEffect, useState } from 'react';
import apiClient from './client';
import {
    DEFAULT_DEFECT_OVERLAY_CONFIG,
    DEFAULT_STATION_OVERLAY,
    DefectOverlayConfig,
    STATIONS,
    StationOverlayConfig,
} from '../utils/defectGeometry';

let configRequest: Promise<DefectOverlayConfig> | null = null;

const toStationConfig = (value: Partial<StationOverlayConfig> | undefined): StationOverlayConfig => ({
    units: value?.units === 'RATIO' ? 'RATIO' : DEFAULT_STATION_OVERLAY.units,
    anchor: value?.anchor === 'TOP_LEFT' ? 'TOP_LEFT' : DEFAULT_STATION_OVERLAY.anchor,
    mirrorX: value?.mirrorX === true,
    mirrorY: value?.mirrorY === true,
});

export const loadDefectOverlayConfig = (): Promise<DefectOverlayConfig> => {
    if (!configRequest) {
        configRequest = apiClient
            .get<Record<string, Partial<StationOverlayConfig>>>('/dashboard/defect-overlay-config')
            .then(({ data }) => STATIONS.reduce((config, station) => ({
                ...config,
                [station]: toStationConfig(data?.[String(station)]),
            }), {} as DefectOverlayConfig))
            .catch((error) => {
                console.error('Failed to load defect overlay config, using defaults:', error);
                configRequest = null;
                return DEFAULT_DEFECT_OVERLAY_CONFIG;
            });
    }

    return configRequest;
};

/** Overlay configuration from the server; null until loaded, so nothing is drawn with a guessed setup. */
export const useDefectOverlayConfig = (): DefectOverlayConfig | null => {
    const [config, setConfig] = useState<DefectOverlayConfig | null>(null);

    useEffect(() => {
        let cancelled = false;
        loadDefectOverlayConfig().then((loaded) => {
            if (!cancelled) {
                setConfig(loaded);
            }
        });

        return () => {
            cancelled = true;
        };
    }, []);

    return config;
};
