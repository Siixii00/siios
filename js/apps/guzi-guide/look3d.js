// 3D 展示台的設定：純資料，不碰瀏覽器，方便測試。
// 套用的地方在 three-product.js（工藝的材質）與 ui-studio.js（視角、燈光、背景）。

// 工藝在 3D 裡的材質：套在「貼了設計稿圖」的材質上（正面的貼圖板、圓柱的印刷面、公仔的臉、唱片封面…）。
// 2D 畫面已經在圖上畫了一層靜態的光澤（canvas-render 的 paintFinish）；這裡讓材質「隨角度才反光」，轉動時才看得出來。
// 欄位是 MeshPhysicalMaterial 的屬性，另外兩個是自訂的：
//   glitter：為真表示多貼一張細碎的凹凸（亮點）；
//   foil：[強度 0～1, 條紋密度]，隨視角與位置變色的彩虹箔（鐳射、雙閃）。Three.js 內建的幻彩（iridescence）在這種柔和的環境光下幾乎看不出顏色，所以自己做。
// 新增工藝時，測試會要求在這裡也加上。
export const FINISH_LOOK = {
    plain: {},
    glitter: { glitter: true, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.1 },
    laser: { foil: [0.26, 2], metalness: 0.08, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 },
    emboss: { metalness: 0.45, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.5 },
    glow: { emissive: '#fff7a8', emissiveIntensity: 0.55 },
    holo: { glitter: true, foil: [0.34, 2.4], metalness: 0.12, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }
};
export const finishLook = finish => FINISH_LOOK[finish] || FINISH_LOOK.plain;
// 3D 已經用材質做出彩虹箔的工藝（鐳射、雙閃），貼圖就不要再用 2D 畫好的那層靜態漸層：兩層疊起來會把圖洗白。其他工藝兩層並用（閃粉的星點、燙色的金邊、夜光的外暈）
export const bakedFinish = finish => (finishLook(finish).foil ? 'plain' : finish);
