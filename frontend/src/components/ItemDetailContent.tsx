import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Badge,
    Card,
    Checkbox,
    Col,
    Descriptions,
    Divider,
    Image,
    Row,
    Space,
    Spin,
    Switch,
    Table,
    Tag,
    Typography,
    message,
    Modal
} from 'antd';
import { AlertOutlined, CameraOutlined, CheckCircleOutlined, CloseCircleOutlined, ExclamationCircleOutlined, ToolOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import apiClient from '../api/client';
import { useDefectOverlayConfig } from '../api/defectOverlayConfig';
import ItemCommentEditor from './ItemCommentEditor';
import ItemPrioritySummary from './ItemPrioritySummary';
import type { Defect, Item } from '../types';
import { getImageUrl } from '../utils/imageUtils';
import {
    computeDefectBox,
    DefectBox,
    groupDefectsByStation,
    ImageSize,
    STATIONS,
    StationOverlayConfig,
    toDrawableBox,
} from '../utils/defectGeometry';
import { useLanguage } from '../i18n/LanguageContext';
import { CRITICAL_NOTIFICATIONS_CHANGED_EVENT } from './CriticalNotificationsBanner';

const { Text } = Typography;

const isPositiveFinite = (value: number) => Number.isFinite(value) && value > 0;

const DEFECT_STROKE_COLOR = '#ff1f1f';
const DEFECT_FILL_COLOR = 'rgba(255, 31, 31, 0.12)';

const drawDefectBox = (context: CanvasRenderingContext2D, box: DefectBox) => {
    context.save();
    context.strokeStyle = DEFECT_STROKE_COLOR;
    context.fillStyle = DEFECT_FILL_COLOR;
    context.lineWidth = Math.max(1, Math.min(4, Math.min(box.width, box.height) / 5));
    context.fillRect(box.left, box.top, box.width, box.height);
    context.strokeRect(box.left, box.top, box.width, box.height);
    context.restore();
};

const createDefectImageUrl = (
    image: HTMLImageElement,
    imageSize: ImageSize,
    boxes: DefectBox[],
): string => {
    const canvas = document.createElement('canvas');
    canvas.width = imageSize.width;
    canvas.height = imageSize.height;

    const context = canvas.getContext('2d');

    if (!context) {
        return image.src;
    }

    context.drawImage(image, 0, 0, imageSize.width, imageSize.height);
    boxes.forEach((box) => drawDefectBox(context, box));

    return canvas.toDataURL('image/png');
};

const getDrawableBoxes = (defects: Defect[], imageSize: ImageSize, config: StationOverlayConfig) => {
    const boxes: DefectBox[] = [];
    let skipped = 0;

    defects.forEach((defect) => {
        const box = computeDefectBox(defect, imageSize, config);
        const drawable = box && toDrawableBox(box, imageSize);

        if (drawable) {
            boxes.push(drawable);
        } else {
            skipped += 1;
        }
    });

    return { boxes, skipped };
};

const SafeImage: React.FC<{
    imagePath: string;
    alt: string;
    height?: number | string;
    preview?: boolean;
    defects?: Defect[];
    overlayConfig?: StationOverlayConfig | null;
    onImageSize?: (size: ImageSize | null) => void;
}> = ({ imagePath, alt, height = 200, preview = true, defects, overlayConfig, onImageSize }) => {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [renderedImageUrl, setRenderedImageUrl] = useState<string | null>(null);
    const imageUrl = getImageUrl(imagePath);
    const { t } = useLanguage();

    useEffect(() => {
        if (!imageUrl) {
            setLoading(false);
            setRenderedImageUrl(null);
            onImageSize?.(null);
            return;
        }

        let cancelled = false;
        const image = new window.Image();

        if (isCrossOriginUrl(imageUrl)) {
            image.crossOrigin = 'use-credentials';
        }

        setLoading(true);
        setError(false);
        setRenderedImageUrl(null);

        image.onload = () => {
            if (cancelled) {
                return;
            }

            const imageSize = { width: image.naturalWidth, height: image.naturalHeight };
            const hasSize = isPositiveFinite(imageSize.width) && isPositiveFinite(imageSize.height);
            onImageSize?.(hasSize ? imageSize : null);

            if (!hasSize || !overlayConfig || !defects || defects.length === 0) {
                setRenderedImageUrl(imageUrl);
                setLoading(false);
                return;
            }

            const { boxes, skipped } = getDrawableBoxes(defects, imageSize, overlayConfig);

            if (skipped > 0) {
                console.warn(`${alt}: ${skipped} defect(s) not drawn (invalid data or outside the image).`);
            }

            try {
                setRenderedImageUrl(boxes.length > 0 ? createDefectImageUrl(image, imageSize, boxes) : imageUrl);
            } catch (canvasError) {
                console.error('Failed to render defect overlay:', canvasError);
                setRenderedImageUrl(imageUrl);
            }

            setLoading(false);
        };

        image.onerror = () => {
            if (cancelled) {
                return;
            }

            onImageSize?.(null);
            setError(true);
            setLoading(false);
        };

        image.src = imageUrl;

        return () => {
            cancelled = true;
        };
    }, [imageUrl, defects, overlayConfig, alt, onImageSize]);

    if (!imageUrl || error) {
        return (
            <div
                style={{
                    width: '100%',
                    height,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#f5f5f5',
                    border: '1px dashed #d9d9d9',
                    borderRadius: 6,
                    color: '#999',
                }}
            >
                {t('itemDetail.imageUnavailable')}
            </div>
        );
    }

    return (
        <div style={{ position: 'relative', width: '100%', height }}>
            {loading && (
                <div
                    style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: '#fafafa',
                        zIndex: 1,
                    }}
                >
                    <Spin />
                </div>
            )}
            <Image
                src={renderedImageUrl || imageUrl}
                alt={alt}
                width="100%"
                height={height}
                preview={preview ? { src: renderedImageUrl || imageUrl } : false}
                style={{ objectFit: 'contain', borderRadius: 6, background: '#111' }}
            />
        </div>
    );
};

