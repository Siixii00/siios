import { GlobalSettingsDB, KeywordSettingsDB, TheaterSettingsDB, SettingsDB } from '../db.js';
import { CATEGORY_PRIORITY_MAP, getCategoryEntries } from './worldbook-parser.js';

function extractWorldbookId(filename) {
    const match = filename.match(/^(.+?)_worldbook\.json$/);
    return match ? match[1] : filename.replace('.json', '');
}

class WorldbookInstaller {
    async scanWorldbooks() {
        const knownWorldbooks = [
            'ivory_tower', '4o', 'gemini31', 'opus', 'claude42', 'claude46',
            'deepseek', 'deepseek2', 'glm', 'kimi', 'kimi25', 'minimax',
            'sonnet', 'grok42', '5.2', 'literary_style', 'intimate',
            'eating', 'mino', 'universal_reset',
            '象牙塔_條件預設', '象牙塔_核心預設', '象牙塔_劇場預設',
            '蛾摩拉_lofter', '蛾摩拉_chat',
            '月讀_theater', '月讀_lofter', '月讀_chat',
            'xeno_male', 'xeno_female', 'xeno_common',
            'toy_male', 'toy_female',
            'outfit_male', 'outfit_female',
            'body_slender', 'body_round', 'body_normal'
        ];
        
        return knownWorldbooks.map(id => ({
            id,
            filename: `${id}_worldbook.json`
        }));
    }
    
    async loadWorldbook(worldbookId) {
        const response = await fetch(`worldbook/${worldbookId}_worldbook.json`);
        if (!response.ok) {
            throw new Error(`無法載入世界書: ${worldbookId}`);
        }
        return await response.json();
    }
    
    _getCategoryEntries(worldbook) {
        return getCategoryEntries(worldbook);
    }

    async checkDuplicates(worldbookId) {
        const worldbook = await this.loadWorldbook(worldbookId);
        const duplicates = [];
        
        const existingGlobal = await GlobalSettingsDB.getAll();
        const existingKeyword = await KeywordSettingsDB.getAll();
        const existingTheater = await TheaterSettingsDB.getAll();
        
        const categories = this._getCategoryEntries(worldbook);
        if (!categories || !Array.isArray(categories)) {
            throw new Error(`世界書結構異常: 找不到 sx_worldbook_* 類別 (categories=${typeof categories})`);
        }
        
        for (const { category, entries, targetDB } of categories) {
            if (!Array.isArray(entries)) {
                throw new Error(`類別 ${category} 的 entries 不是陣列`);
            }
            for (const entry of entries) {
                const name = entry.title || 'Untitled';
                
                if (targetDB === 'global') {
                    const found = existingGlobal.find(e => e.name === name);
                    if (found) {
                        duplicates.push({ name, category, existingId: found.id, type: 'global' });
                    }
                } else if (targetDB === 'keyword') {
                    const found = existingKeyword.find(e => e.name === name);
                    if (found) {
                        duplicates.push({ name, category, existingId: found.id, type: 'keyword' });
                    }
                } else if (targetDB === 'theater') {
                    const found = existingTheater.find(e => e.name === name);
                    if (found) {
                        duplicates.push({ name, category, existingId: found.id, type: 'theater' });
                    }
                }
            }
        }
        
        return { worldbook, duplicates };
    }
    
