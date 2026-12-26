// 瀏覽器裡的圖片小工具（圖片只在自己的裝置上處理）。取色、版面的算法在 image-palette.js、tile-layout.js。

export function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('無法讀取這張圖片'));
        img.src = src;
    });
}

// 縮成 size × size 取得像素（取色、看四角、算深淺用，不需要保持比例）
export function pixelsOf(img, size = 64) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, size, size);
    return ctx.getImageData(0, 0, size, size).data;
}

// 'dark' 或 'light'：決定上面的字用白色還是黑色
export function imageTone(img) {
    const data = pixelsOf(img, 32);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    return sum / (data.length / 4) / 255 < 0.4 ? 'dark' : 'light';
}

export function pickImageFile() {
    return new Promise(resolve => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/png,image/jpeg,image/webp,image/gif';
        input.onchange = () => resolve(input.files[0] || null);
        input.click();
    });
}
