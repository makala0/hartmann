import type { Defect } from '../types';
import {
    computeDefectBox,
    DEFAULT_STATION_OVERLAY,
    groupDefectsByStation,
    parseStation,
    StationOverlayConfig,
    toDrawableBox,
} from './defectGeometry';

const image = { width: 2000, height: 1000 };

const defect = (values: Partial<Defect>): Defect => ({
    id: 1,
    itemId: 'ITEM-1',
    positionX: 0,
    positionY: 0,
    width: 0,
    height: 0,
    station: 'ST1',
    type: 'A',
    ...values,
});

const config = (values: Partial<StationOverlayConfig> = {}): StationOverlayConfig => ({
    ...DEFAULT_STATION_OVERLAY,
    ...values,
});

describe('parseStation', () => {
    it.each([
        ['1', 1], ['ST1', 1], ['st2', 2], ['S3', 3], ['Station 2', 2], ['station_3', 3], [' ST-1 ', 1],
    ])('recognizes %p as station %p', (value, expected) => {
        expect(parseStation(value)).toBe(expected);
    });

    it.each(['11', 'ST21', '0', '4', 'cam1', '', null, undefined])('rejects %p', (value) => {
        expect(parseStation(value as string)).toBeNull();
    });
});

describe('groupDefectsByStation', () => {
    it('keeps unrecognized stations visible as unassigned', () => {
        const grouped = groupDefectsByStation([
            defect({ id: 1, station: 'ST1' }),
            defect({ id: 2, station: '3' }),
            defect({ id: 3, station: 'ST21' }),
        ]);

        expect(grouped.byStation[1].map((d) => d.id)).toEqual([1]);
        expect(grouped.byStation[2]).toEqual([]);
        expect(grouped.byStation[3].map((d) => d.id)).toEqual([2]);
        expect(grouped.unassigned.map((d) => d.id)).toEqual([3]);
    });
});

describe('computeDefectBox', () => {
    it('treats small pixel coordinates as pixels, not percentages or ratios', () => {
        expect(computeDefectBox(defect({ positionX: 60, positionY: 0.5, width: 40, height: 20 }), image, config()))
            .toEqual({ left: 40, top: -9.5, width: 40, height: 20 });
    });

    it('uses the same units for position and size', () => {
        expect(computeDefectBox(defect({ positionX: 50, positionY: 50, width: 100, height: 100 }), image, config()))
            .toEqual({ left: 0, top: 0, width: 100, height: 100 });
    });

    it('supports top-left anchor', () => {
        expect(computeDefectBox(defect({ positionX: 10, positionY: 20, width: 30, height: 40 }), image,
            config({ anchor: 'TOP_LEFT' })))
            .toEqual({ left: 10, top: 20, width: 30, height: 40 });
    });

    it('supports ratio units', () => {
        expect(computeDefectBox(defect({ positionX: 0.5, positionY: 0.5, width: 0.1, height: 0.2 }), image,
            config({ units: 'RATIO' })))
            .toEqual({ left: 900, top: 400, width: 200, height: 200 });
    });

    it('mirrors horizontally and vertically', () => {
        expect(computeDefectBox(defect({ positionX: 10, positionY: 20, width: 30, height: 40 }), image,
            config({ anchor: 'TOP_LEFT', mirrorX: true, mirrorY: true })))
            .toEqual({ left: 1960, top: 940, width: 30, height: 40 });
    });

    it('accepts numeric strings with a decimal comma', () => {
        expect(computeDefectBox(defect({ positionX: '100,5', positionY: '200', width: '1', height: '1' }), image,
            config({ anchor: 'TOP_LEFT' })))
            .toEqual({ left: 100.5, top: 200, width: 1, height: 1 });
    });

    it.each([
        { positionX: null }, { positionY: 'abc' }, { width: -1 }, { height: undefined },
    ])('rejects unusable values %p', (values) => {
        expect(computeDefectBox(defect({ positionX: 1, positionY: 1, width: 1, height: 1, ...values }), image,
            config())).toBeNull();
    });
});

describe('toDrawableBox', () => {
    it('keeps a box inside the image unchanged', () => {
        expect(toDrawableBox({ left: 100, top: 200, width: 50, height: 60 }, image))
            .toEqual({ left: 100, top: 200, width: 50, height: 60 });
    });

    it('clips a box overlapping the edge instead of moving it', () => {
        expect(toDrawableBox({ left: 1980, top: -10, width: 40, height: 30 }, image))
            .toEqual({ left: 1980, top: 0, width: 20, height: 20 });
    });

    it('does not draw a box entirely outside the image', () => {
        expect(toDrawableBox({ left: 2100, top: 10, width: 40, height: 30 }, image)).toBeNull();
        expect(toDrawableBox({ left: -50, top: 10, width: 40, height: 30 }, image)).toBeNull();
    });

    it('enlarges tiny defects to a visible marker around their centre', () => {
        expect(toDrawableBox({ left: 100, top: 100, width: 2, height: 2 }, image, 6))
            .toEqual({ left: 98, top: 98, width: 6, height: 6 });
        expect(toDrawableBox({ left: 500, top: 500, width: 0, height: 0 }, image, 6))
            .toEqual({ left: 497, top: 497, width: 6, height: 6 });
    });
});
