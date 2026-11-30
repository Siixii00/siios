import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rotateBox, bestRarity } from '../../js/apps/arcade/gacha-wish.js';

test('rotateBox：不旋轉就是外框原本的大小', () => {
    assert.deepEqual(rotateBox('none', 390, 844), { w: 390, h: 844, transform: 'none' });
});

test('rotateBox：順時針轉 90°，寬高對調，平移後正好蓋住原本的外框', () => {
    // 畫面變成 844×390；旋轉的原點在左上角，再往右平移外框的寬度，轉完才會落回外框裡
    assert.deepEqual(rotateBox('cw', 390, 844), { w: 844, h: 390, transform: 'translateX(390px) rotate(90deg)' });
});

test('rotateBox：逆時針轉 90°，寬高對調，平移外框的高度', () => {
    assert.deepEqual(rotateBox('ccw', 390, 844), { w: 844, h: 390, transform: 'translateY(844px) rotate(-90deg)' });
});

test('rotateBox：旋轉後一定是橫的（寬大於高），不管外框是直的還是橫的', () => {
    for (const mode of ['cw', 'ccw']) {
        const { w, h } = rotateBox(mode, 390, 844);
        assert.ok(w > h);
    }
});

test('bestRarity：一抽裡最高的稀有度決定流星顏色，沒有東西時當 3★', () => {
    assert.equal(bestRarity([{ rarity: 3 }, { rarity: 5 }, { rarity: 4 }]), 5);
    assert.equal(bestRarity([{ rarity: 3 }, { rarity: 4 }]), 4);
    assert.equal(bestRarity([{ rarity: 3 }]), 3);
    assert.equal(bestRarity([]), 3);
});
