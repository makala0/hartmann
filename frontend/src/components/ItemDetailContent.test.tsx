import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ItemDetailContent from './ItemDetailContent';
import apiClient from '../api/client';
import type { Item } from '../types';

jest.mock('../api/client');
jest.mock('./ItemCommentEditor', () => () => null);
jest.mock('./ItemPrioritySummary', () => () => null);
jest.mock('../i18n/LanguageContext', () => ({
    useLanguage: () => ({
        t: (key: string, replacements?: Record<string, string | number>) => (
            replacements ? `${key} ${Object.values(replacements).join(' ')}` : key
        ),
    }),
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('antd', () => {
    const Box = ({ children, title, extra, message, description }: any) => (
        <div><span>{title}</span><span>{extra}</span><span>{message}</span><span>{description}</span>{children}</div>
    );
    const Descriptions: any = Box;
    Descriptions.Item = Box;
    return {
        Alert: Box, Badge: Box, Card: Box, Col: Box, Descriptions, Divider: () => null, Row: Box, Space: Box,
        Tag: Box, Spin: () => null, Image: () => null, Checkbox: () => null,
        Typography: { Text: Box },
        Switch: ({ checked, onChange }: any) => (
            <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} />
        ),
        Table: ({ dataSource, columns }: any) => (
            <table><tbody>{dataSource.map((row: any) => (
                <tr key={row.key}>{columns.map((column: any) => <td key={column.key}>{column.render(null, row)}</td>)}</tr>
            ))}</tbody></table>
        ),
        message: { success: jest.fn(), error: jest.fn() },
        Modal: { confirm: jest.fn() },
    };
});

const item = {
    id: 7, itemId: 'ITEM-7', serialNumber: 'SN-7', endInspectionTime: '2026-12-01T10:00:00Z',
    sku: 'SKU', ref: 'REF', orderNumber: '1', orderId: '1', cameraNumber: 1, defectType: 'A',
    totalResult: 'NOK', station1Result: 'NOK', station2Result: 'OK', station3Result: 'REWORK',
    station1ImagePath: '', station2ImagePath: '', station3ImagePath: '',
    attentionFlag: false, criticalFlag: false, criticalNotificationSent: true, warningNotificationSent: true,
    defects: [
        { id: 1, itemId: 'ITEM-7', positionX: 60, positionY: 40, width: 20, height: 10, station: 'ST1', type: 'SCRATCH' },
        { id: 2, itemId: 'ITEM-7', positionX: 5, positionY: 5, width: 2, height: 2, station: 'ST3', type: 'DOT' },
        { id: 3, itemId: 'ITEM-7', positionX: 1, positionY: 1, width: 1, height: 1, station: 'CAM9', type: 'LOST' },
    ],
} as Item;

beforeEach(() => {
    (apiClient.get as jest.Mock).mockResolvedValue({ data: {} });
});

test('warns about defects whose station is not recognized', async () => {
    render(<ItemDetailContent item={item} />);

    expect(await screen.findByText('itemDetail.unassignedDefects 1')).toBeInTheDocument();
    expect(screen.getByText('itemDetail.unassignedDefectsDescription "CAM9"')).toBeInTheDocument();
    expect(apiClient.get).toHaveBeenCalledWith('/dashboard/defect-overlay-config');
});

test('shows the raw defect data of each station when diagnostics are switched on', async () => {
    render(<ItemDetailContent item={item} />);
    expect(screen.queryByText('SCRATCH')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch'));

    expect(await screen.findByText('SCRATCH')).toBeInTheDocument();
    expect(screen.getByText('DOT')).toBeInTheDocument();
    expect(screen.queryByText('LOST')).not.toBeInTheDocument();
    expect(screen.getAllByText('itemDetail.defectNone')).toHaveLength(1);
});
