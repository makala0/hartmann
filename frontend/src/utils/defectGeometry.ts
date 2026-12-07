import type { Defect } from '../types';

export type StationNumber = 1 | 2 | 3;
export const STATIONS: StationNumber[] = [1, 2, 3];

export type OverlayUnits = 'PIXELS' | 'RATIO';
export type OverlayAnchor = 'CENTER' | 'TOP_LEFT';

/** How the coordinates of one station's defects map onto its stored image. */
export interface StationOverlayConfig {
    units: OverlayUnits;
    anchor: OverlayAnchor;
    mirrorX: boolean;
    mirrorY: boolean;
}

export type DefectOverlayConfig = Record<StationNumber, StationOverlayConfig>;

export const DEFAULT_STATION_OVERLAY: StationOverlayConfig = {
    units: 'PIXELS',
    anchor: 'CENTER',
    mirrorX: false,
    mirrorY: false,
};

export const DEFAULT_DEFECT_OVERLAY_CONFIG: DefectOverlayConfig = {
    1: DEFAULT_STATION_OVERLAY,
    2: DEFAULT_STATION_OVERLAY,
    3: DEFAULT_STATION_OVERLAY,
};

export interface ImageSize {
    width: number;
    height: number;
}

export interface DefectBox {
    left: number;
    top: number;
    width: number;
    height: number;
}

/** Smallest marker drawn, in image pixels, so that tiny defects stay visible. */
export const DEFECT_MIN_MARKER_SIZE = 6;

export const toFiniteNumber = (value: unknown): number | null => {
    if (typeof value === 'number') {
        return Number.isFinite(value) ? value : null;
    }

    if (typeof value === 'string') {
        const normalizedValue = value.trim().replace(',', '.');

        if (normalizedValue === '') {
            return null;
        }

        const parsedValue = Number(normalizedValue);
        return Number.isFinite(parsedValue) ? parsedValue : null;
    }

    return null;
};

/** Accepts exactly "1", "ST1", "S1", "Station 1" (any case, optional separator); anything else is unknown. */
export const parseStation = (station: string | null | undefined): StationNumber | null => {
    const match = (station ?? '').trim().match(/^(?:st(?:ation)?|s)?[\s_-]*([123])$/i);
    return match ? (Number(match[1]) as StationNumber) : null;
};

export interface GroupedDefects {
    byStation: Record<StationNumber, Defect[]>;
    unassigned: Defect[];
}

export const groupDefectsByStation = (defects: Defect[] | null | undefined): GroupedDefects => {
    const grouped: GroupedDefects = { byStation: { 1: [], 2: [], 3: [] }, unassigned: [] };

    (defects || []).forEach((defect) => {
        const station = parseStation(defect.station);

        if (station) {
            grouped.byStation[station].push(defect);
        } else {
            grouped.unassigned.push(defect);
        }
    });

    return grouped;
};

/**
 * Converts a stored defect into a box in image pixels, exactly as configured for its station.
 * Returns null when the defect has no usable numbers. The box may lie partly or fully outside the image.
 */
export const computeDefectBox = (
    defect: Defect,
    imageSize: ImageSize,
    config: StationOverlayConfig,
): DefectBox | null => {
    const positionX = toFiniteNumber(defect.positionX);
    const positionY = toFiniteNumber(defect.positionY);
    const rawWidth = toFiniteNumber(defect.width);
    const rawHeight = toFiniteNumber(defect.height);

    if (positionX === null || positionY === null || rawWidth === null || rawHeight === null
        || rawWidth < 0 || rawHeight < 0) {
        return null;
    }

    const scaleX = config.units === 'RATIO' ? imageSize.width : 1;
    const scaleY = config.units === 'RATIO' ? imageSize.height : 1;
    const width = rawWidth * scaleX;
    const height = rawHeight * scaleY;
    let left = positionX * scaleX - (config.anchor === 'CENTER' ? width / 2 : 0);
    let top = positionY * scaleY - (config.anchor === 'CENTER' ? height / 2 : 0);

    if (config.mirrorX) {
        left = imageSize.width - left - width;
    }

    if (config.mirrorY) {
        top = imageSize.height - top - height;
    }

    return { left, top, width, height };
};

