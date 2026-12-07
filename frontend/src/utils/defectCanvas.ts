import { computeDefectArrow, DefectArrow, DefectBox, ImageSize } from './defectGeometry';

const DEFECT_STROKE_COLOR = '#ff1f1f';
const DEFECT_FILL_COLOR = 'rgba(255, 31, 31, 0.12)';

export const drawDefectBox = (context: CanvasRenderingContext2D, box: DefectBox) => {
    context.save();
    context.strokeStyle = DEFECT_STROKE_COLOR;
    context.fillStyle = DEFECT_FILL_COLOR;
    context.lineWidth = Math.max(1, Math.min(4, Math.min(box.width, box.height) / 5));
    context.fillRect(box.left, box.top, box.width, box.height);
    context.strokeRect(box.left, box.top, box.width, box.height);
    context.restore();
};

const ARROW_OUTLINE_COLOR = 'rgba(255, 255, 255, 0.9)';

const traceArrow = (context: CanvasRenderingContext2D, arrow: DefectArrow) => {
    const angle = Math.atan2(arrow.head.y - arrow.tail.y, arrow.head.x - arrow.tail.x);
    const headBaseX = arrow.head.x - Math.cos(angle) * arrow.headLength;
    const headBaseY = arrow.head.y - Math.sin(angle) * arrow.headLength;
    const headHalfWidth = arrow.headLength * 0.6;

    context.beginPath();
    context.moveTo(arrow.tail.x, arrow.tail.y);
    context.lineTo(headBaseX, headBaseY);
    context.stroke();

    context.beginPath();
    context.moveTo(arrow.head.x, arrow.head.y);
    context.lineTo(headBaseX + Math.sin(angle) * headHalfWidth, headBaseY - Math.cos(angle) * headHalfWidth);
    context.lineTo(headBaseX - Math.sin(angle) * headHalfWidth, headBaseY + Math.cos(angle) * headHalfWidth);
    context.closePath();
};

/** Arrow to a small defect; a white outline keeps it visible on both dark and light images. */
export const drawDefectArrow = (context: CanvasRenderingContext2D, arrow: DefectArrow) => {
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';

    context.strokeStyle = ARROW_OUTLINE_COLOR;
    context.lineWidth = arrow.lineWidth * 2;
    traceArrow(context, arrow);
    context.stroke();

    context.strokeStyle = DEFECT_STROKE_COLOR;
    context.fillStyle = DEFECT_STROKE_COLOR;
    context.lineWidth = arrow.lineWidth;
    traceArrow(context, arrow);
    context.fill();

    context.restore();
};

export const createDefectImageUrl = (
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
    boxes.forEach((box) => {
        const arrow = computeDefectArrow(box, imageSize);

        if (arrow) {
            drawDefectArrow(context, arrow);
        }
    });

    return canvas.toDataURL('image/png');
};