const isCrossOriginUrl = (url: string): boolean => {
    try {
        return new URL(url, window.location.href).origin !== window.location.origin;
    } catch {
        return false;
    }
};

const formatNumber = (value: unknown): string => {
    if (value === null || value === undefined || value === '') {
        return '–';
    }

    const numeric = Number(value);
    return Number.isFinite(numeric) ? String(Math.round(numeric * 1000) / 1000) : String(value);
};

const formatOverlayConfig = (config: StationOverlayConfig): string => [
    config.units,
    config.anchor,
    config.mirrorX ? 'mirror X' : null,
    config.mirrorY ? 'mirror Y' : null,
].filter(Boolean).join(' · ');

/** Raw stored values next to the computed box, for checking the overlay configuration against real data. */
const DefectDiagnostics: React.FC<{
    defects: Defect[];
    imageSize: ImageSize | null;
    config: StationOverlayConfig | null;
}> = ({ defects, imageSize, config }) => {
    const { t } = useLanguage();

    const rows = defects.map((defect, index) => {
        const box = imageSize && config ? computeDefectBox(defect, imageSize, config) : null;
        const drawable = box && imageSize ? toDrawableBox(box, imageSize) : null;
        let computed = '–';

        if (imageSize && config) {
            computed = !box
                ? t('itemDetail.defectInvalid')
                : !drawable
                    ? t('itemDetail.defectOutside')
                    : `${Math.round(box.left)}, ${Math.round(box.top)} · ${Math.round(box.width)}×${Math.round(box.height)}`;
        }

        return { key: defect.id ?? index, defect, computed, outside: Boolean(box) && !drawable };
    });

    return (
        <Space direction="vertical" size={4} style={{ width: '100%', marginTop: 8 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
                {t('itemDetail.defectImageSize')}: {imageSize ? `${imageSize.width}×${imageSize.height} px` : '–'}
                {' · '}
                {t('itemDetail.defectSettings')}: {config ? formatOverlayConfig(config) : '–'}
            </Text>
            {defects.length === 0 ? (
                <Text type="secondary" style={{ fontSize: 12 }}>{t('itemDetail.defectNone')}</Text>
            ) : (
                <Table
                    size="small"
                    pagination={false}
                    scroll={{ x: true }}
                    dataSource={rows}
                    columns={[
                        { title: 'type', key: 'type', render: (_, row) => row.defect.type },
                        { title: 'station', key: 'station', render: (_, row) => row.defect.station },
                        { title: 'x', key: 'x', render: (_, row) => formatNumber(row.defect.positionX) },
                        { title: 'y', key: 'y', render: (_, row) => formatNumber(row.defect.positionY) },
                        { title: 'w', key: 'w', render: (_, row) => formatNumber(row.defect.width) },
                        { title: 'h', key: 'h', render: (_, row) => formatNumber(row.defect.height) },
                        {
                            title: t('itemDetail.defectComputed'),
                            key: 'computed',
                            render: (_, row) => (row.outside ? <Text type="danger">{row.computed}</Text> : row.computed),
                        },
                    ]}
                />
            )}
        </Space>
    );
};

interface ItemDetailContentProps {
    item: Item;
    onItemChange?: (item: Item) => void;
}

const ItemDetailContent: React.FC<ItemDetailContentProps> = ({ item, onItemChange }) => {
    const [savingFlag, setSavingFlag] = useState<'attentionFlag' | 'criticalFlag' | null>(null);
    const [showDefectDiagnostics, setShowDefectDiagnostics] = useState(false);
    const [imageSizes, setImageSizes] = useState<Record<number, ImageSize | null>>({});
    const overlayConfig = useDefectOverlayConfig();
    const { t } = useLanguage();
    const groupedDefects = useMemo(() => groupDefectsByStation(item.defects), [item.defects]);
    const imageSizeHandlers = useMemo(() => Object.fromEntries(STATIONS.map((station) => [
        station,
        (size: ImageSize | null) => setImageSizes((current) => (
            current[station]?.width === size?.width && current[station]?.height === size?.height
                ? current
                : { ...current, [station]: size }
        )),
    ])) as Record<number, (size: ImageSize | null) => void>, []);
    const unassignedStations = useMemo(() => Array.from(new Set(
        groupedDefects.unassigned.map((defect) => `"${defect.station ?? ''}"`),
    )).join(', '), [groupedDefects]);

    const getStatusColor = (status: string) => {
        switch (status?.toUpperCase()) {
            case 'OK':
                return 'success';
            case 'NOK':
                return 'error';
            case 'REWORK':
                return 'warning';
            default:
                return 'default';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status?.toUpperCase()) {
            case 'OK':
                return <CheckCircleOutlined />;
            case 'NOK':
                return <CloseCircleOutlined />;
            case 'REWORK':
                return <ToolOutlined />;
            default:
                return null;
        }
    };

    const updateFlags = async (flags: Pick<Item, 'attentionFlag' | 'criticalFlag'>, changedFlag: 'attentionFlag' | 'criticalFlag') => {
        setSavingFlag(changedFlag);
        try {
            const response = await apiClient.put<Item>(`/dashboard/item/${item.id}/flags`, flags);
            onItemChange?.(response.data);
            window.dispatchEvent(new Event(CRITICAL_NOTIFICATIONS_CHANGED_EVENT));
            message.success(t('itemDetail.flagSaved'));
        } catch (error) {
            console.error('Failed to update item flags:', error);
            message.error(t('itemDetail.flagSaveFailed'));
        } finally {
            setSavingFlag(null);
        }
    };

    const flagControls = (
        <Card
            size="small"
            title={t('itemDetail.flagsTitle')}
            extra={<Text type="secondary">{t('itemDetail.flagsExtra')}</Text>}
            style={{ borderRadius: 12 }}
            styles={{ body: { padding: 12 } }}
        >

            <Row gutter={[12, 12]}>
                <Col xs={24} sm={12}>
                    <label
                        style={{
                            display: 'flex',
                            gap: 12,
                            alignItems: 'center',
                            minHeight: 72,
                            padding: '12px 14px',
                            border: `1px solid ${item.attentionFlag ? '#faad14' : '#f0f0f0'}`,
                            borderRadius: 12,
                            background: item.attentionFlag ? '#fffbe6' : '#fafafa',
                            cursor: savingFlag === null ? 'pointer' : 'not-allowed',
                            transition: 'all 0.2s ease',
                        }}
                    >
                        <Checkbox
                            checked={item.attentionFlag}
                            disabled={savingFlag !== null}
                            onChange={(event) => updateFlags({
                                attentionFlag: event.target.checked,
                                criticalFlag: item.criticalFlag,
                            }, 'attentionFlag')}
                        />
                        <Space direction="vertical" size={0}>
                            <Text strong><ExclamationCircleOutlined style={{ color: '#d48806' }} /> {t('field.warning')}</Text>
                            <Text type="secondary" style={{ fontSize: 12 }}>{t('itemDetail.warningDescription')}</Text>
                        </Space>
                    </label>
                </Col>
                <Col xs={24} sm={12}>
                    <label
                        style={{
                            display: 'flex',
                            gap: 12,
                            alignItems: 'center',
                            minHeight: 72,
                            padding: '12px 14px',
                            border: `1px solid ${item.criticalFlag ? '#ff4d4f' : '#f0f0f0'}`,
                            borderRadius: 12,
                            background: item.criticalFlag ? '#fff1f0' : '#fafafa',
                            cursor: savingFlag === null ? 'pointer' : 'not-allowed',
                            transition: 'all 0.2s ease',
                        }}
                    >
                        <Checkbox
                            checked={item.criticalFlag}
                            disabled={savingFlag !== null}
                            onChange={(event) => {
                                const nextCriticalFlag = event.target.checked;
                                const saveCriticalFlag = () => updateFlags({
                                    attentionFlag: item.attentionFlag,
                                    criticalFlag: nextCriticalFlag,
                                }, 'criticalFlag');

                                if (nextCriticalFlag && !item.criticalFlag) {
                                    Modal.confirm({
                                        title: t('itemDetail.confirmCriticalTitle'),
                                        content: t('itemDetail.confirmCriticalContent'),
                                        okText: t('itemDetail.confirmCriticalOk'),
                                        cancelText: t('common.cancel'),
                                        okButtonProps: { danger: true },
                                        onOk: saveCriticalFlag,
                                    });
                                    return;
                                }

                                saveCriticalFlag();
                            }}
                        />
                        <Space direction="vertical" size={0}>
                            <Text strong><AlertOutlined style={{ color: '#cf1322' }} /> {t('field.critical')}</Text>
                            <Text type="secondary" style={{ fontSize: 12 }}>{t('itemDetail.criticalDescription')}</Text>
                        </Space>
                    </label>
                </Col>
            </Row>
        </Card>
    );

    return (
        <Row gutter={[24, 24]} align="top">
            <Col xs={24} flex="0 0 560px" style={{ maxWidth: '100%' }}>
                <Space direction="vertical" style={{ width: '100%' }} size="large">
                    <Descriptions title={t('itemDetail.basicInfo')} column={1} size="middle" bordered>
                        <Descriptions.Item label={t('field.itemId')}>
                            <Text code copyable={{ text: item.itemId }}>
                                {item.itemId}
                            </Text>
                        </Descriptions.Item>
                        <Descriptions.Item label={t('field.serialNumber')}>
                            {item.serialNumber}
                        </Descriptions.Item>
                        <Descriptions.Item label={t('field.orderNumber')}>
                            {item.orderNumber}
                        </Descriptions.Item>
                        <Descriptions.Item label={t('field.orderId')}>
                            {item.orderId}
                        </Descriptions.Item>
                        <Descriptions.Item label="SKU">
                            {item.sku}
                        </Descriptions.Item>
                        <Descriptions.Item label="Ref">
                            {item.ref}
                        </Descriptions.Item>
                        <Descriptions.Item label={t('field.inspectionTime')}>
                            {dayjs(item.endInspectionTime).format('DD.MM.YYYY HH:mm:ss')}
                        </Descriptions.Item>
                        <Descriptions.Item label={t('field.camera')}>
                            <Badge count={item.cameraNumber} showZero style={{ backgroundColor: '#108ee9' }}>
                                <CameraOutlined style={{ fontSize: '18px' }} />
                            </Badge>
                        </Descriptions.Item>
                        <Descriptions.Item label={t('field.defectType')}>
                            {item.defectType === 'N/A' || !item.defectType ? (
                                <Text type="secondary">{t('items.noDefect')}</Text>
                            ) : (
                                <Tag color="orange">{item.defectType}</Tag>
                            )}
                        </Descriptions.Item>
                    </Descriptions>
                    <ItemCommentEditor key={item.id} item={item} onItemChange={onItemChange} />

                    <Card title={t('itemDetail.checkResults')} size="small">
                        <div style={{ marginBottom: 16 }}>
                            <Text strong>{t('priority.title')}: </Text>
                            <ItemPrioritySummary priority={item.priority} />
                        </div>
                        <Row gutter={[16, 16]}>
                            {[
                                { num: 1, result: item.station1Result },
                                { num: 2, result: item.station2Result },
                                { num: 3, result: item.station3Result },
                            ].map(({ num, result }) => (
                                <Col span={8} key={num}>
                                    <Card size="small" style={{ textAlign: 'center' }}>
                                        <Text type="secondary">{t('itemDetail.station')} {num}</Text>
                                        <div style={{ marginTop: 8 }}>
                                            <Tag
                                                color={getStatusColor(result)}
                                                icon={getStatusIcon(result)}
                                                style={{ fontSize: '14px', padding: '4px 8px' }}
                                            >
                                                {result}
                                            </Tag>
                                        </div>
                                    </Card>
                                </Col>
                            ))}
                        </Row>
                        <Divider />
                        <div style={{ textAlign: 'center' }}>
                            <Text strong style={{ fontSize: '16px' }}>{t('field.totalResult')}:</Text>
                            <div style={{ marginTop: 8 }}>
                                <Tag
                                    color={getStatusColor(item.totalResult)}
                                    icon={getStatusIcon(item.totalResult)}
                                    style={{ fontSize: '18px', padding: '8px 16px' }}
                                >
                                    {item.totalResult}
                                </Tag>
                            </div>
                        </div>
                    </Card>
                </Space>
            </Col>
            <Col xs={24} flex="1 1 600px" style={{ minWidth: 0 }}>
                <Space direction="vertical" style={{ width: '100%' }} size="large">
                    <Card
                        title={t('itemDetail.stationImages')}
                        size="small"
                        extra={(
                            <Space size={8}>
                                <Text type="secondary" style={{ fontSize: 12 }}>{t('itemDetail.defectDiagnostics')}</Text>
                                <Switch size="small" checked={showDefectDiagnostics} onChange={setShowDefectDiagnostics} />
                            </Space>
                        )}
                    >
                        {groupedDefects.unassigned.length > 0 && (
                            <Alert
                                type="warning"
                                showIcon
                                style={{ marginBottom: 12 }}
                                message={t('itemDetail.unassignedDefects', { count: groupedDefects.unassigned.length })}
                                description={t('itemDetail.unassignedDefectsDescription', { stations: unassignedStations })}
                            />
                        )}
                        <Row gutter={[16, 16]}>
                            {[
                                { label: `${t('itemDetail.station')} 1`, path: item.station1ImagePath, station: 1 as const },
                                { label: `${t('itemDetail.station')} 2`, path: item.station2ImagePath, station: 2 as const },
                                { label: `${t('itemDetail.station')} 3`, path: item.station3ImagePath, station: 3 as const },
                            ].map(({ label, path, station }) => (
                                <Col xs={24} xl={8} key={station}>
                                    <Card size="small" title={label}>
                                        <SafeImage
                                            imagePath={path}
                                            alt={label}
                                            height="clamp(280px, 42vh, 560px)"
                                            preview={true}
                                            defects={groupedDefects.byStation[station]}
                                            overlayConfig={overlayConfig ? overlayConfig[station] : null}
                                            onImageSize={imageSizeHandlers[station]}
                                        />
                                        {showDefectDiagnostics && (
                                            <DefectDiagnostics
                                                defects={groupedDefects.byStation[station]}
                                                imageSize={imageSizes[station] ?? null}
                                                config={overlayConfig ? overlayConfig[station] : null}
                                            />
                                        )}
                                    </Card>
                                </Col>
                            ))}
                        </Row>
                    </Card>
                    {flagControls}
                </Space>
            </Col>
        </Row>
    );
};

export default ItemDetailContent;
