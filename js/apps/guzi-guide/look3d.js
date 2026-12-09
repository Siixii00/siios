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

// ───── 展示台：視角、燈光、背景 ─────
// 視角：yaw 是左右轉的角度（弧度，0 是正面、π 是背面），pitch 是上下俯仰
export const VIEWS = {
    front: { name: '正面', yaw: 0, pitch: 0 },
    angle: { name: '透視', yaw: 0.7, pitch: 0.3 },
    back: { name: '背面', yaw: Math.PI, pitch: 0 }
};

// 燈光預設：sky 是環境（上下兩色的漸層，亮面與金屬反射的就是它）、key／rim 是主光與輪廓光的顏色、ambient 是環境光的強度。
// 柔光棚就是原本舞台的設定（three-stage.js），不選別的預設就跟以前一樣
export const LIGHTS = {
    studio: { name: '柔光棚', sky: ['#7d726b', '#fff7ee'], key: '#ffffff', rim: '#ffe6d0', ambient: 0.55 },
    warm: { name: '暖日光', sky: ['#8c6a4a', '#fff0d0'], key: '#ffdcae', rim: '#ffb98a', ambient: 0.5 },
    night: { name: '冷調夜景', sky: ['#171c2e', '#7f95c9'], key: '#cfe0ff', rim: '#7fa6ff', ambient: 0.3 }
};
// 滑桿：[最小, 最大, 步進]。env 是環境光的倍率，key 是主光的倍率，azimuth 是主光的方位（度，0 在正前方，負的在左）
export const LOOK_RANGE = { env: [0.2, 2, 0.05], key: [0, 2.5, 0.05], azimuth: [-90, 90, 1] };
// 滑桿：粗糙度與金屬度（0～1），預設是 null＝不動，用商品原本的材質
export const SURFACE_RANGE = { rough: [0.05, 1, 0.01], metal: [0, 1, 0.01] };
// 擺放：單件、掛起來（掛件）、放在桌上（場景），三選一。掛件只有小東西掛得起來（form3d.js 的 hangable），其他商品選了掛件就當單件
export const MOUNTS = [['', '單件'], ['ring', '鑰匙圈'], ['chain', '鏈條'], ['beads', '球鏈'], ['cord', '吊繩'], ['desk', '書桌'], ['dish', '餐盤']];
export const isHang = id => ['ring', 'chain', 'beads', 'cord'].includes(id);
export const isScene = id => id === 'desk' || id === 'dish';
export const CHARM_COLORS = [['#cfd4da', '銀'], ['#d9b04a', '金'], ['#2f3238', '黑'], ['#f2a6b8', '粉']];
// 尺寸：使用者填的毫米數換成相對於原本的倍率，夾在 1/4～4 倍之間；不是正數就當沒改（倍率 1）
export const SIZE_RATIO = [0.25, 4];
export const ratioOf = (nominal, wanted) => (Number.isFinite(wanted) && wanted > 0 && nominal > 0 ? Math.min(SIZE_RATIO[1], Math.max(SIZE_RATIO[0], wanted / nominal)) : 1);

// 展示台記下的設定：燈光與背景（上面）、底材（material，form3d.js 的 MATERIALS 的鍵，空字串是商品原本的）、粗糙度與金屬度、擺放（mount，MOUNTS 的 id）與掛件的顏色（charm）
export const DEFAULT_LOOK = { light: 'studio', env: 1, key: 1, azimuth: 27, bg: '', material: '', rough: null, metal: null, mount: '', charm: CHARM_COLORS[0][0] };
// 預覽背景：第一個（空字串）是原本的格紋，看得出透明的地方
export const BACKGROUNDS = [['', '格紋'], ['#f6efe6', '米白'], ['#ffd9e2', '粉'], ['#d8ecff', '淡藍'], ['#2b2b33', '深灰']];

const clamp = (v, [lo, hi], dflt) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);

// 把使用者調的（預設燈光加三個滑桿）整理成舞台要的設定：不認得的預設退回柔光棚，不是數字的退回預設值，超出範圍的夾回範圍內
export function lightingOf(look = {}) {
    const p = LIGHTS[look.light] || LIGHTS.studio;
    return {
        sky: p.sky, key: p.key, rim: p.rim, ambient: p.ambient,
        envPower: clamp(look.env, LOOK_RANGE.env, DEFAULT_LOOK.env),
        keyPower: clamp(look.key, LOOK_RANGE.key, DEFAULT_LOOK.key),
        azimuth: clamp(look.azimuth, LOOK_RANGE.azimuth, DEFAULT_LOOK.azimuth)
    };
}
