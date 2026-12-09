// 展示台讀使用者選的檔案（材質貼圖、環境全景圖）。只在瀏覽器裡用；讀不了就丟帶中文說明的錯誤，由呼叫端顯示

const decode = file => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('讀不到這張圖')); };
    img.src = url;
});

// 縮成最長邊 max 像素的畫布（手機上太大的圖會吃光記憶體，貼在商品上也用不到那麼細）
function shrink(img, max) {
    const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
}

// 材質貼圖：回傳畫布（最長邊 1024）
export async function readSurfaceMap(file) {
    return shrink(await decode(file), 1024);
}