    // bookId：放進哪本書（新增的與被覆蓋的條目都會放進去；被略過的不動）。沒給就不動 book_id
    async importWorldbook(worldbookId, mode = 'skip', { bookId = null } = {}) {
        const { worldbook, duplicates } = await this.checkDuplicates(worldbookId);
        const inBook = bookId ? { book_id: bookId } : {};

        let imported = 0;
        let skipped = 0;
        
        const categories = this._getCategoryEntries(worldbook);
        if (!categories || !Array.isArray(categories)) {
            throw new Error(`世界書結構異常: 找不到 sx_worldbook_* 類別 (categories=${typeof categories})`);
        }
        
        for (const { category, entries, targetDB } of categories) {
            if (!Array.isArray(entries)) {
                throw new Error(`類別 ${category} 的 entries 不是陣列`);
            }
            const priority = CATEGORY_PRIORITY_MAP[category] || (targetDB === 'keyword' ? 'middle' : 'front');
            
            for (const entry of entries) {
                const name = entry.title || 'Untitled';
                const duplicate = duplicates.find(d => d.name === name && d.type === targetDB);
                
                if (duplicate) {
                    if (mode === 'overwrite') {
                        if (duplicate.type === 'global') {
                            await GlobalSettingsDB.update(duplicate.existingId, {
                                content: entry.content || '',
                                priority: priority,
                                enabled: entry.enabled !== undefined ? entry.enabled : true,
                                ...inBook
                            });
                        } else if (duplicate.type === 'keyword') {
                            await KeywordSettingsDB.update(duplicate.existingId, {
                                content: entry.content || '',
                                keywords: entry.triggers || [],
                                priority: priority,
                                enabled: entry.enabled !== undefined ? entry.enabled : true,
                                ...inBook
                            });
                        } else if (duplicate.type === 'theater') {
                            await TheaterSettingsDB.update(duplicate.existingId, {
                                content: entry.content || '',
                                priority: priority,
                                enabled: entry.enabled !== undefined ? entry.enabled : true,
                                ...inBook
                            });
                        }
                        imported++;
                    } else {
                        skipped++;
                    }
                } else {
                    if (targetDB === 'global') {
                        await GlobalSettingsDB.create({
                            name: name,
                            content: entry.content || '',
                            priority: priority,
                            enabled: entry.enabled !== undefined ? entry.enabled : true,
                            ...inBook
                        });
                    } else if (targetDB === 'keyword') {
                        await KeywordSettingsDB.create({
                            name: name,
                            content: entry.content || '',
                            keywords: entry.triggers || [],
                            priority: priority,
                            enabled: entry.enabled !== undefined ? entry.enabled : true,
                            ...inBook
                        });
                    } else if (targetDB === 'theater') {
                        await TheaterSettingsDB.create({
                            name: name,
                            content: entry.content || '',
                            priority: priority,
                            enabled: entry.enabled !== undefined ? entry.enabled : true,
                            ...inBook
                        });
                    }
                    imported++;
                }
            }
        }
        
        return { imported, skipped };
    }
    
    // 匯入使用者提供的條目（worldbook-parser 解析出來的格式）。mode：'skip' 略過同名、'overwrite' 覆蓋同名。
    async findEntryDuplicates(entries) {
        const stores = { global: GlobalSettingsDB, keyword: KeywordSettingsDB, theater: TheaterSettingsDB };
        const existing = {};
        for (const [type, db] of Object.entries(stores)) existing[type] = await db.getAll();
        return entries.filter(e => existing[e.target].some(x => x.name === e.name));
    }

    // bookId：放進哪本書。沒給就不動 book_id（覆蓋同名條目時，不會把它從原本的書裡拿出來）
    async importEntries(entries, mode = 'skip', { bookId = null } = {}) {
        const stores = { global: GlobalSettingsDB, keyword: KeywordSettingsDB, theater: TheaterSettingsDB };
        const existing = {};
        for (const [type, db] of Object.entries(stores)) existing[type] = await db.getAll();
        let created = 0, overwritten = 0, skipped = 0;
        for (const e of entries) {
            const data = { name: e.name, content: e.content, priority: e.priority, enabled: e.enabled !== false };
            if (bookId) data.book_id = bookId;
            if (e.target === 'keyword') data.keywords = e.keywords || [];
            const found = existing[e.target].find(x => x.name === e.name);
            if (found) {
                if (mode !== 'overwrite') { skipped++; continue; }
                const { name, ...patch } = data;
                await stores[e.target].update(found.id, patch);
                overwritten++;
            } else {
                const row = await stores[e.target].create(data);
                existing[e.target].push(row || { name: e.name });
                created++;
            }
        }
        return { created, overwritten, skipped };
    }

    async importWorldbookWithPrompt(worldbookId, onProgress, { bookId = null } = {}) {
        const { worldbook, duplicates } = await this.checkDuplicates(worldbookId);

        if (duplicates.length > 0) {
            return { needPrompt: true, duplicates, worldbook };
        }

        return await this.importWorldbook(worldbookId, 'overwrite', { bookId });
    }
}

export default new WorldbookInstaller();
export { WorldbookInstaller };