export const isBoxInsideImage = (box: DefectBox, imageSize: ImageSize): boolean => (
    box.left < imageSize.width
    && box.top < imageSize.height
    && box.left + box.width > 0
    && box.top + box.height > 0
);

/**
 * Box that is actually drawn: clipped to the image and enlarged around its centre to the minimum
 * marker size. Returns null for a box entirely outside the image, so wrong data is not hidden at an edge.
 */
export const toDrawableBox = (
    box: DefectBox,
    imageSize: ImageSize,
    minMarkerSize = DEFECT_MIN_MARKER_SIZE,
): DefectBox | null => {
    const isPoint = box.width === 0 && box.height === 0;

    if (!isPoint && !isBoxInsideImage(box, imageSize)) {
        return null;
    }

    if (isPoint && (box.left < 0 || box.top < 0 || box.left > imageSize.width || box.top > imageSize.height)) {
        return null;
    }

    const left = Math.max(0, box.left);
    const top = Math.max(0, box.top);
    const right = Math.min(imageSize.width, box.left + box.width);
    const bottom = Math.min(imageSize.height, box.top + box.height);

    return {
        ...expandToMinimum(left, right, imageSize.width, minMarkerSize, 'left', 'width'),
        ...expandToMinimum(top, bottom, imageSize.height, minMarkerSize, 'top', 'height'),
    } as DefectBox;
};

const expandToMinimum = <S extends 'left' | 'top', L extends 'width' | 'height'>(
    start: number,
    end: number,
    max: number,
    minSize: number,
    startKey: S,
    lengthKey: L,
) => {
    const size = Math.min(max, Math.max(end - start, minSize));
    const center = (start + end) / 2;
    const clampedStart = Math.min(Math.max(center - size / 2, 0), max - size);

    return { [startKey]: clampedStart, [lengthKey]: size } as Record<S | L, number>;
};

export interface Point {
    x: number;
    y: number;
}

export interface DefectArrow {
    /** Start of the arrow, away from the defect. */
    tail: Point;
    /** Tip of the arrow, just outside the defect box. */
    head: Point;
    lineWidth: number;
    headLength: number;
}

/** A defect is small when its larger side is below this fraction of the image's shorter side. */
export const SMALL_DEFECT_RATIO = 0.04;
const ARROW_LENGTH_RATIO = 0.12;
const ARROW_GAP_RATIO = 0.015;
const ARROW_LINE_WIDTH_RATIO = 0.008;

export const isSmallDefect = (box: DefectBox, imageSize: ImageSize): boolean => (
    Math.max(box.width, box.height) < SMALL_DEFECT_RATIO * Math.min(imageSize.width, imageSize.height)
);

/**
 * Arrow pointing at a small (drawn) defect box, so it can be found quickly on a scaled-down image.
 * The arrow comes from the direction of the image centre, so it stays inside the image.
 * Returns null for defects that are not small.
 */
export const computeDefectArrow = (box: DefectBox, imageSize: ImageSize): DefectArrow | null => {
    if (!isSmallDefect(box, imageSize)) {
        return null;
    }

    const minDimension = Math.min(imageSize.width, imageSize.height);
    const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    let directionX = imageSize.width / 2 - center.x;
    let directionY = imageSize.height / 2 - center.y;
    let distance = Math.hypot(directionX, directionY);

    if (distance < 1) {
        // Defect in the image centre: arrow from the upper left.
        directionX = -1;
        directionY = -1;
        distance = Math.SQRT2;
    }

    directionX /= distance;
    directionY /= distance;

    const gap = Math.hypot(box.width, box.height) / 2 + ARROW_GAP_RATIO * minDimension;
    const length = ARROW_LENGTH_RATIO * minDimension;
    const clampPoint = (point: Point): Point => ({
        x: Math.min(Math.max(point.x, 0), imageSize.width),
        y: Math.min(Math.max(point.y, 0), imageSize.height),
    });
    const lineWidth = Math.max(2, ARROW_LINE_WIDTH_RATIO * minDimension);

    return {
        head: clampPoint({ x: center.x + directionX * gap, y: center.y + directionY * gap }),
        tail: clampPoint({ x: center.x + directionX * (gap + length), y: center.y + directionY * (gap + length) }),
        lineWidth,
        headLength: lineWidth * 4,
    };
};
